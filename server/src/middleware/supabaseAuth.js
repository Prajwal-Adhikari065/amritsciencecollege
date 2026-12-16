const { createClient } = require('@supabase/supabase-js');
const getSupabaseAdmin = require('../supabaseAdmin');

const sendAuthError = (res, status, message) => (
  res.status(status).json({ success: false, message })
);

const createUserClient = (token) => {
  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be configured');
  }
  return createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
};

const createSupabaseAuth = (
  getAdminClient = getSupabaseAdmin,
  getUserClient = createUserClient
) => async (req, res, next) => {
  const authorization = req.get('authorization');
  if (!authorization) return next();

  const [scheme, token, ...extra] = authorization.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || extra.length > 0) {
    return sendAuthError(res, 401, 'A valid bearer token is required');
  }

  let supabase;
  try {
    supabase = getAdminClient();
  } catch (error) {
    console.error(error.message);
    return sendAuthError(res, 503, 'Authentication service is not configured');
  }

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) {
      const status = authError?.status === 401 || authError?.status === 403 ? 401 : 503;
      return sendAuthError(
        res,
        status,
        status === 401 ? 'Authentication token is invalid or expired' : 'Authentication service is unavailable'
      );
    }

    const [{ data: profile, error: profileError }, { data: roleRows, error: rolesError }] = await Promise.all([
      supabase
        .from('profiles')
        .select('display_name, username, college, created_at, avatar_path, student_verification_status')
        .eq('id', authData.user.id)
        .maybeSingle(),
      supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', authData.user.id),
    ]);

    if (profileError || rolesError) {
      console.error('Unable to load authenticated user authorization data', profileError || rolesError);
      return sendAuthError(res, 503, 'Account authorization data is unavailable');
    }

    req.supabaseUserClient = getUserClient(token);
    req.user = {
      id: authData.user.id,
      displayName: profile?.display_name || '',
      username: profile?.username || '',
      college: profile?.college || '',
      joinedAt: profile?.created_at || '',
      avatarPath: profile?.avatar_path || '',
      roles: (roleRows || []).map(({ role }) => role),
      studentVerificationStatus: profile?.student_verification_status || 'not_submitted',
    };
    return next();
  } catch (error) {
    console.error('Supabase authentication request failed', error);
    return sendAuthError(res, 503, 'Authentication service is unavailable');
  }
};

module.exports = createSupabaseAuth();
module.exports.createSupabaseAuth = createSupabaseAuth;
