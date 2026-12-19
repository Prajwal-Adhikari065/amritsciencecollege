const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const createAggregateMemoryStorage = require('../middleware/aggregateMemoryStorage');
const {
  requireAuthenticatedUser,
  requirePermission,
  requireVerifiedStudent,
} = require('../middleware/authz');
const {
  getPosts,
  getStories,
  createStory,
  deleteStory,
  createPost,
  updatePost,
  deletePost,
  likePost,
  getPostComments,
  createPostComment,
  likePostComment,
  savePost,
  getSavedCollections,
  createSavedCollection,
  deleteSavedCollection,
  sharePostWithFriends,
  getPostShares,
  setFollowing,
  setFavorite,
  hidePost,
  restoreHiddenPost,
  reportPost,
  getPostReports,
  resolvePostReport,
  getFriends,
  searchFriends,
  sendFriendRequest,
  respondToFriendRequest,
  removeFriend,
  getNotices,
  createNotice,
  updateNotice,
  deleteNotice,
  getEvents,
  createEvent,
  getGroups,
  getGroupPosts,
  createGroupPost,
  getGroupPostComments,
  createGroupPostComment,
  getGroupPostChatMessages,
  getGroupPostChatMessageImage,
  createGroupPostChatMessage,
  getExploreItems,
  createExploreItem,
  getProfile,
  getPublicProfile,
  getProfileConnections,
  getSavedPosts,
  updateProfile
} = require('../controllers/campusController');
const {
  getSuperAdminDashboard,
  listManagedAccounts,
  getManagedAccountIdCard,
  changeManagedAccountRole,
  updateManagedAccountSuspension,
  sendManagedAccountPasswordReset,
} = require('../controllers/superAdminController');

const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Write limit reached. Please try again later.' },
});
const uploadPostMedia = multer({
  storage: createAggregateMemoryStorage(25 * 1024 * 1024),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 5,
    fields: 5,
    fieldSize: 20 * 1024,
    parts: 10,
  },
}).array('media', 5);
const uploadStoryMedia = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 1,
    fields: 2,
    fieldSize: 20 * 1024,
    parts: 3,
  },
}).single('media');
const uploadEventImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 4,
    fieldSize: 20 * 1024,
    parts: 5,
  },
}).single('image');
const uploadGroupPostMedia = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 4,
    fields: 4,
    fieldSize: 20 * 1024,
    parts: 8,
  },
}).array('media', 4);
const uploadGroupChatImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 1,
    fieldSize: 20 * 1024,
    parts: 2,
  },
}).single('image');
const uploadProfilePicture = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 5,
    fieldSize: 20 * 1024,
    parts: 6,
  },
}).single('avatar');

// Posts / Feed Endpoints
router.get('/posts', getPosts);
router.post('/posts', writeLimiter, requireVerifiedStudent, uploadPostMedia, createPost);
router.get('/stories', getStories);
router.post('/stories', writeLimiter, requireVerifiedStudent, uploadStoryMedia, createStory);
router.delete('/stories/:id', writeLimiter, requireAuthenticatedUser, deleteStory);
router.patch('/posts/:id/like', writeLimiter, requireAuthenticatedUser, likePost);
router.get('/posts/:id/comments', getPostComments);
router.post('/posts/:id/comments', writeLimiter, requireAuthenticatedUser, createPostComment);
router.patch('/posts/:id/comments/:commentId/like', writeLimiter, requireAuthenticatedUser, likePostComment);
router.put('/posts/:id/saved', writeLimiter, requireAuthenticatedUser, savePost);
router.post('/posts/:id/shares', writeLimiter, requireAuthenticatedUser, sharePostWithFriends);
router.get('/shares', requireAuthenticatedUser, getPostShares);
router.get('/saved/collections', requireAuthenticatedUser, getSavedCollections);
router.post('/saved/collections', writeLimiter, requireAuthenticatedUser, createSavedCollection);
router.delete('/saved/collections/:id', writeLimiter, requireAuthenticatedUser, deleteSavedCollection);
router.post('/posts/:id/not-recommended', writeLimiter, requireAuthenticatedUser, hidePost);
router.delete('/posts/:id/not-recommended', writeLimiter, requireAuthenticatedUser, restoreHiddenPost);
router.patch('/posts/:id', writeLimiter, requireAuthenticatedUser, updatePost);
router.delete('/posts/:id', writeLimiter, requireAuthenticatedUser, deletePost);
router.post('/posts/:id/report', writeLimiter, requireAuthenticatedUser, reportPost);

// Friend requests and connections
router.get('/friends', requireAuthenticatedUser, getFriends);
router.get('/friends/search', requireAuthenticatedUser, searchFriends);
router.post('/friends/requests', writeLimiter, requireAuthenticatedUser, sendFriendRequest);
router.patch('/friends/requests/:id', writeLimiter, requireAuthenticatedUser, respondToFriendRequest);
router.delete('/friends/:id', writeLimiter, requireAuthenticatedUser, removeFriend);
router.put('/users/:id/follow', writeLimiter, requireAuthenticatedUser, setFollowing);
router.put('/users/:id/favorite', writeLimiter, requireAuthenticatedUser, setFavorite);

// Reports are restricted to administrators and verification reviewers.
router.get('/admin/post-reports', requirePermission('review_reports'), getPostReports);
router.patch('/admin/post-reports/:id', writeLimiter, requirePermission('review_reports'), resolvePostReport);

// Super-admin operations
router.get('/admin/super/dashboard', requirePermission('manage_roles'), getSuperAdminDashboard);
router.get('/admin/super/accounts', requirePermission('manage_roles'), listManagedAccounts);
router.post('/admin/super/accounts/:id/id-card', writeLimiter, requirePermission('manage_roles'), getManagedAccountIdCard);
router.patch('/admin/super/accounts/:id/role', writeLimiter, requirePermission('manage_roles'), changeManagedAccountRole);
router.patch('/admin/super/accounts/:id/suspension', writeLimiter, requirePermission('manage_roles'), updateManagedAccountSuspension);
router.post('/admin/super/accounts/:id/password-reset', writeLimiter, requirePermission('manage_roles'), sendManagedAccountPasswordReset);

// Notices Endpoints
router.get('/notices', getNotices);
router.post('/notices', writeLimiter, requirePermission('publish_notices'), createNotice);
router.patch('/notices/:id', writeLimiter, requirePermission('publish_notices'), updateNotice);
router.delete('/notices/:id', writeLimiter, requirePermission('publish_notices'), deleteNotice);

// Events Endpoints
router.get('/events', getEvents);
router.post('/events', writeLimiter, requireVerifiedStudent, uploadEventImage, createEvent);

// Prebuilt groups and group-specific posts
router.get('/groups', getGroups);
router.get('/groups/:slug/posts', getGroupPosts);
router.post('/groups/:slug/posts', writeLimiter, requireVerifiedStudent, uploadGroupPostMedia, createGroupPost);
router.get('/groups/:slug/posts/:postId/comments', getGroupPostComments);
router.post('/groups/:slug/posts/:postId/comments', writeLimiter, requireVerifiedStudent, createGroupPostComment);
router.get('/groups/:slug/posts/:postId/chat/messages', requireAuthenticatedUser, getGroupPostChatMessages);
router.post('/groups/:slug/posts/:postId/chat/messages', writeLimiter, requireAuthenticatedUser, uploadGroupChatImage, createGroupPostChatMessage);
router.get('/groups/:slug/posts/:postId/chat/messages/:messageId/image', requireAuthenticatedUser, getGroupPostChatMessageImage);

// Explore directory endpoints
router.get('/explore', getExploreItems);
router.post('/explore', writeLimiter, requireVerifiedStudent, createExploreItem);

// Profile Endpoints
router.get('/profile', requireAuthenticatedUser, getProfile);
router.get('/users/:id/profile', requireAuthenticatedUser, getPublicProfile);
router.get('/profile/connections', requireAuthenticatedUser, getProfileConnections);
router.put('/profile', writeLimiter, requireAuthenticatedUser, uploadProfilePicture, updateProfile);
router.get('/saved/posts', requireAuthenticatedUser, getSavedPosts);

module.exports = router;
