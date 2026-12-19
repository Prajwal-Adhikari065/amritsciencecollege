const getSupabaseAdmin = require('../supabaseAdmin');

const sendError = (res, status, message) => (
  res.status(status).json({ success: false, message })
);

const countRows = async (supabase, table, filters = []) => {
  let query = supabase.from(table).select('id', { count: 'exact', head: true });
  filters.forEach(({ column, value }) => {
    query = query.eq(column, value);
  });
  const { count, error } = await query;
  if (error) throw error;
  return count || 0;
};

const recordAction = async (supabase, action, actorUserId, targetUserId, reason = null) => {
  const { error } = await supabase
    .from('super_admin_audit')
    .insert({
      actor_user_id: actorUserId,
      target_user_id: targetUserId,
      action,
      reason,
    });
  if (error) throw error;
};

exports.getSuperAdminDashboard = async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const [
      { data: authUsersResult, error: authUsersError },
      profileCount,
      pendingVerificationCount,
      openReportCount,
      postCount,
      { data: recentAudit, error: auditError },
    ] = await Promise.all([
      supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      countRows(supabase, 'profiles'),
      countRows(supabase, 'student_verification_submissions', [{ column: 'status', value: 'pending' }]),
      countRows(supabase, 'post_reports', [{ column: 'status', value: 'open' }]),
      countRows(supabase, 'campus_posts'),
      supabase
        .from('super_admin_audit')
        .select('id, actor_user_id, target_user_id, action, reason, created_at')
        .order('created_at', { ascending: false })
        .limit(25),
    ]);

    if (authUsersError) throw authUsersError;
    if (auditError) throw auditError;

    return res.json({
      success: true,
      data: {
        totals: {
          accounts: profileCount,
          authAccounts: authUsersResult?.users?.length || 0,
          pendingVerifications: pendingVerificationCount,
          openReports: openReportCount,
          posts: postCount,
        },
        recentAudit: recentAudit || [],
      },
    });
  } catch (error) {
    console.error('Unable to load super-admin dashboard', error);
    return sendError(res, 503, 'Super-admin dashboard is unavailable');
  }
};

exports.listManagedAccounts = async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const search = String(req.query.search || '').trim().toLowerCase().slice(0, 100);

    const [
      { data: authResult, error: authError },
      { data: profiles, error: profilesError },
      { data: roles, error: rolesError },
    ] = await Promise.all([
      supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      supabase
        .from('profiles')
        .select('id, display_name, username, student_verification_status, created_at')
        .order('created_at', { ascending: false })
        .limit(1000),
      supabase
        .from('user_roles')
        .select('user_id, role')
        .limit(5000),
    ]);

    if (authError) throw authError;
    if (profilesError) throw profilesError;
    if (rolesError) throw rolesError;

    const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const rolesById = new Map();
    (roles || []).forEach(({ user_id, role }) => {
      rolesById.set(user_id, [...(rolesById.get(user_id) || []), role]);
    });

    let accounts = (authResult?.users || []).map((user) => {
      const profile = profileById.get(user.id);
      return {
        id: user.id,
        email: user.email || '',
        emailConfirmed: Boolean(user.email_confirmed_at),
        lastSignInAt: user.last_sign_in_at || null,
        createdAt: user.created_at || null,
        bannedUntil: user.banned_until || null,
        suspended: Boolean(user.banned_until && new Date(user.banned_until).getTime() > Date.now()),
        displayName: profile?.display_name || '',
        username: profile?.username || '',
        verificationStatus: profile?.student_verification_status || 'not_submitted',
        roles: rolesById.get(user.id) || [],
      };
    });

    if (search) {
      accounts = accounts.filter((account) => (
        account.email.toLowerCase().includes(search)
        || account.displayName.toLowerCase().includes(search)
        || account.username.toLowerCase().includes(search)
        || account.id.toLowerCase().includes(search)
      ));
    }

    return res.json({ success: true, data: accounts });
  } catch (error) {
    console.error('Unable to list managed accounts', error);
    return sendError(res, 503, 'Managed accounts are unavailable');
  }
};

exports.getManagedAccountIdCard = async (req, res) => {
  const userId = String(req.params.id || '');
  const reason = String(req.body?.reason || '').trim();

  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(userId)) {
    return sendError(res, 400, 'A valid account ID is required');
  }
  if (!reason) {
    return sendError(res, 400, 'A reason is required to view a student ID');
  }
  if (reason.length > 500) {
    return sendError(res, 400, 'The reason is too long');
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: submission, error: submissionError } = await supabase
      .from('student_verification_submissions')
      .select('id, object_path, status, submitted_at')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (submissionError) {
      console.error('Unable to query student ID submission', submissionError);
      return sendError(res, 503, 'Student ID submission records are unavailable');
    }
    if (!submission) {
      return sendError(res, 404, 'This account has no submitted student ID');
    }

    const { data, error: signedUrlError } = await supabase
      .storage
      .from('student-id-cards')
      .createSignedUrl(submission.object_path, 60);
    if (signedUrlError) {
      console.error('Unable to create student ID signed URL', signedUrlError);
      return sendError(res, 503, 'Student ID Storage preview is unavailable');
    }
    if (!data?.signedUrl) {
      return sendError(res, 503, 'Student ID preview was not generated');
    }

    const sensitiveAuditResult = await supabase
      .from('sensitive_document_access_logs')
      .insert({
        submission_id: submission.id,
        actor_user_id: req.user.id,
        action: 'preview_requested',
      });
    const sensitiveAuditError = sensitiveAuditResult.error;
    if (sensitiveAuditError) {
      console.error('Unable to write sensitive ID access audit', sensitiveAuditError);
      return sendError(res, 503, 'Student ID access could not be audited');
    }

    const ownerAuditResult = await supabase
      .from('super_admin_audit')
      .insert({
        actor_user_id: req.user.id,
        target_user_id: userId,
        action: 'id_card_viewed',
        reason,
      });
    const ownerAuditError = ownerAuditResult.error;
    if (ownerAuditError) {
      console.error('Unable to write super-admin ID access audit', ownerAuditError);
      return sendError(res, 503, 'Student ID owner audit could not be recorded');
    }

    return res.json({
      success: true,
      data: {
        previewUrl: data.signedUrl,
        expiresInSeconds: 60,
        submissionStatus: submission.status,
        submittedAt: submission.submitted_at,
      },
    });
  } catch (error) {
    console.error('Unable to load account student ID', error);
    return sendError(res, 503, 'Student ID could not be opened');
  }
};

exports.changeManagedAccountRole = async (req, res) => {
  const userId = String(req.params.id || '');
  const role = String(req.body?.role || '');
  const action = String(req.body?.action || '');
  const reason = String(req.body?.reason || '').trim();

  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(userId)) {
    return sendError(res, 400, 'A valid account ID is required');
  }
  if (!['student', 'staff', 'admin', 'verification_reviewer', 'super_admin'].includes(role)) {
    return sendError(res, 400, 'A valid role is required');
  }
  if (!['grant', 'revoke'].includes(action)) {
    return sendError(res, 400, 'Choose grant or revoke');
  }
  if (reason.length > 500) {
    return sendError(res, 400, 'The reason is too long');
  }

  try {
    const rpcName = action === 'grant' ? 'grant_app_role' : 'revoke_app_role';
    const { error: rpcError } = await req.supabaseUserClient.rpc(rpcName, {
      p_user_id: userId,
      p_role: role,
      p_reason: reason || null,
    });
    if (rpcError) throw rpcError;

    const supabase = getSupabaseAdmin();
    await recordAction(
      supabase,
      action === 'grant' ? 'role_granted' : 'role_revoked',
      req.user.id,
      userId,
      reason || `${action} ${role}`
    );

    return res.json({
      success: true,
      data: { userId, role, action },
    });
  } catch (error) {
    console.error('Unable to change managed account role', error);
    return sendError(res, 409, error.message || 'Account role could not be changed');
  }
};

exports.updateManagedAccountSuspension = async (req, res) => {
  const userId = String(req.params.id || '');
  const suspended = Boolean(req.body?.suspended);
  const reason = String(req.body?.reason || '').trim();

  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(userId)) {
    return sendError(res, 400, 'A valid account ID is required');
  }
  if (reason.length > 500) {
    return sendError(res, 400, 'The reason is too long');
  }
  if (userId === req.user.id) {
    return sendError(res, 400, 'The super admin cannot suspend their own account');
  }

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.auth.admin.updateUserById(userId, {
      ban_duration: suspended ? '876000h' : 'none',
    });
    if (error) throw error;

    await recordAction(
      supabase,
      suspended ? 'account_suspended' : 'account_unsuspended',
      req.user.id,
      userId,
      reason || null
    );
    return res.json({
      success: true,
      data: { userId, suspended },
    });
  } catch (error) {
    console.error('Unable to update account suspension', error);
    return sendError(res, 409, 'Account suspension could not be changed');
  }
};

exports.sendManagedAccountPasswordReset = async (req, res) => {
  const userId = String(req.params.id || '');
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(userId)) {
    return sendError(res, 400, 'A valid account ID is required');
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: authResult, error: authError } = await supabase.auth.admin.getUserById(userId);
    if (authError) throw authError;
    if (!authResult?.user?.email) {
      return sendError(res, 404, 'The account does not have an email address');
    }

    const appUrl = String(
      process.env.APP_URL
      || process.env.SITE_URL
      || process.env.CLIENT_ORIGINS?.split(',')[0]
      || ''
    ).trim()
      .replace(/\/$/, '');
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      authResult.user.email,
      appUrl ? { redirectTo: `${appUrl}/reset-password` } : undefined
    );
    if (resetError) {
      console.error('Supabase password reset email failed', {
        status: resetError.status,
        message: resetError.message,
      });
      throw resetError;
    }

    await recordAction(
      supabase,
      'password_reset_sent',
      req.user.id,
      userId,
      null
    );
    return res.json({ success: true, data: { userId, resetSent: true } });
  } catch (error) {
    console.error('Unable to send password reset', error);
    return sendError(
      res,
      503,
      error?.message || 'Password reset email could not be sent'
    );
  }
};
