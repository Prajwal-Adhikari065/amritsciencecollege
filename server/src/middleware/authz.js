const unauthorized = (res) => (
  res.status(401).json({ success: false, message: 'Authentication is required for this action' })
);

exports.requireAuthenticatedUser = (req, res, next) => {
  if (!req.user || typeof req.user.id !== 'string' || !req.user.id) {
    return unauthorized(res);
  }
  return next();
};

exports.requireVerifiedStudent = (req, res, next) => {
  if (!req.user || typeof req.user.id !== 'string' || !req.user.id) {
    return unauthorized(res);
  }
  if (
    req.user.studentVerificationStatus !== 'verified'
    || !Array.isArray(req.user.roles)
    || !req.user.roles.includes('student')
  ) {
    return res.status(403).json({
      success: false,
      message: 'Only identity-verified ASCOL students can create content',
    });
  }
  return next();
};

exports.requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user || typeof req.user.id !== 'string' || !req.user.id) {
    return unauthorized(res);
  }
  if (!Array.isArray(req.user.roles) || !req.user.roles.some((role) => allowedRoles.includes(role))) {
    return res.status(403).json({ success: false, message: 'You are not allowed to perform this action' });
  }
  return next();
};

const ROLE_PERMISSIONS = Object.freeze({
  student: [],
  staff: ['publish_notices'],
  verification_reviewer: ['review_identity', 'review_reports'],
  admin: ['review_identity', 'review_reports', 'manage_content'],
  super_admin: [
    'manage_roles',
    'review_identity',
    'review_reports',
    'manage_content',
    'publish_notices',
  ],
});

exports.requirePermission = (permission) => (req, res, next) => {
  if (!req.user || typeof req.user.id !== 'string' || !req.user.id) {
    return unauthorized(res);
  }
  if (!Array.isArray(req.user.roles)) {
    return res.status(403).json({ success: false, message: 'You are not allowed to perform this action' });
  }

  const allowed = req.user.roles.some((role) => (
    ROLE_PERMISSIONS[role]?.includes(permission)
  ));
  if (!allowed) {
    return res.status(403).json({ success: false, message: 'You are not allowed to perform this action' });
  }
  return next();
};
