const { randomUUID } = require('node:crypto');
const getSupabaseAdmin = require('../supabaseAdmin');

const ALLOWED_ID_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

const sendError = (res, status, message) => (
  res.status(status).json({ success: false, message })
);

const removeUnlinkedStudentId = async (storage, objectPath) => {
  try {
    const { error } = await storage.from('student-id-cards').remove([objectPath]);
    if (error) {
      console.error('Unable to remove unlinked student ID image', error);
    }
  } catch (error) {
    console.error('Unable to remove unlinked student ID image', error);
  }
};

exports.submitStudentId = async (req, res) => {
  if (!req.file || !ALLOWED_ID_TYPES.has(req.file.mimetype)) {
    return sendError(res, 400, 'Submit a JPG, PNG, or WebP image of your ASCOL student ID');
  }

  const { fileTypeFromBuffer } = await import('file-type');
  const detectedType = await fileTypeFromBuffer(req.file.buffer);
  if (!detectedType || !ALLOWED_ID_TYPES.has(detectedType.mime)) {
    return sendError(res, 400, 'The uploaded file is not a supported image');
  }

  const objectPath = `${req.user.id}/${randomUUID()}.${ALLOWED_ID_TYPES.get(detectedType.mime)}`;
  const supabase = getSupabaseAdmin();
  let uploadResult;
  try {
    uploadResult = await supabase.storage
      .from('student-id-cards')
      .upload(objectPath, req.file.buffer, {
        cacheControl: '0',
        contentType: detectedType.mime,
        upsert: false,
      });
  } catch (error) {
    await removeUnlinkedStudentId(supabase.storage, objectPath);
    throw error;
  }

  if (uploadResult.error) {
    const { error: uploadError } = uploadResult;
    console.error('Unable to store student ID image', uploadError);
    return sendError(res, 503, 'Student ID upload is unavailable');
  }

  let submissionResult;
  try {
    submissionResult = await req.supabaseUserClient
      .rpc('submit_student_verification', { p_object_path: objectPath });
  } catch (error) {
    await removeUnlinkedStudentId(supabase.storage, objectPath);
    throw error;
  }

  if (submissionResult.error) {
    const { error: submissionError } = submissionResult;
    await removeUnlinkedStudentId(supabase.storage, objectPath);
    console.error('Unable to register student ID submission', submissionError);
    return sendError(res, 409, 'Student ID could not be submitted for review');
  }

  return res.status(201).json({
    success: true,
    data: { id: submissionResult.data, status: 'pending' },
  });
};

exports.getPendingSubmissions = async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: submissions, error } = await supabase
    .from('student_verification_submissions')
    .select('id, user_id, submitted_at, profiles(display_name)')
    .eq('status', 'pending')
    .order('submitted_at', { ascending: true })
    .limit(50);

  if (error) {
    console.error('Unable to list student verification submissions', error);
    return sendError(res, 503, 'Verification submissions are unavailable');
  }

  const previews = (submissions || []).map((submission) => ({
    id: submission.id,
    userId: submission.user_id,
    displayName: submission.profiles?.display_name || '',
    submittedAt: submission.submitted_at,
  }));

  return res.json({ success: true, data: previews });
};

exports.getSubmissionPreview = async (req, res) => {
  const { id } = req.params;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) {
    return sendError(res, 400, 'A valid submission ID is required');
  }

  const supabase = getSupabaseAdmin();
  const { data: submission, error } = await supabase
    .from('student_verification_submissions')
    .select('id, object_path')
    .eq('id', id)
    .eq('status', 'pending')
    .maybeSingle();

  if (error) {
    console.error('Unable to load restricted ID submission', error);
    return sendError(res, 503, 'ID previews are unavailable');
  }
  if (!submission) {
    return sendError(res, 404, 'Pending student ID submission was not found');
  }

  const { data, error: signedUrlError } = await supabase
    .storage
    .from('student-id-cards')
    .createSignedUrl(submission.object_path, 60);
  if (signedUrlError) {
    console.error('Unable to create restricted ID preview', signedUrlError);
    return sendError(res, 503, 'ID previews are unavailable');
  }

  const { error: auditError } = await supabase
    .from('sensitive_document_access_logs')
    .insert({
      submission_id: submission.id,
      actor_user_id: req.user.id,
      action: 'preview_requested',
    });
  if (auditError) {
    console.error('Unable to record restricted ID access', auditError);
    return sendError(res, 503, 'ID previews are unavailable');
  }

  return res.json({
    success: true,
    data: { previewUrl: data.signedUrl, expiresInSeconds: 60 },
  });
};

exports.reviewSubmission = async (req, res) => {
  const { id } = req.params;
  const { decision } = req.body || {};
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) {
    return sendError(res, 400, 'A valid submission ID is required');
  }
  if (!['verified', 'rejected'].includes(decision)) {
    return sendError(res, 400, 'Decision must be verified or rejected');
  }

  const { error } = await req.supabaseUserClient.rpc('review_student_verification', {
    p_submission_id: id,
    p_decision: decision,
  });
  if (error) {
    console.error('Unable to review student verification submission', error);
    return sendError(res, 409, 'Submission could not be reviewed');
  }
  return res.json({ success: true, data: { id, status: decision } });
};
