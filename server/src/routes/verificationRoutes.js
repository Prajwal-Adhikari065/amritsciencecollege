const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { requireAuthenticatedUser, requireRole } = require('../middleware/authz');
const {
  getPendingSubmissions,
  reviewSubmission,
  submitStudentId,
} = require('../controllers/verificationController');

const router = express.Router();
const acceptedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const uploadStudentId = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
  fileFilter: (req, file, callback) => callback(null, acceptedMimeTypes.has(file.mimetype)),
}).single('studentId');
const submissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'ID submission limit reached. Try again later.' },
});
const reviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Verification review limit reached. Try again later.' },
});
const requireVerificationReviewer = requireRole('verification_reviewer', 'admin');

router.post('/submissions', submissionLimiter, requireAuthenticatedUser, uploadStudentId, submitStudentId);
router.get('/submissions', requireVerificationReviewer, getPendingSubmissions);
router.patch('/submissions/:id', reviewLimiter, requireVerificationReviewer, reviewSubmission);

module.exports = router;
