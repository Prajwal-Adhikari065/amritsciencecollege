const { randomUUID } = require('node:crypto');
const cloudinaryStorage = require('../cloudinaryStorage');
const prebuiltGroups = require('../data/prebuiltGroups');
const getSupabaseAdmin = require('../supabaseAdmin');

const ALLOWED_POST_MEDIA_TYPES = new Map([
  ['image/jpeg', { extension: 'jpg', maxBytes: 5 * 1024 * 1024 }],
  ['image/png', { extension: 'png', maxBytes: 5 * 1024 * 1024 }],
  ['image/webp', { extension: 'webp', maxBytes: 5 * 1024 * 1024 }],
  ['video/mp4', { extension: 'mp4', maxBytes: 25 * 1024 * 1024 }],
  ['video/webm', { extension: 'webm', maxBytes: 25 * 1024 * 1024 }],
  ['video/quicktime', { extension: 'mov', maxBytes: 25 * 1024 * 1024 }],
]);
const ALLOWED_EVENT_IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const ALLOWED_GROUP_IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const GROUP_MEDIA_BUCKET = 'community-post-media';
const GROUP_CHAT_MEDIA_BUCKET = 'group-chat-images';
const ALLOWED_GROUP_CHAT_IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FEED_PAGE_SIZE = 50;
const FEED_CURSOR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

const parseFeedCursor = (value) => {
  if (value === undefined) return { cursor: null, error: false };
  if (typeof value !== 'string') return { cursor: null, error: true };

  let cursor;
  try {
    cursor = JSON.parse(value);
  } catch {
    return { cursor: null, error: true };
  }
  if (
    !cursor
    || typeof cursor.createdAt !== 'string'
    || !FEED_CURSOR_DATE_PATTERN.test(cursor.createdAt)
    || Number.isNaN(Date.parse(cursor.createdAt))
    || typeof cursor.id !== 'string'
    || !UUID_PATTERN.test(cursor.id)
  ) {
    return { cursor: null, error: true };
  }
  return { cursor: { createdAt: cursor.createdAt, id: cursor.id }, error: false };
};

const toPublicRecord = ({ createdBy, ...record }) => record;
const fromDatabaseNotice = (row) => ({
  id: row.id,
  title: row.title,
  content: row.content,
  institutionName: row.institution_name || 'Amrit Science Campus',
  institutionAddress: row.institution_address || '',
  issueDate: row.issue_date || '',
  signatoryName: row.signatory_name || '',
  designation: row.designation || '',
  createdAt: row.created_at,
  createdBy: row.created_by,
});
const fromDatabaseEvent = (row) => ({
  id: row.id,
  title: row.title || '',
  description: row.description || '',
  category: row.category || '',
  startsAt: row.starts_at || null,
  imageUrl: row.image_url || '',
  createdAt: row.created_at,
  createdBy: row.created_by,
});
const fromDatabaseGroupPost = (row, publicAuthor = null) => ({
  id: row.id,
  groupSlug: row.group_slug,
  type: row.post_type,
  title: row.title || '',
  content: row.content,
  fields: row.fields || {},
  author: row.show_author && !row.is_anonymous ? publicAuthor?.displayName || '' : '',
  mediaItems: (Array.isArray(row.attachments) ? row.attachments : []).map((attachment, position) => ({
    id: `${row.id}-${position}`,
    position,
    url: attachment.url,
    type: attachment.type,
  })),
  isAnonymous: Boolean(row.is_anonymous),
  createdAt: row.created_at,
});
const getAdminClient = (req) => req.supabaseAdmin || getSupabaseAdmin();
const getCloudinaryStorage = (req) => req.cloudinaryStorage || cloudinaryStorage;
const removeStoredPostMedia = async (req, admin, {
  mediaPath,
  mediaUrl,
  mediaProvider,
  mediaType,
}) => {
  if (!mediaPath) return;
  if (mediaProvider === 'cloudinary') {
    await getCloudinaryStorage(req).deletePublicMedia(mediaPath, mediaType);
    return;
  }

  const bucket = mediaUrl ? 'public-post-images' : 'post-images';
  const { error } = await admin.storage.from(bucket).remove([mediaPath]);
  if (error) throw error;
};
const fromDatabasePost = (row) => ({
  id: row.id,
  author: row.author_name,
  username: row.author_username || '',
  authorId: row.author_id,
  authorVerified: Boolean(row.author_verified),
  authorJoinedAt: row.author_joined_at || '',
  authorCollege: row.author_college || '',
  avatarPath: row.author_avatar_path || '',
  role: row.author_role,
  content: row.content,
  description: row.description || '',
  location: row.location || '',
  audioLabel: row.audio_label || '',
  audience: row.audience,
  mediaPath: row.media_path || '',
  mediaUrl: row.media_url || '',
  mediaProvider: row.media_provider || '',
  mediaType: row.media_type || '',
  mediaItems: row.media_path ? [{
    position: 0,
    mediaPath: row.media_path,
    mediaUrl: row.media_url || '',
    mediaProvider: row.media_provider || '',
    mediaType: row.media_type || '',
  }] : [],
  likes: row.likes_count || 0,
  commentCount: row.comments_count || 0,
  createdAt: row.created_at,
  createdBy: row.author_id,
});
const toPublicPost = (post, viewerId, mediaUrl = '') => {
  const publicPost = { ...post };
  delete publicPost.createdBy;
  delete publicPost.mediaPath;
  delete publicPost.mediaProvider;
  delete publicPost.mediaItems;
  return {
    ...publicPost,
    authorId: post.createdBy,
    isOwner: post.createdBy === viewerId,
    mediaUrl,
    mediaItems: (post.mediaItems || []).map((item) => ({
      id: item.id,
      position: item.position,
      mediaUrl: item.mediaUrl,
      mediaType: item.mediaType,
    })),
  };
};
const fromDatabaseStory = (row) => ({
  id: row.id,
  author: row.author_name,
  authorId: row.author_id,
  avatarPath: row.author_avatar_path || '',
  role: row.author_role,
  content: row.content,
  audience: row.audience,
  mediaPath: row.media_path || '',
  mediaUrl: row.media_url || '',
  mediaProvider: row.media_provider || '',
  mediaType: row.media_type || '',
  mediaItems: row.media_path ? [{
    position: 0,
    mediaPath: row.media_path,
    mediaUrl: row.media_url || '',
    mediaProvider: row.media_provider || '',
    mediaType: row.media_type || '',
  }] : [],
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  createdBy: row.author_id,
});
const toPublicStory = (story, viewerId, mediaUrl = '') => ({
  id: story.id,
  author: story.author,
  authorId: story.createdBy,
  avatarPath: story.avatarPath,
  role: story.role,
  content: story.content,
  audience: story.audience,
  mediaType: story.mediaType,
  mediaUrl,
  createdAt: story.createdAt,
  expiresAt: story.expiresAt,
  isOwner: story.createdBy === viewerId,
});
const sendError = (res, status, message) => (
  res.status(status).json({ success: false, message })
);
const parseNoticeFields = (body, existingNotice = null) => {
  const readText = (key, previousValue, fallback = '') => (
    body[key] === undefined
      ? previousValue ?? fallback
      : typeof body[key] === 'string' ? body[key].trim() : null
  );
  const title = readText('title', existingNotice?.title);
  const content = readText('content', existingNotice?.content);
  const institutionName = readText(
    'institutionName',
    existingNotice?.institutionName,
    'Amrit Science Campus'
  );
  const institutionAddress = readText('institutionAddress', existingNotice?.institutionAddress);
  const issueDate = readText('issueDate', existingNotice?.issueDate);
  const signatoryName = readText('signatoryName', existingNotice?.signatoryName);
  const designation = readText('designation', existingNotice?.designation);

  if (!title || title.length > 200 || !content || content.length > 10000) {
    return {
      error: 'A title (up to 200 characters) and content (up to 10000 characters) are required',
    };
  }
  if (
    !institutionName
    || institutionName.length > 150
    || institutionAddress === null
    || institutionAddress.length > 250
    || issueDate === null
    || signatoryName === null
    || signatoryName.length > 120
    || designation === null
    || designation.length > 120
  ) {
    return { error: 'Notice header, address, signer, or designation is invalid or too long' };
  }

  const parsedIssueDate = issueDate ? new Date(`${issueDate}T00:00:00.000Z`) : null;
  if (issueDate && (
    !/^\d{4}-\d{2}-\d{2}$/.test(issueDate)
    || Number.isNaN(parsedIssueDate.getTime())
    || parsedIssueDate.toISOString().slice(0, 10) !== issueDate
  )) {
    return { error: 'Issue date must be a valid calendar date' };
  }

  return {
    fields: {
      title,
      content,
      institution_name: institutionName,
      institution_address: institutionAddress,
      issue_date: issueDate || null,
      signatory_name: signatoryName,
      designation,
    },
  };
};

const getPostRow = async (req, postId) => {
  const { data, error } = await getAdminClient(req)
    .from('campus_posts')
    .select('*')
    .eq('id', postId)
    .maybeSingle();
  return { data, error };
};

const attachMediaUrls = async (req, postsForUrl, { includeCarousel = true } = {}) => {
  const postIds = postsForUrl.map(({ id }) => id);
  let mediaRows = [];
  if (postIds.length && includeCarousel) {
    const { data, error } = await getAdminClient(req)
      .from('campus_post_media')
      .select('id, post_id, position, media_path, media_url, media_provider, media_type')
      .in('post_id', postIds)
      .order('position', { ascending: true });
    if (error) {
      console.error('Unable to load post carousel media', error);
      return { posts: null, error };
    }
    mediaRows = data || [];
  }

  const itemsByPost = new Map();
  for (const row of mediaRows) {
    const items = itemsByPost.get(row.post_id) || [];
    items.push({
      id: row.id,
      position: row.position,
      mediaPath: row.media_path,
      mediaUrl: row.media_url || '',
      mediaProvider: row.media_provider,
      mediaType: row.media_type,
    });
    itemsByPost.set(row.post_id, items);
  }

  const postsWithItems = postsForUrl.map((post) => ({
    ...post,
    mediaItems: itemsByPost.get(post.id)?.length
      ? itemsByPost.get(post.id)
      : post.mediaItems || [],
  }));
  const mediaPaths = [...new Set(postsWithItems.flatMap(({ mediaItems }) => (
    mediaItems.filter(({ mediaUrl }) => !mediaUrl).map(({ mediaPath }) => mediaPath).filter(Boolean)
  )))];
  let urlsByPath = new Map();
  if (mediaPaths.length) {
    const { data, error } = await getAdminClient(req)
      .storage
      .from('post-images')
      .createSignedUrls(mediaPaths, 3600);
    if (error) {
      console.error('Unable to create private post media links', error);
      return { posts: null, error };
    }
    const failedLink = (data || []).find(({ error: linkError, signedUrl }) => linkError || !signedUrl);
    if (failedLink) {
      console.error('Unable to sign a stored post media path', failedLink.error || failedLink.path);
      return { posts: null, error: new Error('Unable to sign stored post media') };
    }
    urlsByPath = new Map((data || []).map(({ path, signedUrl }) => [path, signedUrl]));
  }

  return {
    posts: postsWithItems.map((post) => {
      const mediaItems = post.mediaItems.map((item) => ({
        ...item,
        mediaUrl: item.mediaUrl || urlsByPath.get(item.mediaPath) || '',
      }));
      const firstMedia = mediaItems[0] || {};
      return {
        ...post,
        mediaItems,
        mediaPath: firstMedia.mediaPath || '',
        mediaUrl: firstMedia.mediaUrl || '',
        mediaProvider: firstMedia.mediaProvider || '',
        mediaType: firstMedia.mediaType || '',
      };
    }),
    error: null,
  };
};

const removeStoredStoryMedia = async (req, admin, story) => {
  if (!story.mediaPath) return;
  if (story.mediaProvider === 'cloudinary') {
    await getCloudinaryStorage(req).deletePublicMedia(story.mediaPath, story.mediaType);
    return;
  }
  const { error } = await admin.storage.from('post-images').remove([story.mediaPath]);
  if (error) throw error;
};

const deleteExpiredStories = async (req, admin, now) => {
  const { data: expiredStories, error } = await admin
    .from('campus_stories')
    .select('*')
    .lte('expires_at', now)
    .limit(100);
  if (error) throw error;
  if (!expiredStories?.length) return;

  for (const story of expiredStories) {
    await removeStoredStoryMedia(req, admin, fromDatabaseStory(story));
  }
  const { error: deleteError } = await admin
    .from('campus_stories')
    .delete()
    .in('id', expiredStories.map(({ id }) => id));
  if (deleteError) throw deleteError;
};

const getOwnPosts = async (req) => {
  const { data, error } = await getAdminClient(req)
    .from('campus_posts')
    .select('*')
    .eq('author_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return { posts: null, error };

  const records = (data || []).map(fromDatabasePost);
  const { posts: recordsWithMedia, error: mediaError } = await attachMediaUrls(req, records);
  if (mediaError) return { posts: null, error: mediaError };
  return {
    posts: recordsWithMedia.map((post) => ({
      ...toPublicPost(post, req.user.id, post.mediaUrl),
      liked: false,
      saved: false,
    })),
    error: null,
  };
};

const getAcceptedFriendIds = async (supabaseUserClient, userId) => {
  const [outgoing, incoming] = await Promise.all([
    supabaseUserClient
      .from('friendships')
      .select('recipient_id')
      .eq('requester_id', userId)
      .eq('status', 'accepted'),
    supabaseUserClient
      .from('friendships')
      .select('requester_id')
      .eq('recipient_id', userId)
      .eq('status', 'accepted'),
  ]);
  if (outgoing.error || incoming.error) {
    return { friendIds: null, error: outgoing.error || incoming.error };
  }
  return {
    friendIds: new Set([
      ...(outgoing.data || []).map(({ recipient_id }) => recipient_id),
      ...(incoming.data || []).map(({ requester_id }) => requester_id),
    ]),
    error: null,
  };
};

const getFriendships = async (supabaseUserClient, userId) => {
  const [outgoing, incoming] = await Promise.all([
    supabaseUserClient
      .from('friendships')
      .select('id, requester_id, recipient_id, status, created_at')
      .eq('requester_id', userId),
    supabaseUserClient
      .from('friendships')
      .select('id, requester_id, recipient_id, status, created_at')
      .eq('recipient_id', userId),
  ]);
  if (outgoing.error || incoming.error) {
    return { friendships: null, error: outgoing.error || incoming.error };
  }
  return { friendships: [...(outgoing.data || []), ...(incoming.data || [])], error: null };
};

const getFriendProfiles = async (friendships, userId) => {
  const otherIds = [...new Set(friendships.map(({ requester_id, recipient_id }) => (
    requester_id === userId ? recipient_id : requester_id
  )))];
  if (!otherIds.length) return { profiles: new Map(), error: null };

  const { data, error } = await getSupabaseAdmin()
    .from('profiles')
    .select('id, display_name, avatar_path')
    .in('id', otherIds);
  if (error) return { profiles: null, error };
  return { profiles: new Map((data || []).map((profile) => [profile.id, profile])), error: null };
};

const canViewPost = (post, userId, friendIds) => (
  (post.audience || 'everyone') === 'everyone'
  || post.createdBy === userId
  || friendIds.has(post.createdBy)
);

const checkPostVisibility = async (req, post) => {
  if (post.audience !== 'friends' || post.createdBy === req.user?.id) {
    return { visible: true, error: null };
  }
  if (!req.user) return { visible: false, error: null };
  const { friendIds, error } = await getAcceptedFriendIds(req.supabaseUserClient, req.user.id);
  if (error) return { visible: false, error };
  return { visible: canViewPost(post, req.user.id, friendIds), error: null };
};

const getVisiblePost = async (req, postId) => {
  const { data, error } = await getPostRow(req, postId);
  if (error || !data) return { post: null, error };
  const post = fromDatabasePost(data);
  const visibility = await checkPostVisibility(req, post);
  return { post: visibility.visible ? post : null, error: visibility.error };
};

exports.getPosts = async (req, res) => {
  const admin = getAdminClient(req);
  const { data: rows, error } = await admin
    .from('campus_posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    console.error('Unable to load campus posts', error);
    return sendError(res, 503, 'Posts are unavailable');
  }

  const postsForViewer = (rows || []).map(fromDatabasePost);
  const hasFriendsOnlyPosts = postsForViewer.some((post) => (
    post.audience === 'friends' && post.createdBy !== req.user?.id
  ));
  const [friendResult, savedResult, hiddenResult, likedResult, followResult] = await Promise.all([
    req.user && hasFriendsOnlyPosts
      ? getAcceptedFriendIds(req.supabaseUserClient, req.user.id)
      : Promise.resolve({ friendIds: new Set(), error: null }),
    req.user
      ? admin.from('campus_saved_posts').select('post_id, collection_id').eq('user_id', req.user.id)
      : Promise.resolve({ data: [], error: null }),
    req.user
      ? admin.from('campus_hidden_posts').select('post_id').eq('user_id', req.user.id)
      : Promise.resolve({ data: [], error: null }),
    req.user
      ? admin.from('campus_post_likes').select('post_id').eq('user_id', req.user.id)
      : Promise.resolve({ data: [], error: null }),
    req.user
      ? admin.from('campus_follows').select('followed_id, is_favorite').eq('follower_id', req.user.id)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (
    friendResult.error
    || savedResult.error
    || hiddenResult.error
    || likedResult.error
    || followResult.error
  ) {
    console.error(
      'Unable to load campus post visibility preferences',
      friendResult.error
        || savedResult.error
        || hiddenResult.error
        || likedResult.error
        || followResult.error
    );
    return sendError(res, 503, 'Posts are unavailable');
  }

  const savedByPost = new Map((savedResult.data || []).map((savedPost) => [
    savedPost.post_id,
    savedPost.collection_id || null,
  ]));
  const hiddenIds = new Set((hiddenResult.data || []).map(({ post_id }) => post_id));
  const likedIds = new Set((likedResult.data || []).map(({ post_id }) => post_id));
  const followsByAuthor = new Map((followResult.data || []).map((follow) => [
    follow.followed_id,
    follow,
  ]));
  const visiblePosts = postsForViewer.filter((post) => (
    canViewPost(post, req.user?.id, friendResult.friendIds)
    && !hiddenIds.has(post.id)
  ));
  const { posts: postsWithMedia, error: mediaError } = await attachMediaUrls(req, visiblePosts);
  if (mediaError) return sendError(res, 503, 'Post media is unavailable');

  return res.json({
    success: true,
    data: postsWithMedia.map((post) => ({
      ...toPublicPost(post, req.user?.id, post.mediaUrl),
      liked: Boolean(req.user && likedIds.has(post.id)),
      saved: Boolean(req.user && savedByPost.has(post.id)),
      savedCollectionId: savedByPost.get(post.id) || null,
      isFollowing: Boolean(req.user && followsByAuthor.has(post.createdBy)),
      isFavorite: Boolean(req.user && followsByAuthor.get(post.createdBy)?.is_favorite),
    })),
  });
};

exports.getStories = async (req, res) => {
  const admin = getAdminClient(req);
  try {
    await deleteExpiredStories(req, admin, new Date().toISOString());
  } catch (cleanupError) {
    console.error('Unable to clean up expired campus stories', cleanupError);
    return sendError(res, 503, 'Stories are temporarily unavailable');
  }

  const { data: rows, error } = await admin
    .from('campus_stories')
    .select('*')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    console.error('Unable to load campus stories', error);
    return sendError(res, 503, 'Stories are unavailable');
  }

  const stories = (rows || []).map(fromDatabaseStory);
  const needsFriendships = stories.some((story) => (
    story.audience === 'friends' && story.createdBy !== req.user?.id
  ));
  let friendIds = new Set();
  if (req.user && needsFriendships) {
    const friendResult = await getAcceptedFriendIds(req.supabaseUserClient, req.user.id);
    if (friendResult.error) {
      console.error('Unable to check story audience permissions', friendResult.error);
      return sendError(res, 503, 'Stories are unavailable');
    }
    friendIds = friendResult.friendIds;
  }

  const visibleStories = stories.filter((story) => (
    story.audience === 'everyone'
    || story.createdBy === req.user?.id
    || friendIds.has(story.createdBy)
  ));
  const { posts: storiesWithMedia, error: mediaError } = await attachMediaUrls(
    req,
    visibleStories,
    { includeCarousel: false }
  );
  if (mediaError) return sendError(res, 503, 'Story media is unavailable');
  return res.json({
    success: true,
    data: storiesWithMedia.map((story) => toPublicStory(story, req.user?.id, story.mediaUrl)),
  });
};

exports.createStory = async (req, res) => {
  const body = req.body || {};
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const audience = body.audience === undefined ? 'everyone' : body.audience;
  if (!['everyone', 'friends'].includes(audience)) {
    return sendError(res, 400, 'Audience must be everyone or friends');
  }
  if (body.imagePath !== undefined || body.mediaPath !== undefined) {
    return sendError(res, 400, 'Upload story media as a file');
  }
  if (content.length > 5000 || (!content && !req.file)) {
    return sendError(res, 400, 'Story text must be 5000 characters or fewer, and text or media is required');
  }

  const admin = getAdminClient(req);
  let mediaPath;
  let mediaUrl;
  let mediaProvider;
  let mediaType;
  if (req.file) {
    const { fileTypeFromBuffer } = await import('file-type');
    const detectedType = await fileTypeFromBuffer(req.file.buffer);
    const mediaConfig = ALLOWED_POST_MEDIA_TYPES.get(detectedType?.mime);
    if (!mediaConfig || detectedType.mime !== req.file.mimetype) {
      return sendError(res, 400, 'The uploaded file is not a supported image or video');
    }
    if (req.file.size > mediaConfig.maxBytes) {
      const limit = mediaConfig.maxBytes / (1024 * 1024);
      return sendError(res, 413, `This ${detectedType.mime.startsWith('video/') ? 'video' : 'image'} must be ${limit} MB or smaller`);
    }

    const mediaId = `${req.user.id}/${randomUUID()}`;
    mediaPath = audience === 'everyone'
      ? mediaId
      : `${mediaId}.${mediaConfig.extension}`;
    mediaType = detectedType.mime;
    if (audience === 'everyone') {
      try {
        mediaUrl = await getCloudinaryStorage(req).uploadPublicMedia({
          publicId: mediaPath,
          body: req.file.buffer,
          contentType: detectedType.mime,
        });
        mediaProvider = 'cloudinary';
      } catch (uploadError) {
        console.error('Unable to upload public story media to Cloudinary', uploadError);
        return sendError(res, 503, 'Public media upload is unavailable');
      }
    } else {
      const { error: uploadError } = await admin.storage
        .from('post-images')
        .upload(mediaPath, req.file.buffer, {
          cacheControl: '3600',
          contentType: detectedType.mime,
          upsert: false,
        });
      if (uploadError) {
        console.error('Unable to store private story media', uploadError);
        return sendError(res, 503, 'Private media upload is unavailable');
      }
      mediaProvider = 'supabase';
    }
  }

  const createdAt = new Date();
  const storyRecord = {
    id: randomUUID(),
    author_id: req.user.id,
    author_name: req.user.displayName || '',
    author_avatar_path: req.user.avatarPath || null,
    author_role: Array.isArray(req.user.roles) && req.user.roles.includes('staff') ? 'Staff' : 'Student',
    content,
    audience,
    media_path: mediaPath || null,
    media_url: mediaUrl || null,
    media_provider: mediaProvider || null,
    media_type: mediaType || null,
    created_at: createdAt.toISOString(),
    expires_at: new Date(createdAt.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  };
  const { data, error } = await admin
    .from('campus_stories')
    .insert(storyRecord)
    .select('*')
    .single();
  if (error) {
    console.error('Unable to save campus story', error);
    try {
      await removeStoredStoryMedia(req, admin, fromDatabaseStory(storyRecord));
    } catch (cleanupError) {
      console.error('Unable to clean up unreferenced story media', cleanupError);
    }
    return sendError(res, 503, 'Story could not be saved');
  }

  const story = fromDatabaseStory(data);
  const { posts: storiesWithMedia, error: mediaError } = await attachMediaUrls(
    req,
    [story],
    { includeCarousel: false }
  );
  if (mediaError) {
    await admin.from('campus_stories').delete().eq('id', story.id);
    try {
      await removeStoredStoryMedia(req, admin, story);
    } catch (cleanupError) {
      console.error('Unable to clean up story media after link failure', cleanupError);
    }
    return sendError(res, 503, 'Story media is temporarily unavailable');
  }
  return res.status(201).json({
    success: true,
    data: toPublicStory(storiesWithMedia[0], req.user.id, storiesWithMedia[0].mediaUrl),
  });
};

exports.deleteStory = async (req, res) => {
  const admin = getAdminClient(req);
  const { data: row, error: loadError } = await admin
    .from('campus_stories')
    .select('*')
    .eq('id', req.params.id)
    .maybeSingle();
  if (loadError) {
    console.error('Unable to load story for deletion', loadError);
    return sendError(res, 503, 'Story could not be deleted');
  }
  if (!row) return sendError(res, 404, 'Story not found');
  if (row.author_id !== req.user.id) {
    return sendError(res, 403, 'You can only delete your own stories');
  }

  const { error } = await admin
    .from('campus_stories')
    .delete()
    .eq('id', row.id)
    .eq('author_id', req.user.id);
  if (error) {
    console.error('Unable to delete campus story', error);
    return sendError(res, 503, 'Story could not be deleted');
  }
  try {
    await removeStoredStoryMedia(req, admin, fromDatabaseStory(row));
  } catch (cleanupError) {
    console.error('Unable to remove deleted story media', cleanupError);
    return sendError(res, 503, 'Story was deleted, but its media could not be removed');
  }
  return res.json({ success: true, data: { id: row.id } });
};

const cleanUpUploadedMedia = async (req, admin, mediaItems, context) => {
  for (const media of mediaItems) {
    try {
      await removeStoredPostMedia(req, admin, media);
    } catch (cleanupError) {
      console.error(`Unable to clean up ${context}`, cleanupError);
    }
  }
};

exports.createPost = async (req, res) => {
  const body = req.body || {};
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  const audioLabel = typeof body.audioLabel === 'string' ? body.audioLabel.trim() : '';
  const audience = body.audience === undefined ? 'everyone' : body.audience;
  const files = Array.isArray(req.files) ? req.files : req.file ? [req.file] : [];
  if (!['everyone', 'friends'].includes(audience)) {
    return sendError(res, 400, 'Audience must be everyone or friends');
  }
  if (body.imagePath !== undefined || body.mediaPath !== undefined) {
    return sendError(res, 400, 'Upload post media as files');
  }
  if (content.length > 5000 || description.length > 5000 || (!content && !description && !files.length)) {
    return sendError(res, 400, 'Caption and description must each be 5000 characters or fewer, and text or media is required');
  }
  if (location.length > 150 || audioLabel.length > 150) {
    return sendError(res, 400, 'Location and audio labels must be 150 characters or fewer');
  }
  if (files.length > 5) return sendError(res, 400, 'Choose up to five photos or videos');

  const { fileTypeFromBuffer } = await import('file-type');
  const validatedFiles = [];
  let totalSize = 0;
  for (const file of files) {
    const detectedType = await fileTypeFromBuffer(file.buffer);
    const mediaConfig = ALLOWED_POST_MEDIA_TYPES.get(detectedType?.mime);
    if (!mediaConfig || detectedType.mime !== file.mimetype) {
      return sendError(res, 400, 'Each uploaded file must be a supported image or video');
    }
    if (file.size > mediaConfig.maxBytes) {
      const limit = mediaConfig.maxBytes / (1024 * 1024);
      return sendError(res, 413, `Each ${detectedType.mime.startsWith('video/') ? 'video' : 'image'} must be ${limit} MB or smaller`);
    }
    totalSize += file.size;
    validatedFiles.push({ file, mediaConfig, mediaType: detectedType.mime });
  }
  if (totalSize > 25 * 1024 * 1024) {
    return sendError(res, 413, 'Total post media must be 25 MB or smaller');
  }

  const admin = getAdminClient(req);
  const postId = randomUUID();
  const uploadedMedia = [];
  try {
    for (const { file, mediaConfig, mediaType } of validatedFiles) {
      const mediaId = `${req.user.id}/${postId}/${randomUUID()}`;
      const mediaPath = audience === 'everyone'
        ? mediaId
        : `${mediaId}.${mediaConfig.extension}`;
      let mediaUrl = null;
      let mediaProvider;
      if (audience === 'everyone') {
        mediaUrl = await getCloudinaryStorage(req).uploadPublicMedia({
          publicId: mediaPath,
          body: file.buffer,
          contentType: mediaType,
        });
        mediaProvider = 'cloudinary';
      } else {
        const { error } = await admin.storage
          .from('post-images')
          .upload(mediaPath, file.buffer, {
            cacheControl: '3600',
            contentType: mediaType,
            upsert: false,
          });
        if (error) throw error;
        mediaProvider = 'supabase';
      }
      uploadedMedia.push({
        position: uploadedMedia.length,
        mediaPath,
        mediaUrl,
        mediaProvider,
        mediaType,
      });
    }
  } catch (uploadError) {
    console.error('Unable to upload post carousel media', uploadError);
    await cleanUpUploadedMedia(req, admin, uploadedMedia, 'partially uploaded post media');
    return sendError(
      res,
      503,
      audience === 'everyone' ? 'Public media upload is unavailable' : 'Private media upload is unavailable'
    );
  }

  const firstMedia = uploadedMedia[0] || {};
  const postRecord = {
    id: postId,
    author_id: req.user.id,
    author_name: req.user.displayName || '',
    author_username: req.user.username || '',
    author_verified: req.user.studentVerificationStatus === 'verified',
    author_joined_at: req.user.joinedAt || null,
    author_college: req.user.college || '',
    author_avatar_path: req.user.avatarPath || null,
    author_role: Array.isArray(req.user.roles) && req.user.roles.includes('staff') ? 'Staff' : 'Student',
    content,
    description,
    location,
    audio_label: audioLabel,
    audience,
    media_path: firstMedia.mediaPath || null,
    media_url: firstMedia.mediaUrl || null,
    media_provider: firstMedia.mediaProvider || null,
    media_type: firstMedia.mediaType || null,
  };
  const { data, error } = await admin
    .from('campus_posts')
    .insert(postRecord)
    .select('*')
    .single();
  if (error) {
    console.error('Unable to save campus post', error);
    await cleanUpUploadedMedia(req, admin, uploadedMedia, 'unreferenced post media');
    return sendError(res, 503, 'Post could not be saved');
  }

  if (uploadedMedia.length) {
    const { error: mediaError } = await admin
      .from('campus_post_media')
      .insert(uploadedMedia.map((media) => ({
        post_id: postId,
        position: media.position,
        media_path: media.mediaPath,
        media_url: media.mediaUrl,
        media_provider: media.mediaProvider,
        media_type: media.mediaType,
      })));
    if (mediaError) {
      console.error('Unable to save post carousel media records', mediaError);
      await admin.from('campus_posts').delete().eq('id', postId);
      await cleanUpUploadedMedia(req, admin, uploadedMedia, 'post media after record failure');
      return sendError(res, 503, 'Post media could not be saved');
    }
  }

  const post = fromDatabasePost(data);
  const { posts: postsWithMedia, error: mediaError } = await attachMediaUrls(req, [post]);
  if (mediaError) {
    await admin.from('campus_posts').delete().eq('id', postId);
    await cleanUpUploadedMedia(req, admin, uploadedMedia, 'post media after link failure');
    return sendError(res, 503, 'Post media is temporarily unavailable');
  }
  return res.status(201).json({
    success: true,
    data: {
      ...toPublicPost(postsWithMedia[0], req.user.id, postsWithMedia[0].mediaUrl),
      liked: false,
      saved: false,
      isFollowing: false,
      isFavorite: false,
    },
  });
};

exports.updatePost = async (req, res) => {
  const admin = getAdminClient(req);
  const { data: row, error: loadError } = await getPostRow(req, req.params.id);
  if (loadError) {
    console.error('Unable to load post for editing', loadError);
    return sendError(res, 503, 'Post could not be updated');
  }
  if (!row) return sendError(res, 404, 'Post not found');
  const post = fromDatabasePost(row);
  if (post.createdBy !== req.user.id) return sendError(res, 403, 'You can only edit your own posts');

  const body = req.body || {};
  if (typeof body.content !== 'string') {
    return sendError(res, 400, 'Post caption is required');
  }
  const content = body.content.trim();
  const description = body.description === undefined
    ? post.description
    : typeof body.description === 'string' ? body.description.trim() : null;
  const location = body.location === undefined
    ? post.location
    : typeof body.location === 'string' ? body.location.trim() : null;
  const audioLabel = body.audioLabel === undefined
    ? post.audioLabel
    : typeof body.audioLabel === 'string' ? body.audioLabel.trim() : null;
  if (content.length > 5000 || description === null || description.length > 5000) {
    return sendError(res, 400, 'Caption and description must each be 5000 characters or fewer');
  }
  if (location === null || audioLabel === null) {
    return sendError(res, 400, 'Location and audio labels must be text');
  }
  if (location.length > 150 || audioLabel.length > 150) {
    return sendError(res, 400, 'Location and audio labels must be 150 characters or fewer');
  }
  if (!content && !description && !post.mediaPath) {
    return sendError(res, 400, 'A post must contain a caption, description, or media');
  }
  const audience = body.audience === undefined ? (post.audience || 'everyone') : body.audience;
  if (!['everyone', 'friends'].includes(audience)) {
    return sendError(res, 400, 'Audience must be everyone or friends');
  }
  if (post.mediaPath && audience !== post.audience) {
    return sendError(
      res,
      400,
      'A post with media cannot change its audience. Delete and recreate it with the intended audience.'
    );
  }

  const { data, error } = await admin
    .from('campus_posts')
    .update({
      content,
      description,
      location,
      audio_label: audioLabel,
      audience,
      updated_at: new Date().toISOString(),
    })
    .eq('id', post.id)
    .eq('author_id', req.user.id)
    .select('*')
    .maybeSingle();
  if (error) {
    console.error('Unable to update campus post', error);
    return sendError(res, 503, 'Post could not be updated');
  }
  if (!data) return sendError(res, 404, 'Post not found');
  const updatedPost = fromDatabasePost(data);
  const { posts: postsWithMedia, error: mediaError } = await attachMediaUrls(req, [updatedPost]);
  if (mediaError) return sendError(res, 503, 'Post media is unavailable');
  return res.json({
    success: true,
    data: {
      ...toPublicPost(postsWithMedia[0], req.user.id, postsWithMedia[0].mediaUrl),
      liked: false,
      saved: false,
    },
  });
};

exports.deletePost = async (req, res) => {
  const admin = getAdminClient(req);
  const { data: row, error: loadError } = await getPostRow(req, req.params.id);
  if (loadError) {
    console.error('Unable to load post for deletion', loadError);
    return sendError(res, 503, 'Post could not be deleted');
  }
  if (!row) return sendError(res, 404, 'Post not found');
  const post = fromDatabasePost(row);
  if (post.createdBy !== req.user.id) return sendError(res, 403, 'You can only delete your own posts');
  const { data: mediaRows, error: mediaLoadError } = await admin
    .from('campus_post_media')
    .select('media_path, media_url, media_provider, media_type')
    .eq('post_id', post.id);
  if (mediaLoadError) {
    console.error('Unable to load post media before deletion', mediaLoadError);
    return sendError(res, 503, 'Post could not be deleted');
  }

  const { data, error } = await admin
    .from('campus_posts')
    .delete()
    .eq('id', post.id)
    .eq('author_id', req.user.id)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error('Unable to delete campus post', error);
    return sendError(res, 503, 'Post could not be deleted');
  }
  if (!data) return sendError(res, 404, 'Post not found');

  let warning = '';
  const mediaToRemove = mediaRows?.length
    ? mediaRows
    : post.mediaPath ? [{
      media_path: post.mediaPath,
      media_url: post.mediaUrl,
      media_provider: row.media_provider,
      media_type: post.mediaType,
    }] : [];
  for (const media of mediaToRemove) {
    try {
      await removeStoredPostMedia(req, admin, {
        mediaPath: media.media_path,
        mediaUrl: media.media_url,
        mediaProvider: media.media_provider,
        mediaType: media.media_type,
      });
    } catch (mediaError) {
      console.error('Unable to remove deleted post media', mediaError);
      warning = 'The post was deleted, but some uploaded media could not be removed.';
    }
  }
  return res.json({ success: true, data: { id: post.id, warning } });
};

exports.likePost = async (req, res) => {
  const admin = getAdminClient(req);
  const { post, error: loadError } = await getVisiblePost(req, req.params.id);
  if (loadError) {
    console.error('Unable to verify post before liking', loadError);
    return sendError(res, 503, 'Post could not be liked');
  }
  if (!post) return sendError(res, 404, 'Post not found');

  const { data: existingLike, error: likeError } = await admin
    .from('campus_post_likes')
    .select('post_id')
    .eq('post_id', post.id)
    .eq('user_id', req.user.id)
    .maybeSingle();
  if (likeError) {
    console.error('Unable to load post like', likeError);
    return sendError(res, 503, 'Post could not be liked');
  }

  const mutation = existingLike
    ? admin.from('campus_post_likes').delete().eq('post_id', post.id).eq('user_id', req.user.id)
    : admin.from('campus_post_likes').insert({ post_id: post.id, user_id: req.user.id });
  const { error: mutationError } = await mutation;
  if (mutationError) {
    console.error('Unable to update post like', mutationError);
    return sendError(res, 503, 'Post could not be liked');
  }

  const { data: updatedRow, error: postError } = await getPostRow(req, post.id);
  if (postError || !updatedRow) {
    console.error('Unable to reload post after like update', postError);
    return sendError(res, 503, 'Post like status is unavailable');
  }
  const updatedPost = fromDatabasePost(updatedRow);
  const { posts: postsWithMedia, error: mediaError } = await attachMediaUrls(req, [updatedPost]);
  if (mediaError) return sendError(res, 503, 'Post media is unavailable');
  return res.json({
    success: true,
    data: {
      ...toPublicPost(postsWithMedia[0], req.user.id, postsWithMedia[0].mediaUrl),
      liked: !existingLike,
      saved: false,
    },
  });
};

exports.getPostComments = async (req, res) => {
  const { post, error: loadError } = await getVisiblePost(req, req.params.id);
  if (loadError) {
    console.error('Unable to verify post before loading comments', loadError);
    return sendError(res, 503, 'Comments are unavailable');
  }
  if (!post) return sendError(res, 404, 'Post not found');

  const admin = getAdminClient(req);
  const { data, error } = await admin
    .from('campus_post_comments')
    .select('id, author_id, author_name, author_avatar_path, content, created_at, parent_comment_id, likes_count')
    .eq('post_id', post.id)
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) {
    console.error('Unable to load post comments', error);
    return sendError(res, 503, 'Comments are unavailable');
  }
  const { data: likedComments, error: likesError } = req.user
    ? await admin
      .from('campus_post_comment_likes')
      .select('comment_id')
      .eq('user_id', req.user.id)
    : { data: [], error: null };
  if (likesError) {
    console.error('Unable to load comment likes', likesError);
    return sendError(res, 503, 'Comment likes are unavailable');
  }
  const likedIds = new Set((likedComments || []).map(({ comment_id }) => comment_id));
  const comments = (data || []).map((comment) => ({
    id: comment.id,
    author: comment.author_name || '',
    avatarPath: comment.author_avatar_path || '',
    content: comment.content,
    createdAt: comment.created_at,
    parentCommentId: comment.parent_comment_id || '',
    likes: comment.likes_count || 0,
    liked: likedIds.has(comment.id),
    isOwner: comment.author_id === req.user?.id,
    replies: [],
  }));
  const commentsById = new Map(comments.map((comment) => [comment.id, comment]));
  const topLevelComments = [];
  for (const comment of comments) {
    const parent = commentsById.get(comment.parentCommentId);
    if (parent) parent.replies.push(comment);
    else topLevelComments.push(comment);
  }
  return res.json({
    success: true,
    data: topLevelComments,
  });
};

exports.createPostComment = async (req, res) => {
  const { post, error: loadError } = await getVisiblePost(req, req.params.id);
  if (loadError) {
    console.error('Unable to verify post before commenting', loadError);
    return sendError(res, 503, 'Comment could not be added');
  }
  if (!post) return sendError(res, 404, 'Post not found');

  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!content || content.length > 2000) {
    return sendError(res, 400, 'Comment must contain 1 to 2000 characters');
  }
  const admin = getAdminClient(req);
  const parentCommentId = req.body?.parentCommentId || null;
  if (parentCommentId !== null) {
    if (typeof parentCommentId !== 'string' || !UUID_PATTERN.test(parentCommentId)) {
      return sendError(res, 400, 'A valid parent comment is required for a reply');
    }
    const { data: parent, error: parentError } = await admin
      .from('campus_post_comments')
      .select('id, parent_comment_id')
      .eq('post_id', post.id)
      .eq('id', parentCommentId)
      .maybeSingle();
    if (parentError) {
      console.error('Unable to verify reply target', parentError);
      return sendError(res, 503, 'Reply could not be added');
    }
    if (!parent || parent.parent_comment_id) {
      return sendError(res, 400, 'Replies must be attached to a top-level comment');
    }
  }
  const { data: comment, error } = await admin
    .from('campus_post_comments')
    .insert({
      post_id: post.id,
      author_id: req.user.id,
      author_name: req.user.displayName || '',
      author_avatar_path: req.user.avatarPath || null,
      content,
      parent_comment_id: parentCommentId,
    })
    .select('id, author_id, author_name, author_avatar_path, content, created_at, parent_comment_id, likes_count')
    .single();
  if (error) {
    console.error('Unable to save post comment', error);
    return sendError(res, 503, 'Comment could not be added');
  }

  const { data: updatedPost, error: countError } = await admin
    .from('campus_posts')
    .select('comments_count')
    .eq('id', post.id)
    .maybeSingle();
  if (countError || !updatedPost) {
    console.error('Unable to load updated comment count', countError);
    return sendError(res, 503, 'Comment was saved, but its count is temporarily unavailable');
  }
  return res.status(201).json({
    success: true,
    data: {
      comment: {
        id: comment.id,
        author: comment.author_name || '',
        avatarPath: comment.author_avatar_path || '',
        content: comment.content,
        createdAt: comment.created_at,
        parentCommentId: comment.parent_comment_id || '',
        likes: comment.likes_count || 0,
        liked: false,
        isOwner: true,
        replies: [],
      },
      commentCount: updatedPost.comments_count,
    },
  });
};

exports.likePostComment = async (req, res) => {
  const { post, error: loadError } = await getVisiblePost(req, req.params.id);
  if (loadError) {
    console.error('Unable to verify post before liking comment', loadError);
    return sendError(res, 503, 'Comment could not be liked');
  }
  if (!post) return sendError(res, 404, 'Post not found');
  const admin = getAdminClient(req);
  const { data: comment, error: commentError } = await admin
    .from('campus_post_comments')
    .select('id, likes_count')
    .eq('post_id', post.id)
    .eq('id', req.params.commentId)
    .maybeSingle();
  if (commentError) {
    console.error('Unable to load comment before liking', commentError);
    return sendError(res, 503, 'Comment could not be liked');
  }
  if (!comment) return sendError(res, 404, 'Comment not found');

  const { data: existingLike, error: likeError } = await admin
    .from('campus_post_comment_likes')
    .select('comment_id')
    .eq('comment_id', comment.id)
    .eq('user_id', req.user.id)
    .maybeSingle();
  if (likeError) {
    console.error('Unable to load comment like', likeError);
    return sendError(res, 503, 'Comment could not be liked');
  }
  const mutation = existingLike
    ? admin.from('campus_post_comment_likes')
      .delete()
      .eq('comment_id', comment.id)
      .eq('user_id', req.user.id)
    : admin.from('campus_post_comment_likes')
      .insert({ comment_id: comment.id, user_id: req.user.id });
  const { error: mutationError } = await mutation;
  if (mutationError) {
    console.error('Unable to update comment like', mutationError);
    return sendError(res, 503, 'Comment could not be liked');
  }
  const { data: updatedComment, error: countError } = await admin
    .from('campus_post_comments')
    .select('likes_count')
    .eq('id', comment.id)
    .maybeSingle();
  if (countError || !updatedComment) {
    console.error('Unable to reload comment like count', countError);
    return sendError(res, 503, 'Comment like status is unavailable');
  }
  return res.json({
    success: true,
    data: { commentId: comment.id, liked: !existingLike, likes: updatedComment.likes_count },
  });
};

exports.savePost = async (req, res) => {
  const desiredSavedState = req.body?.saved;
  if (typeof desiredSavedState !== 'boolean') {
    return sendError(res, 400, 'Saved state must be true or false');
  }
  const collectionId = req.body?.collectionId || null;
  if (collectionId && (typeof collectionId !== 'string' || !UUID_PATTERN.test(collectionId))) {
    return sendError(res, 400, 'Choose a valid saved collection');
  }
  const { post, error: loadError } = await getVisiblePost(req, req.params.id);
  if (loadError) {
    console.error('Unable to verify post before saving', loadError);
    return sendError(res, 503, 'Post could not be saved');
  }
  if (!post) return sendError(res, 404, 'Post not found');

  const admin = getAdminClient(req);
  if (desiredSavedState && collectionId) {
    const { data: collection, error: collectionError } = await admin
      .from('campus_saved_collections')
      .select('id')
      .eq('id', collectionId)
      .eq('user_id', req.user.id)
      .maybeSingle();
    if (collectionError) {
      console.error('Unable to verify saved collection', collectionError);
      return sendError(res, 503, 'Post could not be saved');
    }
    if (!collection) return sendError(res, 404, 'Saved collection not found');
  }
  const { error } = desiredSavedState
    ? await admin.from('campus_saved_posts').upsert(
      { user_id: req.user.id, post_id: post.id, collection_id: collectionId },
      { onConflict: 'user_id,post_id' }
    )
    : await admin.from('campus_saved_posts')
      .delete()
      .eq('user_id', req.user.id)
      .eq('post_id', post.id);
  if (error) {
    console.error('Unable to update saved post', error);
    return sendError(res, 503, 'Post save status could not be updated');
  }
  return res.json({
    success: true,
    data: { postId: post.id, saved: desiredSavedState, collectionId: desiredSavedState ? collectionId : null },
  });
};

exports.getSavedCollections = async (req, res) => {
  const { data, error } = await getAdminClient(req)
    .from('campus_saved_collections')
    .select('id, name, created_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) {
    console.error('Unable to load saved collections', error);
    return sendError(res, 503, 'Saved collections are unavailable');
  }
  return res.json({
    success: true,
    data: (data || []).map(({ id, name, created_at }) => ({ id, name, createdAt: created_at })),
  });
};

exports.getSavedPosts = async (req, res) => {
  const admin = getAdminClient(req);
  const { data: savedRows, error: savedError } = await admin
    .from('campus_saved_posts')
    .select('post_id, collection_id')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(100);
  if (savedError) {
    console.error('Unable to load saved posts', savedError);
    return sendError(res, 503, 'Saved posts are unavailable');
  }
  if (!savedRows?.length) return res.json({ success: true, data: [] });

  const postIds = savedRows.map(({ post_id }) => post_id);
  const { data: postRows, error: postsError } = await admin
    .from('campus_posts')
    .select('*')
    .in('id', postIds);
  if (postsError) {
    console.error('Unable to load saved post records', postsError);
    return sendError(res, 503, 'Saved posts are unavailable');
  }
  const postsById = new Map((postRows || []).map((row) => [row.id, fromDatabasePost(row)]));
  const candidatePosts = savedRows
    .map(({ post_id }) => postsById.get(post_id))
    .filter(Boolean);
  const hasFriendsOnlyPosts = candidatePosts.some((post) => (
    post.audience === 'friends' && post.createdBy !== req.user.id
  ));
  const friendResult = hasFriendsOnlyPosts
    ? await getAcceptedFriendIds(req.supabaseUserClient, req.user.id)
    : { friendIds: new Set(), error: null };
  if (friendResult.error) {
    console.error('Unable to verify saved post visibility', friendResult.error);
    return sendError(res, 503, 'Saved posts are unavailable');
  }
  const [hiddenResult, likedResult, followsResult] = await Promise.all([
    admin.from('campus_hidden_posts')
      .select('post_id')
      .eq('user_id', req.user.id)
      .in('post_id', postIds),
    admin.from('campus_post_likes')
      .select('post_id')
      .eq('user_id', req.user.id)
      .in('post_id', postIds),
    admin.from('campus_follows')
      .select('followed_id, is_favorite')
      .eq('follower_id', req.user.id),
  ]);
  if (hiddenResult.error || likedResult.error || followsResult.error) {
    console.error(
      'Unable to load saved post preferences',
      hiddenResult.error || likedResult.error || followsResult.error
    );
    return sendError(res, 503, 'Saved posts are unavailable');
  }
  const hiddenIds = new Set((hiddenResult.data || []).map(({ post_id }) => post_id));
  const likedIds = new Set((likedResult.data || []).map(({ post_id }) => post_id));
  const followsByAuthor = new Map((followsResult.data || []).map((follow) => [
    follow.followed_id,
    follow,
  ]));
  const visiblePosts = candidatePosts.filter((post) => (
    canViewPost(post, req.user.id, friendResult.friendIds)
    && !hiddenIds.has(post.id)
  ));
  const { posts: postsWithMedia, error: mediaError } = await attachMediaUrls(req, visiblePosts);
  if (mediaError) return sendError(res, 503, 'Saved post media is unavailable');
  const savedByPost = new Map(savedRows.map(({ post_id, collection_id }) => [
    post_id,
    collection_id || null,
  ]));
  return res.json({
    success: true,
    data: postsWithMedia.map((post) => ({
      ...toPublicPost(post, req.user.id, post.mediaUrl),
      liked: likedIds.has(post.id),
      saved: true,
      savedCollectionId: savedByPost.get(post.id) || null,
      isFollowing: followsByAuthor.has(post.authorId),
      isFavorite: Boolean(followsByAuthor.get(post.authorId)?.is_favorite),
    })),
  });
};

exports.createSavedCollection = async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 60) {
    return sendError(res, 400, 'Collection name must contain 1 to 60 characters');
  }
  const { data, error } = await getAdminClient(req)
    .from('campus_saved_collections')
    .insert({ user_id: req.user.id, name })
    .select('id, name, created_at')
    .single();
  if (error) {
    if (error.code === '23505') return sendError(res, 409, 'A collection with that name already exists');
    console.error('Unable to create saved collection', error);
    return sendError(res, 503, 'Saved collection could not be created');
  }
  return res.status(201).json({
    success: true,
    data: { id: data.id, name: data.name, createdAt: data.created_at },
  });
};

exports.deleteSavedCollection = async (req, res) => {
  if (!UUID_PATTERN.test(req.params.id)) return sendError(res, 400, 'Choose a valid saved collection');
  const { data, error } = await getAdminClient(req)
    .from('campus_saved_collections')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error('Unable to delete saved collection', error);
    return sendError(res, 503, 'Saved collection could not be deleted');
  }
  if (!data) return sendError(res, 404, 'Saved collection not found');
  return res.json({ success: true, data: { id: data.id } });
};

exports.sharePostWithFriends = async (req, res) => {
  const { post, error: postError } = await getVisiblePost(req, req.params.id);
  if (postError) {
    console.error('Unable to verify post before sharing', postError);
    return sendError(res, 503, 'Post could not be shared');
  }
  if (!post) return sendError(res, 404, 'Post not found');

  const recipientIds = req.body?.recipientIds;
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (
    !Array.isArray(recipientIds)
    || recipientIds.length < 1
    || recipientIds.length > 20
    || recipientIds.some((id) => typeof id !== 'string' || !UUID_PATTERN.test(id))
  ) {
    return sendError(res, 400, 'Choose between 1 and 20 valid friends');
  }
  if (new Set(recipientIds).size !== recipientIds.length || recipientIds.includes(req.user.id)) {
    return sendError(res, 400, 'Choose each friend only once');
  }
  if (message.length > 500) return sendError(res, 400, 'Share message must be 500 characters or fewer');

  const { friendIds, error: friendsError } = await getAcceptedFriendIds(
    req.supabaseUserClient,
    req.user.id
  );
  if (friendsError) {
    console.error('Unable to verify friends for post sharing', friendsError);
    return sendError(res, 503, 'Post could not be shared');
  }
  if (recipientIds.some((id) => !friendIds.has(id))) {
    return sendError(res, 403, 'Posts can only be shared with accepted friends');
  }

  const { data, error } = await getAdminClient(req)
    .from('campus_post_shares')
    .insert(recipientIds.map((recipientId) => ({
      post_id: post.id,
      sender_id: req.user.id,
      recipient_id: recipientId,
      message,
    })))
    .select('id');
  if (error) {
    console.error('Unable to save post shares', error);
    return sendError(res, 503, 'Post could not be shared');
  }
  return res.status(201).json({
    success: true,
    data: { postId: post.id, sharedCount: data?.length || recipientIds.length },
  });
};

exports.getPostShares = async (req, res) => {
  const admin = getAdminClient(req);
  const { data: shares, error } = await admin
    .from('campus_post_shares')
    .select('id, post_id, sender_id, message, created_at')
    .eq('recipient_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) {
    console.error('Unable to load shared posts', error);
    return sendError(res, 503, 'Shared posts are unavailable');
  }
  if (!shares?.length) return res.json({ success: true, data: [] });

  const postIds = [...new Set(shares.map(({ post_id }) => post_id))];
  const senderIds = [...new Set(shares.map(({ sender_id }) => sender_id))];
  const [{ data: postRows, error: postsError }, { data: senderRows, error: sendersError }] = await Promise.all([
    admin.from('campus_posts').select('*').in('id', postIds),
    admin.from('profiles').select('id, display_name, avatar_path').in('id', senderIds),
  ]);
  if (postsError || sendersError) {
    console.error('Unable to load shared post details', postsError || sendersError);
    return sendError(res, 503, 'Shared posts are unavailable');
  }
  const postsById = new Map((postRows || []).map((row) => [row.id, fromDatabasePost(row)]));
  const sendersById = new Map((senderRows || []).map((row) => [row.id, row]));
  const candidatePosts = [...postsById.values()];
  const needsFriendships = candidatePosts.some((post) => (
    post.audience === 'friends' && post.createdBy !== req.user.id
  ));
  let friendIds = new Set();
  if (needsFriendships) {
    const friendResult = await getAcceptedFriendIds(req.supabaseUserClient, req.user.id);
    if (friendResult.error) {
      console.error('Unable to check shared post permissions', friendResult.error);
      return sendError(res, 503, 'Shared posts are unavailable');
    }
    friendIds = friendResult.friendIds;
  }
  const { data: hiddenRows, error: hiddenError } = await admin
    .from('campus_hidden_posts')
    .select('post_id')
    .eq('user_id', req.user.id)
    .in('post_id', postIds);
  if (hiddenError) {
    console.error('Unable to check hidden shared posts', hiddenError);
    return sendError(res, 503, 'Shared posts are unavailable');
  }
  const hiddenIds = new Set((hiddenRows || []).map(({ post_id }) => post_id));
  const visiblePosts = candidatePosts.filter((post) => (
    canViewPost(post, req.user.id, friendIds) && !hiddenIds.has(post.id)
  ));
  const { posts: postsWithMedia, error: mediaError } = await attachMediaUrls(req, visiblePosts);
  if (mediaError) return sendError(res, 503, 'Shared post media is unavailable');
  const visiblePostIds = postsWithMedia.map(({ id }) => id);
  const visibleAuthorIds = [...new Set(postsWithMedia.map(({ authorId }) => authorId))];
  const [likedResult, savedResult, followsResult] = visiblePostIds.length
    ? await Promise.all([
        admin.from('campus_post_likes')
          .select('post_id')
          .eq('user_id', req.user.id)
          .in('post_id', visiblePostIds),
        admin.from('campus_saved_posts')
          .select('post_id, collection_id')
          .eq('user_id', req.user.id)
          .in('post_id', visiblePostIds),
        admin.from('campus_follows')
          .select('followed_id, is_favorite')
          .eq('follower_id', req.user.id)
          .in('followed_id', visibleAuthorIds),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (likedResult.error || savedResult.error || followsResult.error) {
    console.error(
      'Unable to load shared post preferences',
      likedResult.error || savedResult.error || followsResult.error
    );
    return sendError(res, 503, 'Shared posts are unavailable');
  }
  const likedIds = new Set((likedResult.data || []).map(({ post_id }) => post_id));
  const savedByPost = new Map((savedResult.data || []).map((savedPost) => [
    savedPost.post_id,
    savedPost.collection_id || null,
  ]));
  const followsByAuthor = new Map((followsResult.data || []).map((follow) => [
    follow.followed_id,
    follow,
  ]));
  const publicPostsById = new Map(postsWithMedia.map((post) => [
    post.id,
    {
      ...toPublicPost(post, req.user.id, post.mediaUrl),
      liked: likedIds.has(post.id),
      saved: savedByPost.has(post.id),
      savedCollectionId: savedByPost.get(post.id) || null,
      isFollowing: followsByAuthor.has(post.authorId),
      isFavorite: Boolean(followsByAuthor.get(post.authorId)?.is_favorite),
    },
  ]));
  return res.json({
    success: true,
    data: shares.flatMap((share) => {
      const post = publicPostsById.get(share.post_id);
      if (!post) return [];
      const sender = sendersById.get(share.sender_id);
      return [{
        id: share.id,
        message: share.message,
        createdAt: share.created_at,
        sender: sender?.display_name || 'Campus member',
        senderAvatarPath: sender?.avatar_path || '',
        post,
      }];
    }),
  });
};

exports.setFollowing = async (req, res) => {
  const followedId = req.params.id;
  const following = req.body?.following;
  if (!UUID_PATTERN.test(followedId) || followedId === req.user.id) {
    return sendError(res, 400, 'Choose a valid campus member');
  }
  if (typeof following !== 'boolean') return sendError(res, 400, 'Following state must be true or false');
  const admin = getAdminClient(req);
  const { error } = following
    ? await admin.from('campus_follows').upsert(
      { follower_id: req.user.id, followed_id: followedId },
      { onConflict: 'follower_id,followed_id' }
    )
    : await admin.from('campus_follows')
      .delete()
      .eq('follower_id', req.user.id)
      .eq('followed_id', followedId);
  if (error) {
    console.error('Unable to update follow relationship', error);
    return sendError(res, 503, 'Follow status could not be updated');
  }
  return res.json({ success: true, data: { userId: followedId, following } });
};

exports.setFavorite = async (req, res) => {
  const followedId = req.params.id;
  const favorite = req.body?.favorite;
  if (!UUID_PATTERN.test(followedId) || followedId === req.user.id) {
    return sendError(res, 400, 'Choose a valid campus member');
  }
  if (typeof favorite !== 'boolean') return sendError(res, 400, 'Favorite state must be true or false');
  const admin = getAdminClient(req);
  const mutation = favorite
    ? admin.from('campus_follows').upsert(
      { follower_id: req.user.id, followed_id: followedId, is_favorite: true },
      { onConflict: 'follower_id,followed_id' }
    )
    : admin.from('campus_follows')
      .update({ is_favorite: false })
      .eq('follower_id', req.user.id)
      .eq('followed_id', followedId);
  const { error } = await mutation;
  if (error) {
    console.error('Unable to update favorite relationship', error);
    return sendError(res, 503, 'Favorite status could not be updated');
  }
  return res.json({ success: true, data: { userId: followedId, favorite } });
};

exports.hidePost = async (req, res) => {
  const { post, error: loadError } = await getVisiblePost(req, req.params.id);
  if (loadError) {
    console.error('Unable to verify post before hiding', loadError);
    return sendError(res, 503, 'Post could not be hidden');
  }
  if (!post) return sendError(res, 404, 'Post not found');

  const { error } = await getAdminClient(req)
    .from('campus_hidden_posts')
    .upsert(
      { user_id: req.user.id, post_id: post.id },
      { onConflict: 'user_id,post_id', ignoreDuplicates: true }
    );
  if (error) {
    console.error('Unable to hide campus post', error);
    return sendError(res, 503, 'Post could not be hidden');
  }
  return res.json({ success: true, data: { postId: post.id, hidden: true } });
};

exports.restoreHiddenPost = async (req, res) => {
  const { error } = await getAdminClient(req)
    .from('campus_hidden_posts')
    .delete()
    .eq('user_id', req.user.id)
    .eq('post_id', req.params.id);
  if (error) {
    console.error('Unable to restore campus post', error);
    return sendError(res, 503, 'Post could not be restored');
  }
  return res.json({ success: true, data: { postId: req.params.id, hidden: false } });
};


exports.reportPost = async (req, res) => {
  const { post, error: loadError } = await getVisiblePost(req, req.params.id);
  if (loadError) {
    console.error('Unable to verify post before reporting', loadError);
    return sendError(res, 503, 'Post could not be reported');
  }
  if (!post) return sendError(res, 404, 'Post not found');
  if (post.createdBy === req.user.id) return sendError(res, 400, 'You cannot report your own post');

  const body = req.body || {};
  const allowedReasons = ['spam', 'harassment', 'hate', 'violence', 'inappropriate', 'other'];
  const reason = typeof body.reason === 'string' ? body.reason : '';
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  if (!allowedReasons.includes(reason)) return sendError(res, 400, 'Choose a valid report reason');
  if (details.length > 1000) return sendError(res, 400, 'Report details must be 1000 characters or fewer');

  const { data: report, error } = await getAdminClient(req)
    .from('post_reports')
    .insert({
      post_id: post.id,
      post_author_id: post.createdBy,
      reporter_id: req.user.id,
      reason,
      details,
      post_text: post.content || '',
      media_path: post.mediaPath || null,
      audience: post.audience || 'everyone',
    })
    .select('id, status')
    .single();

  if (error?.code === '23505') {
    return sendError(res, 409, 'You have already reported this post');
  }
  if (error) {
    console.error('Unable to submit post report', error);
    return sendError(res, 503, 'Report could not be submitted');
  }
  return res.status(201).json({ success: true, data: report });
};

exports.getPostReports = async (req, res) => {
  const { data: reports, error } = await getAdminClient(req)
    .from('post_reports')
    .select('id, post_id, post_author_id, reporter_id, reason, details, post_text, media_path, audience, status, created_at')
    .eq('status', 'open')
    .order('created_at', { ascending: true })
    .limit(50);

  if (error) {
    console.error('Unable to load post reports', error);
    return sendError(res, 503, 'Post reports are unavailable');
  }

  const reportRows = reports || [];
  const userIds = [...new Set(reportRows.flatMap(({ post_author_id, reporter_id }) => [
    post_author_id,
    reporter_id,
  ]))];
  const profileResult = userIds.length
    ? await getAdminClient(req)
      .from('profiles')
      .select('id, display_name, avatar_path')
      .in('id', userIds)
    : { data: [], error: null };
  if (profileResult.error) {
    console.error('Unable to load post report identities', profileResult.error);
    return sendError(res, 503, 'Post reports are unavailable');
  }
  const profilesById = new Map((profileResult.data || []).map((profile) => [profile.id, profile]));
  const data = reportRows.map((report) => ({
    id: report.id,
    postId: report.post_id,
    postAuthorId: report.post_author_id,
    postAuthor: profilesById.get(report.post_author_id)?.display_name || 'Campus member',
    postAuthorAvatarPath: profilesById.get(report.post_author_id)?.avatar_path || '',
    reporterId: report.reporter_id,
    reporter: profilesById.get(report.reporter_id)?.display_name || 'Campus member',
    reason: report.reason,
    details: report.details,
    postText: report.post_text,
    mediaPath: report.media_path,
    audience: report.audience,
    status: report.status,
    createdAt: report.created_at,
  }));
  return res.json({ success: true, data });
};

exports.resolvePostReport = async (req, res) => {
  const body = req.body || {};
  if (!['reviewed', 'dismissed'].includes(body.status)) {
    return sendError(res, 400, 'Choose reviewed or dismissed');
  }
  const { data: report, error } = await getAdminClient(req)
    .from('post_reports')
    .update({
      status: body.status,
      resolved_at: new Date().toISOString(),
      resolved_by: req.user.id,
    })
    .eq('id', req.params.id)
    .eq('status', 'open')
    .select('id, status')
    .maybeSingle();

  if (error) {
    console.error('Unable to resolve post report', error);
    return sendError(res, 503, 'Post report could not be updated');
  }
  if (!report) return sendError(res, 404, 'Open report not found');
  return res.json({ success: true, data: report });
};

exports.getFriends = async (req, res) => {
  const { friendships, error } = await getFriendships(req.supabaseUserClient, req.user.id);
  if (error) {
    console.error('Unable to load friend relationships', error);
    return sendError(res, 503, 'Friend relationships are unavailable');
  }
  const { profiles, error: profilesError } = await getFriendProfiles(friendships, req.user.id);
  if (profilesError) {
    console.error('Unable to load friend profiles', profilesError);
    return sendError(res, 503, 'Friend relationships are unavailable');
  }

  const withIdentity = (friendship) => {
    const userId = friendship.requester_id === req.user.id
      ? friendship.recipient_id
      : friendship.requester_id;
    const profile = profiles.get(userId);
    return {
      id: friendship.id,
      userId,
      name: profile?.display_name || 'Campus member',
      avatarPath: profile?.avatar_path || '',
      createdAt: friendship.created_at,
      status: friendship.status,
    };
  };
  return res.json({
    success: true,
    data: {
      friends: friendships
        .filter(({ status }) => status === 'accepted')
        .map(withIdentity),
      incomingRequests: friendships
        .filter(({ status, recipient_id }) => status === 'pending' && recipient_id === req.user.id)
        .map(withIdentity),
      outgoingRequests: friendships
        .filter(({ status, requester_id }) => status === 'pending' && requester_id === req.user.id)
        .map(withIdentity),
    },
  });
};

exports.searchFriends = async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (query.length < 2 || query.length > 50) {
    return sendError(res, 400, 'Search with 2 to 50 characters');
  }
  const escapedQuery = query.replace(/[\\%_]/g, '\\$&');
  const [{ data: profiles, error }, friendshipResult] = await Promise.all([
    getSupabaseAdmin()
      .from('profiles')
      .select('id, display_name, avatar_path')
      .neq('id', req.user.id)
      .ilike('display_name', `%${escapedQuery}%`)
      .order('display_name', { ascending: true })
      .limit(25),
    getFriendships(req.supabaseUserClient, req.user.id),
  ]);
  if (error || friendshipResult.error) {
    console.error('Unable to search campus members', error || friendshipResult.error);
    return sendError(res, 503, 'Member search is unavailable');
  }
  const activeIds = new Set(
    friendshipResult.friendships
      .filter(({ status }) => status === 'accepted' || status === 'pending')
      .map(({ requester_id, recipient_id }) => (
        requester_id === req.user.id ? recipient_id : requester_id
      ))
  );
  return res.json({
    success: true,
    data: profiles
      .filter(({ id }) => !activeIds.has(id))
      .map(({ id, display_name, avatar_path }) => ({
        userId: id,
        name: display_name || 'Campus member',
        avatarPath: avatar_path || '',
      })),
  });
};

exports.sendFriendRequest = async (req, res) => {
  const recipientId = req.body?.recipientId;
  if (typeof recipientId !== 'string' || !UUID_PATTERN.test(recipientId) || recipientId === req.user.id) {
    return sendError(res, 400, 'Choose a valid campus member');
  }
  const { data, error } = await req.supabaseUserClient
    .from('friendships')
    .insert({ requester_id: req.user.id, recipient_id: recipientId })
    .select('id, status, created_at')
    .single();
  if (error?.code === '23505') {
    return sendError(res, 409, 'A request or friendship already exists');
  }
  if (error?.code === '23503') return sendError(res, 404, 'Campus member not found');
  if (error) {
    console.error('Unable to send friend request', error);
    return sendError(res, 503, 'Friend request could not be sent');
  }
  return res.status(201).json({ success: true, data });
};

exports.respondToFriendRequest = async (req, res) => {
  const status = req.body?.status;
  if (!['accepted', 'declined'].includes(status)) {
    return sendError(res, 400, 'Choose accept or decline');
  }
  const { data, error } = await req.supabaseUserClient
    .from('friendships')
    .update({ status })
    .eq('id', req.params.id)
    .eq('recipient_id', req.user.id)
    .eq('status', 'pending')
    .select('id, status')
    .maybeSingle();
  if (error) {
    console.error('Unable to respond to friend request', error);
    return sendError(res, 503, 'Friend request could not be updated');
  }
  if (!data) return sendError(res, 404, 'Pending friend request not found');
  return res.json({ success: true, data });
};

exports.removeFriend = async (req, res) => {
  const { data, error } = await req.supabaseUserClient
    .from('friendships')
    .delete()
    .eq('id', req.params.id)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error('Unable to remove friend relationship', error);
    return sendError(res, 503, 'Friend relationship could not be removed');
  }
  if (!data) return sendError(res, 404, 'Friend relationship not found');
  return res.json({ success: true, data });
};

exports.getNotices = async (req, res) => {
  const parsedCursor = parseFeedCursor(req.query?.cursor);
  if (parsedCursor.error) return sendError(res, 400, 'Page cursor is invalid');

  let query = getAdminClient(req)
    .from('campus_notices')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(FEED_PAGE_SIZE + 1);
  if (parsedCursor.cursor) {
    const { createdAt, id } = parsedCursor.cursor;
    query = query.or(`created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${id})`);
  }
  const { data, error } = await query;
  if (error) {
    console.error('Unable to load campus notices', error);
    return sendError(res, 503, 'Notices are unavailable');
  }
  const rows = data || [];
  const hasMore = rows.length > FEED_PAGE_SIZE;
  const page = rows.slice(0, FEED_PAGE_SIZE);
  return res.json({
    success: true,
    data: {
      items: page.map((row) => {
        const notice = fromDatabaseNotice(row);
        return {
          ...toPublicRecord(notice),
          isOwner: Boolean(req.user && notice.createdBy === req.user.id),
        };
      }),
      nextCursor: hasMore
        ? JSON.stringify({ createdAt: page.at(-1).created_at, id: page.at(-1).id })
        : null,
    },
  });
};

exports.createNotice = async (req, res) => {
  const parsed = parseNoticeFields(req.body || {});
  if (parsed.error) return sendError(res, 400, parsed.error);

  const { data, error } = await getAdminClient(req)
    .from('campus_notices')
    .insert({
      ...parsed.fields,
      created_by: req.user.id,
    })
    .select('*')
    .single();
  if (error) {
    console.error('Unable to create campus notice', error);
    return sendError(res, 503, 'Notice could not be published');
  }
  return res.status(201).json({
    success: true,
    data: {
      ...toPublicRecord(fromDatabaseNotice(data)),
      isOwner: true,
    },
  });
};

exports.updateNotice = async (req, res) => {
  const noticeId = req.params.id;
  if (!UUID_PATTERN.test(noticeId)) return sendError(res, 400, 'Notice ID is invalid');

  const admin = getAdminClient(req);
  const { data: row, error: loadError } = await admin
    .from('campus_notices')
    .select('*')
    .eq('id', noticeId)
    .maybeSingle();
  if (loadError) {
    console.error('Unable to load campus notice for editing', loadError);
    return sendError(res, 503, 'Notice could not be updated');
  }
  if (!row) return sendError(res, 404, 'Notice not found');

  const isAdmin = Array.isArray(req.user.roles) && req.user.roles.includes('admin');
  if (row.created_by !== req.user.id && !isAdmin) {
    return sendError(res, 403, 'You can only edit notices you published');
  }

  const parsed = parseNoticeFields(req.body || {}, fromDatabaseNotice(row));
  if (parsed.error) return sendError(res, 400, parsed.error);

  const { data, error } = await admin
    .from('campus_notices')
    .update(parsed.fields)
    .eq('id', noticeId)
    .select('*')
    .maybeSingle();
  if (error) {
    console.error('Unable to update campus notice', error);
    return sendError(res, 503, 'Notice could not be updated');
  }
  if (!data) return sendError(res, 404, 'Notice not found');
  const updatedNotice = fromDatabaseNotice(data);
  return res.json({
    success: true,
    data: {
      ...toPublicRecord(updatedNotice),
      isOwner: updatedNotice.createdBy === req.user.id,
    },
  });
};

exports.deleteNotice = async (req, res) => {
  const noticeId = req.params.id;
  if (!UUID_PATTERN.test(noticeId)) return sendError(res, 400, 'Notice ID is invalid');

  const admin = getAdminClient(req);
  const { data: notice, error: loadError } = await admin
    .from('campus_notices')
    .select('id, created_by')
    .eq('id', noticeId)
    .maybeSingle();
  if (loadError) {
    console.error('Unable to load campus notice for deletion', loadError);
    return sendError(res, 503, 'Notice could not be deleted');
  }
  if (!notice) return sendError(res, 404, 'Notice not found');

  const isAdmin = Array.isArray(req.user.roles) && req.user.roles.includes('admin');
  if (notice.created_by !== req.user.id && !isAdmin) {
    return sendError(res, 403, 'You can only delete notices you published');
  }

  const { data, error } = await admin
    .from('campus_notices')
    .delete()
    .eq('id', noticeId)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error('Unable to delete campus notice', error);
    return sendError(res, 503, 'Notice could not be deleted');
  }
  if (!data) return sendError(res, 404, 'Notice not found');
  return res.json({ success: true, data: { id: data.id } });
};

exports.getEvents = async (req, res) => {
  const parsedCursor = parseFeedCursor(req.query?.cursor);
  if (parsedCursor.error) return sendError(res, 400, 'Page cursor is invalid');

  let query = getAdminClient(req)
    .from('campus_events')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(FEED_PAGE_SIZE + 1);
  if (parsedCursor.cursor) {
    const { createdAt, id } = parsedCursor.cursor;
    query = query.or(`created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${id})`);
  }
  const { data, error } = await query;
  if (error) {
    console.error('Unable to load campus events', error);
    return sendError(res, 503, 'Events are unavailable');
  }
  const rows = data || [];
  const hasMore = rows.length > FEED_PAGE_SIZE;
  const page = rows.slice(0, FEED_PAGE_SIZE);
  return res.json({
    success: true,
    data: {
      items: page.map(fromDatabaseEvent).map(toPublicRecord),
      nextCursor: hasMore
        ? JSON.stringify({ createdAt: page.at(-1).created_at, id: page.at(-1).id })
        : null,
    },
  });
};

exports.createEvent = async (req, res) => {
  const body = req.body || {};
  if (
    (body.title !== undefined && typeof body.title !== 'string')
    || (body.description !== undefined && typeof body.description !== 'string')
    || (body.category !== undefined && typeof body.category !== 'string')
  ) {
    return sendError(res, 400, 'Event title, description, and category must be text');
  }
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const file = req.file;
  if ((!title && !file) || title.length > 200) {
    return sendError(res, 400, 'Add an event title or upload an image; titles must be 200 characters or fewer');
  }
  if (description.length > 10000 || category.length > 100) {
    return sendError(res, 400, 'Event description must be 10000 characters or fewer and category 100 characters or fewer');
  }
  if (body.startsAt !== undefined && body.startsAt !== '' && typeof body.startsAt !== 'string') {
    return sendError(res, 400, 'Event start time must be text');
  }
  const startsAt = typeof body.startsAt === 'string' && body.startsAt ? new Date(body.startsAt) : null;
  if (startsAt && Number.isNaN(startsAt.getTime())) {
    return sendError(res, 400, 'Event start time must be a valid date');
  }

  const admin = getAdminClient(req);
  let imagePath = null;
  let imageUrl = null;
  if (file) {
    if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0 || file.buffer.length > 5 * 1024 * 1024) {
      return sendError(res, 400, 'Event images must be valid and 5 MB or smaller');
    }

    const { fileTypeFromBuffer } = await import('file-type');
    const detectedType = await fileTypeFromBuffer(file.buffer);
    const extension = ALLOWED_EVENT_IMAGE_TYPES.get(detectedType?.mime);
    if (!extension) return sendError(res, 400, 'Upload a valid JPG, PNG, or WebP event image');

    imagePath = `events/${randomUUID()}.${extension}`;
    const { error: uploadError } = await admin.storage
      .from('event-posters')
      .upload(imagePath, file.buffer, {
        cacheControl: '31536000',
        contentType: detectedType.mime,
        upsert: false,
      });
    if (uploadError) {
      console.error('Unable to store event image', uploadError);
      return sendError(res, 503, 'Event image could not be uploaded');
    }
    imageUrl = admin.storage.from('event-posters').getPublicUrl(imagePath).data.publicUrl;
  }

  const { data, error } = await admin
    .from('campus_events')
    .insert({
      title,
      description,
      category,
      starts_at: startsAt ? startsAt.toISOString() : null,
      image_path: imagePath,
      image_url: imageUrl,
      created_by: req.user.id,
    })
    .select('*')
    .single();
  if (error) {
    if (imagePath) {
      const { error: cleanupError } = await admin.storage.from('event-posters').remove([imagePath]);
      if (cleanupError) console.error('Unable to remove orphaned event image', cleanupError);
    }
    console.error('Unable to create campus event', error);
    return sendError(res, 503, 'Event could not be published');
  }
  return res.status(201).json({
    success: true,
    data: toPublicRecord(fromDatabaseEvent(data)),
  });
};

exports.getGroups = (req, res) => {
  res.json({ success: true, data: prebuiltGroups });
};

const parseGroupPostFields = (rawFields, schema) => {
  let fields = rawFields ?? {};
  if (typeof fields === 'string') {
    try {
      fields = JSON.parse(fields);
    } catch {
      return { error: 'Post fields must be valid JSON' };
    }
  }
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    return { error: 'Post fields must be an object' };
  }

  const allowedKeys = new Set(schema.map(({ key }) => key));
  if (Object.keys(fields).some((key) => !allowedKeys.has(key))) {
    return { error: 'Post contains unsupported fields' };
  }

  const values = {};
  for (const field of schema) {
    const rawValue = fields[field.key];
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      if (field.required) return { error: `${field.label} is required` };
      continue;
    }
    if (typeof rawValue !== 'string') return { error: `${field.label} must be text` };

    const value = rawValue.trim();
    if (!value) {
      if (field.required) return { error: `${field.label} is required` };
      continue;
    }
    if (value.length > field.maxLength) {
      return { error: `${field.label} must be ${field.maxLength} characters or fewer` };
    }
    if (field.type === 'url') {
      try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported URL scheme');
      } catch {
        return { error: `${field.label} must be a valid HTTP or HTTPS link` };
      }
    }
    if (field.type === 'date') {
      const date = new Date(`${value}T00:00:00.000Z`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
        || Number.isNaN(date.getTime())
        || date.toISOString().slice(0, 10) !== value
      ) {
        return { error: `${field.label} must be a valid date` };
      }
    }
    values[field.key] = value;
  }
  return { values };
};

const removeGroupPostAttachments = async (admin, attachments) => {
  const paths = attachments.map(({ path }) => path).filter(Boolean);
  if (!paths.length) return;
  const { error } = await admin.storage.from(GROUP_MEDIA_BUCKET).remove(paths);
  if (error) console.error('Unable to remove orphaned community post images', error);
};

exports.getGroupPosts = async (req, res) => {
  const group = prebuiltGroups.find((item) => item.slug === req.params.slug);
  if (!group) return sendError(res, 404, 'Group not found');

  const admin = getAdminClient(req);
  const { data, error } = await admin
    .from('campus_group_posts')
    .select('*')
    .eq('group_slug', group.slug)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    console.error('Unable to load community posts', error);
    return sendError(res, 503, 'Community posts are unavailable');
  }
  const rows = data || [];
  const publicAuthorIds = [...new Set(rows
    .filter((post) => post.show_author && !post.is_anonymous && post.created_by)
    .map((post) => post.created_by))];
  let authorsById = new Map();
  if (publicAuthorIds.length) {
    const { data: profiles, error: profilesError } = await admin
      .from('profiles')
      .select('id, display_name')
      .in('id', publicAuthorIds);
    if (profilesError) {
      console.error('Unable to load public community post authors', profilesError);
      return sendError(res, 503, 'Community posts are unavailable');
    }
    authorsById = new Map((profiles || []).map((profile) => [
      profile.id,
      { displayName: profile.display_name || '' },
    ]));
  }
  return res.json({
    success: true,
    data: rows.map((row) => fromDatabaseGroupPost(row, authorsById.get(row.created_by))),
  });
};

exports.createGroupPost = async (req, res) => {
  const group = prebuiltGroups.find((item) => item.slug === req.params.slug);
  if (!group) return sendError(res, 404, 'Group not found');

  const body = req.body || {};
  const selectedType = body.type === undefined
    ? group.composer.postTypes[0]
    : group.composer.postTypes.find(({ value }) => value === body.type);
  if (!selectedType) return sendError(res, 400, 'Choose a valid post type for this community');

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (body.title !== undefined && typeof body.title !== 'string') {
    return sendError(res, 400, 'Post title must be text');
  }
  if (title.length > 200 || (selectedType.titleRequired && !title)) {
    return sendError(res, 400, selectedType.titleRequired
      ? 'A post title is required and must be 200 characters or fewer'
      : 'Post title must be 200 characters or fewer');
  }
  const contentValue = body.content ?? body.body;
  const content = typeof contentValue === 'string' ? contentValue.trim() : '';
  if (!content || content.length > 5000) {
    return sendError(res, 400, 'Post content is required and must be 5000 characters or fewer');
  }

  const parsedFields = parseGroupPostFields(body.fields, selectedType.fields);
  if (parsedFields.error) return sendError(res, 400, parsedFields.error);
  if (
    !group.isAnonymous
    && body.isAnonymous !== undefined
    && typeof body.isAnonymous !== 'boolean'
    && body.isAnonymous !== 'true'
    && body.isAnonymous !== 'false'
  ) {
    return sendError(res, 400, 'Choose whether to post publicly or anonymously');
  }
  const isAnonymous = group.isAnonymous || body.isAnonymous === true || body.isAnonymous === 'true';
  const files = Array.isArray(req.files) ? req.files : [];
  if (files.length && !selectedType.allowImages) {
    return sendError(res, 400, 'Image attachments are not available for this post type');
  }

  const { fileTypeFromBuffer } = await import('file-type');
  const validatedImages = [];
  for (const file of files) {
    const detectedType = await fileTypeFromBuffer(file.buffer);
    const extension = ALLOWED_GROUP_IMAGE_TYPES.get(detectedType?.mime);
    if (!extension || detectedType.mime !== file.mimetype) {
      return sendError(res, 400, 'Each attachment must be a valid JPG, PNG, or WebP image');
    }
    validatedImages.push({ file, extension, mimeType: detectedType.mime });
  }

  const admin = getAdminClient(req);
  const attachments = [];
  for (const [position, { file, extension, mimeType }] of validatedImages.entries()) {
    const path = `groups/${group.slug}/${randomUUID()}.${extension}`;
    const { error } = await admin.storage.from(GROUP_MEDIA_BUCKET).upload(path, file.buffer, {
      contentType: mimeType,
      upsert: false,
    });
    if (error) {
      await removeGroupPostAttachments(admin, attachments);
      console.error('Unable to upload community post image', error);
      return sendError(res, 503, 'Community post images could not be uploaded');
    }
    const { data } = admin.storage.from(GROUP_MEDIA_BUCKET).getPublicUrl(path);
    attachments.push({
      path,
      url: data.publicUrl,
      type: mimeType,
      position,
    });
  }

  const { data, error } = await admin
    .from('campus_group_posts')
    .insert({
      group_slug: group.slug,
      post_type: selectedType.value,
      title,
      content,
      fields: parsedFields.values,
      attachments,
      is_anonymous: isAnonymous,
      show_author: !isAnonymous,
      created_by: req.user.id,
    })
    .select('*')
    .single();
  if (error) {
    await removeGroupPostAttachments(admin, attachments);
    console.error('Unable to create community post', error);
    return sendError(res, 503, 'Community post could not be created');
  }
  return res.status(201).json({
    success: true,
    data: fromDatabaseGroupPost(data, { displayName: req.user.displayName || '' }),
  });
};

const getGroupPostRow = (admin, groupSlug, postId) => admin
  .from('campus_group_posts')
  .select('id')
  .eq('id', postId)
  .eq('group_slug', groupSlug)
  .maybeSingle();

exports.getGroupPostComments = async (req, res) => {
  const group = prebuiltGroups.find((item) => item.slug === req.params.slug);
  if (!group) return sendError(res, 404, 'Group not found');
  if (!UUID_PATTERN.test(req.params.postId)) return sendError(res, 400, 'Choose a valid community post');

  const admin = getAdminClient(req);
  const { data: post, error: postError } = await getGroupPostRow(admin, group.slug, req.params.postId);
  if (postError) {
    console.error('Unable to verify community post before loading discussion', postError);
    return sendError(res, 503, 'Post discussion is unavailable');
  }
  if (!post) return sendError(res, 404, 'Community post not found');

  const { data, error } = await admin
    .from('campus_group_post_comments')
    .select('id, content, created_at')
    .eq('post_id', post.id)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    console.error('Unable to load community post discussion', error);
    return sendError(res, 503, 'Post discussion is unavailable');
  }
  return res.json({
    success: true,
    data: (data || []).reverse().map((comment) => ({
      id: comment.id,
      content: comment.content,
      createdAt: comment.created_at,
    })),
  });
};

exports.createGroupPostComment = async (req, res) => {
  const group = prebuiltGroups.find((item) => item.slug === req.params.slug);
  if (!group) return sendError(res, 404, 'Group not found');
  if (!UUID_PATTERN.test(req.params.postId)) return sendError(res, 400, 'Choose a valid community post');

  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!content || content.length > 2000) {
    return sendError(res, 400, 'Message is required and must be 2000 characters or fewer');
  }

  const admin = getAdminClient(req);
  const { data: post, error: postError } = await getGroupPostRow(admin, group.slug, req.params.postId);
  if (postError) {
    console.error('Unable to verify community post before replying', postError);
    return sendError(res, 503, 'Reply could not be sent');
  }
  if (!post) return sendError(res, 404, 'Community post not found');

  const { data, error } = await admin
    .from('campus_group_post_comments')
    .insert({
      post_id: post.id,
      content,
      created_by: req.user.id,
    })
    .select('id, content, created_at')
    .single();
  if (error) {
    console.error('Unable to create community post reply', error);
    return sendError(res, 503, 'Reply could not be sent');
  }
  return res.status(201).json({
    success: true,
    data: {
      id: data.id,
      content: data.content,
      createdAt: data.created_at,
    },
  });
};

const removeGroupChatImage = async (admin, imagePath) => {
  const { error } = await admin.storage.from(GROUP_CHAT_MEDIA_BUCKET).remove([imagePath]);
  if (error) console.error('Unable to remove an unreferenced community chat image', error);
};

const signGroupChatImage = async (admin, imagePath) => {
  const { data, error } = await admin.storage
    .from(GROUP_CHAT_MEDIA_BUCKET)
    .createSignedUrl(imagePath, 3600);
  if (error) {
    console.error('Unable to sign a community chat image', error);
    return { imageUrl: '', error };
  }
  if (!data?.signedUrl) {
    const signingError = new Error('Storage did not return a signed community chat image URL');
    console.error(signingError.message);
    return { imageUrl: '', error: signingError };
  }
  return { imageUrl: data.signedUrl, error: null };
};

exports.getGroupPostChatMessages = async (req, res) => {
  const group = prebuiltGroups.find((item) => item.slug === req.params.slug);
  if (!group) return sendError(res, 404, 'Group not found');
  if (!UUID_PATTERN.test(req.params.postId)) return sendError(res, 400, 'Choose a valid community post');

  const admin = getAdminClient(req);
  const { data: post, error: postError } = await getGroupPostRow(admin, group.slug, req.params.postId);
  if (postError) {
    console.error('Unable to verify community post before loading chat', postError);
    return sendError(res, 503, 'Post chat is unavailable');
  }
  if (!post) return sendError(res, 404, 'Community post not found');

  const { data, error } = await admin
    .from('campus_group_post_comments')
    .select('id, content, created_by, created_at, image_path, is_anonymous, anonymous_number')
    .eq('post_id', post.id)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    console.error('Unable to load community post chat history', error);
    return sendError(res, 503, 'Post chat is unavailable');
  }

  const messages = (data || []).reverse();
  const publicAuthorIds = [...new Set(messages
    .filter((message) => !message.is_anonymous && message.created_by)
    .map((message) => message.created_by))];
  let authorLabels = new Map();
  if (publicAuthorIds.length) {
    const { data: profiles, error: profilesError } = await admin
      .from('profiles')
      .select('id, display_name')
      .in('id', publicAuthorIds);
    if (profilesError) {
      console.error('Unable to load public community chat author names', profilesError);
      return sendError(res, 503, 'Post chat is unavailable');
    }
    authorLabels = new Map((profiles || []).map((profile) => [
      profile.id,
      profile.display_name?.trim() || 'Community member',
    ]));
  }

  const imagePaths = [...new Set(messages.map(({ image_path }) => image_path).filter(Boolean))];
  let imageUrls = new Map();
  if (imagePaths.length) {
    const { data: signedImages, error: signingError } = await admin
      .storage
      .from(GROUP_CHAT_MEDIA_BUCKET)
      .createSignedUrls(imagePaths, 3600);
    if (signingError) {
      console.error('Unable to sign community chat history images', signingError);
      return sendError(res, 503, 'Post chat images are unavailable');
    }
    const invalidLink = (signedImages || []).find(({ error: linkError, signedUrl }) => linkError || !signedUrl);
    if (invalidLink) {
      console.error('Unable to sign a stored community chat image', invalidLink.error || invalidLink.path);
      return sendError(res, 503, 'Post chat images are unavailable');
    }
    imageUrls = new Map((signedImages || []).map(({ path, signedUrl }) => [path, signedUrl]));
  }

  return res.json({
    success: true,
    data: messages.map((message) => ({
      id: message.id,
      content: message.content || '',
      imageUrl: message.image_path ? imageUrls.get(message.image_path) || '' : '',
      createdAt: message.created_at,
      authorLabel: message.is_anonymous
        ? `Participant ${message.anonymous_number}`
        : authorLabels.get(message.created_by) || 'Community member',
      isMine: message.created_by === req.user.id,
    })),
  });
};

exports.getGroupPostChatMessageImage = async (req, res) => {
  const group = prebuiltGroups.find((item) => item.slug === req.params.slug);
  if (!group) return sendError(res, 404, 'Group not found');
  if (!UUID_PATTERN.test(req.params.postId) || !UUID_PATTERN.test(req.params.messageId)) {
    return sendError(res, 400, 'Choose a valid community post and message');
  }

  const admin = getAdminClient(req);
  const { data: post, error: postError } = await getGroupPostRow(admin, group.slug, req.params.postId);
  if (postError) {
    console.error('Unable to verify community post before loading a chat image', postError);
    return sendError(res, 503, 'Post chat image is unavailable');
  }
  if (!post) return sendError(res, 404, 'Community post not found');

  const { data: message, error } = await admin
    .from('campus_group_post_comments')
    .select('image_path')
    .eq('id', req.params.messageId)
    .eq('post_id', post.id)
    .maybeSingle();
  if (error) {
    console.error('Unable to load community chat image record', error);
    return sendError(res, 503, 'Post chat image is unavailable');
  }
  if (!message?.image_path) return sendError(res, 404, 'Community chat image not found');

  const { imageUrl, error: signingError } = await signGroupChatImage(admin, message.image_path);
  if (signingError) return sendError(res, 503, 'Post chat image is unavailable');
  return res.json({ success: true, data: { imageUrl } });
};

exports.createGroupPostChatMessage = async (req, res) => {
  const group = prebuiltGroups.find((item) => item.slug === req.params.slug);
  if (!group) return sendError(res, 404, 'Group not found');
  if (!UUID_PATTERN.test(req.params.postId)) return sendError(res, 400, 'Choose a valid community post');

  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const file = req.file;
  if (content.length > 2000 || (!content && !file)) {
    return sendError(res, 400, 'Add a message of up to 2000 characters or attach an image');
  }
  const anonymity = req.body?.isAnonymous;
  if (
    anonymity !== undefined
    && typeof anonymity !== 'boolean'
    && anonymity !== 'true'
    && anonymity !== 'false'
  ) {
    return sendError(res, 400, 'Choose whether to send this message anonymously');
  }
  const isAnonymous = anonymity === undefined || anonymity === true || anonymity === 'true';

  let imageDetails = null;
  if (file) {
    if (file.size > 5 * 1024 * 1024) return sendError(res, 400, 'Chat images must be no larger than 5 MB');
    const { fileTypeFromBuffer } = await import('file-type');
    const detectedType = await fileTypeFromBuffer(file.buffer);
    const extension = ALLOWED_GROUP_CHAT_IMAGE_TYPES.get(detectedType?.mime);
    if (!extension || detectedType.mime !== file.mimetype) {
      return sendError(res, 400, 'Chat images must be valid JPG, PNG, or WebP files');
    }
    imageDetails = { extension, mimeType: detectedType.mime };
  }

  const admin = getAdminClient(req);
  const { data: post, error: postError } = await getGroupPostRow(admin, group.slug, req.params.postId);
  if (postError) {
    console.error('Unable to verify community post before sending chat message', postError);
    return sendError(res, 503, 'Chat message could not be sent');
  }
  if (!post) return sendError(res, 404, 'Community post not found');

  let imagePath = null;
  let imageUrl = '';
  if (file && imageDetails) {
    imagePath = `${post.id}/${randomUUID()}.${imageDetails.extension}`;
    const { error: uploadError } = await admin.storage
      .from(GROUP_CHAT_MEDIA_BUCKET)
      .upload(imagePath, file.buffer, {
        contentType: imageDetails.mimeType,
        upsert: false,
      });
    if (uploadError) {
      console.error('Unable to upload community chat image', uploadError);
      return sendError(res, 503, 'Chat image could not be uploaded');
    }

    const signedImage = await signGroupChatImage(admin, imagePath);
    if (signedImage.error) {
      await removeGroupChatImage(admin, imagePath);
      return sendError(res, 503, 'Chat image could not be uploaded');
    }
    imageUrl = signedImage.imageUrl;
  }

  const { data: message, error } = await admin
    .from('campus_group_post_comments')
    .insert({
      post_id: post.id,
      content: content || null,
      image_path: imagePath,
      image_mime_type: imageDetails?.mimeType || null,
      created_by: req.user.id,
      is_anonymous: isAnonymous,
    })
    .select('id, content, created_at, is_anonymous, anonymous_number')
    .single();
  if (error) {
    if (imagePath) await removeGroupChatImage(admin, imagePath);
    console.error('Unable to create community post chat message', error);
    return sendError(res, 503, 'Chat message could not be sent');
  }

  return res.status(201).json({
    success: true,
    data: {
      id: message.id,
      content: message.content || '',
      imageUrl,
      createdAt: message.created_at,
      authorLabel: message.is_anonymous
        ? `Participant ${message.anonymous_number}`
        : req.user.displayName?.trim() || 'Community member',
      isMine: true,
    },
  });
};

exports.getExploreItems = async (req, res) => {
  const { data, error } = await getAdminClient(req)
    .from('campus_explore_items')
    .select('id, title, description')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1000);
  if (error) {
    console.error('Unable to load campus Explore resources', error);
    return sendError(res, 503, 'Campus resources are unavailable');
  }
  return res.json({ success: true, data: data || [] });
};

exports.createExploreItem = async (req, res) => {
  const body = req.body || {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!title || title.length > 200 || !description || description.length > 2000) {
    return sendError(res, 400, 'Title (up to 200 characters) and description (up to 2000 characters) are required');
  }

  const { data, error } = await getAdminClient(req)
    .from('campus_explore_items')
    .insert({ title, description, created_by: req.user.id })
    .select('id, title, description')
    .single();
  if (error) {
    console.error('Unable to create campus Explore resource', error);
    return sendError(res, 503, 'Campus resource could not be created');
  }
  return res.status(201).json({ success: true, data });
};

exports.getProfile = async (req, res) => {
  const { data: profile, error } = await req.supabaseUserClient
    .from('profiles')
    .select('display_name, username, program, college, bio, avatar_path, student_verification_status, created_at')
    .eq('id', req.user.id)
    .maybeSingle();

  if (error) {
    console.error('Unable to load user profile', error);
    return sendError(res, 503, 'Profile is unavailable');
  }
  if (!profile) return sendError(res, 404, 'Profile not found');
  let profilePosts = [];
  let followersCount = null;
  let followingCount = null;
  let connectionCountsAvailable = null;
  if (req.query.includePosts !== 'false') {
    const { posts, error: postsError } = await getOwnPosts(req);
    if (postsError) {
      console.error('Unable to load profile posts', postsError);
      return sendError(res, 503, 'Profile posts are unavailable');
    }
    profilePosts = posts;
    const [followersResult, followingResult] = await Promise.all([
      getAdminClient(req).from('campus_follows')
        .select('id', { count: 'exact', head: true })
        .eq('followed_id', req.user.id),
      getAdminClient(req).from('campus_follows')
        .select('id', { count: 'exact', head: true })
        .eq('follower_id', req.user.id),
    ]);
    if (followersResult.error || followingResult.error) {
      console.error(
        'Unable to load profile connection counts',
        followersResult.error || followingResult.error
      );
      connectionCountsAvailable = false;
    } else {
      followersCount = followersResult.count || 0;
      followingCount = followingResult.count || 0;
      connectionCountsAvailable = true;
    }
  }
  return res.json({
    success: true,
    data: {
      name: profile.display_name,
      username: profile.username,
      program: profile.program,
      college: profile.college,
      bio: profile.bio,
      avatarPath: profile.avatar_path,
      verificationStatus: profile.student_verification_status,
      joinedAt: profile.created_at,
      roles: (Array.isArray(req.user.roles) ? req.user.roles : []).filter((role) => (
        ['admin', 'staff', 'student'].includes(role)
      )),
      followersCount,
      followingCount,
      connectionCountsAvailable,
      posts: profilePosts,
    },
  });
};

exports.getPublicProfile = async (req, res) => {
  const profileId = req.params.id;
  if (!UUID_PATTERN.test(profileId)) return sendError(res, 400, 'Choose a valid campus member');

  const admin = getAdminClient(req);
  const [{ data: profile, error: profileError }, { data: postRows, error: postsError }] = await Promise.all([
    admin.from('profiles')
      .select('id, display_name, username, program, college, bio, avatar_path, student_verification_status, created_at')
      .eq('id', profileId)
      .maybeSingle(),
    admin.from('campus_posts')
      .select('*')
      .eq('author_id', profileId)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  if (profileError || postsError) {
    console.error('Unable to load public profile', profileError || postsError);
    return sendError(res, 503, 'Profile is unavailable');
  }
  if (!profile) return sendError(res, 404, 'Profile not found');

  const posts = (postRows || []).map(fromDatabasePost);
  const hasFriendsOnlyPosts = posts.some((post) => post.audience === 'friends');
  const friendResult = hasFriendsOnlyPosts
    ? await getAcceptedFriendIds(req.supabaseUserClient, req.user.id)
    : { friendIds: new Set(), error: null };
  if (friendResult.error) {
    console.error('Unable to check public profile post visibility', friendResult.error);
    return sendError(res, 503, 'Profile posts are unavailable');
  }

  const visiblePosts = posts.filter((post) => canViewPost(post, req.user.id, friendResult.friendIds));
  const { posts: postsWithMedia, error: mediaError } = await attachMediaUrls(req, visiblePosts);
  if (mediaError) return sendError(res, 503, 'Profile post media is unavailable');

  return res.json({
    success: true,
    data: {
      id: profile.id,
      name: profile.display_name || 'Campus member',
      username: profile.username || '',
      program: profile.program || '',
      college: profile.college || '',
      bio: profile.bio || '',
      avatarPath: profile.avatar_path || '',
      verificationStatus: profile.student_verification_status || '',
      joinedAt: profile.created_at || '',
      posts: postsWithMedia.map((post) => ({
        ...toPublicPost(post, req.user.id, post.mediaUrl),
        liked: false,
        saved: false,
      })),
    },
  });
};

exports.getProfileConnections = async (req, res) => {
  const type = req.query.type;
  if (!['followers', 'following'].includes(type)) {
    return sendError(res, 400, 'Connection type must be followers or following');
  }
  const isFollowers = type === 'followers';
  const identityColumn = isFollowers ? 'follower_id' : 'followed_id';
  const { data: relationships, error } = await getAdminClient(req)
    .from('campus_follows')
    .select(`${identityColumn}, created_at, is_favorite`)
    .eq(isFollowers ? 'followed_id' : 'follower_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) {
    console.error('Unable to load profile connections', error);
    return sendError(res, 503, 'Profile connections are unavailable');
  }
  const userIds = (relationships || []).map((relationship) => relationship[identityColumn]);
  if (!userIds.length) return res.json({ success: true, data: [] });
  const { data: profiles, error: profileError } = await getAdminClient(req)
    .from('profiles')
    .select('id, display_name, username, avatar_path, college, student_verification_status')
    .in('id', userIds);
  if (profileError) {
    console.error('Unable to load profile connection accounts', profileError);
    return sendError(res, 503, 'Profile connections are unavailable');
  }
  const profilesById = new Map((profiles || []).map((account) => [account.id, account]));
  return res.json({
    success: true,
    data: (relationships || []).flatMap((relationship) => {
      const userId = relationship[identityColumn];
      const account = profilesById.get(userId);
      if (!account) return [];
      return [{
        userId,
        name: account.display_name || 'Campus member',
        username: account.username || '',
        avatarPath: account.avatar_path || '',
        college: account.college || '',
        verified: account.student_verification_status === 'verified',
        since: relationship.created_at,
        favorite: Boolean(relationship.is_favorite),
      }];
    }),
  });
};

exports.updateProfile = async (req, res) => {
  const body = req.body || {};
  let uploadedAvatarPath = null;
  let detectedAvatarType = null;
  if (req.file) {
    if (
      !Buffer.isBuffer(req.file.buffer)
      || req.file.buffer.length === 0
      || req.file.buffer.length > 5 * 1024 * 1024
    ) {
      return sendError(res, 400, 'Profile pictures must be valid and 5 MB or smaller');
    }

    const { fileTypeFromBuffer } = await import('file-type');
    detectedAvatarType = await fileTypeFromBuffer(req.file.buffer);
    if (
      !detectedAvatarType
      || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedAvatarType.mime)
      || detectedAvatarType.mime !== req.file.mimetype
    ) {
      return sendError(res, 400, 'Upload a valid JPG, PNG, or WebP profile picture');
    }

    uploadedAvatarPath = `${req.user.id}/avatar`;
  }

  const fields = ['name', 'username', 'program', 'college', 'bio'];
  const updates = Object.fromEntries(
    fields
      .filter((field) => typeof body[field] === 'string')
      .map((field) => [field, field === 'username' ? body[field].trim().toLowerCase() : body[field].trim()])
      .filter(([field, value]) => field === 'bio' || value)
  );
  const hasAvatarPath = Object.hasOwn(body, 'avatarPath');
  if (!uploadedAvatarPath && hasAvatarPath && body.avatarPath !== `${req.user.id}/avatar`) {
    return sendError(res, 400, 'A valid account-owned profile picture is required');
  }
  if (!Object.keys(updates).length && !hasAvatarPath && !uploadedAvatarPath) {
    return sendError(res, 400, 'At least one non-empty profile field is required');
  }

  for (const [field, value] of Object.entries(updates)) {
    if (field === 'username' && !/^[a-z0-9][a-z0-9_.]{2,29}$/.test(value)) {
      return sendError(res, 400, 'Username must be 3 to 30 characters and use lowercase letters, numbers, underscores, or periods');
    }
    const maxLength = field === 'name' ? 100 : field === 'username' ? 30 : 150;
    if (value.length > maxLength) {
      return sendError(res, 400, `${field} must be ${maxLength} characters or fewer`);
    }
  }
  const databaseUpdates = {
    ...(updates.name ? { display_name: updates.name } : {}),
    ...(updates.username ? { username: updates.username } : {}),
    ...(updates.program ? { program: updates.program } : {}),
    ...(updates.college ? { college: updates.college } : {}),
    ...(Object.hasOwn(updates, 'bio') ? { bio: updates.bio } : {}),
    ...(uploadedAvatarPath
      ? { avatar_path: uploadedAvatarPath }
      : hasAvatarPath ? { avatar_path: body.avatarPath } : {}),
  };
  if (req.file && uploadedAvatarPath && detectedAvatarType) {
    const { error: uploadError } = await getAdminClient(req).storage
      .from('profile-pictures')
      .upload(uploadedAvatarPath, req.file.buffer, {
        cacheControl: '0',
        contentType: detectedAvatarType.mime,
        upsert: true,
      });
    if (uploadError) {
      console.error('Unable to store profile picture', uploadError);
      return sendError(res, 503, 'Profile picture could not be uploaded');
    }
  }
  const { data: profile, error } = await req.supabaseUserClient
    .from('profiles')
    .update(databaseUpdates)
    .eq('id', req.user.id)
    .select('display_name, username, program, college, bio, avatar_path, student_verification_status, created_at')
    .maybeSingle();

  if (error) {
    console.error('Unable to update user profile', error);
    if (error.code === '23505') return sendError(res, 409, 'That username is already in use');
    return sendError(res, 503, 'Profile could not be updated');
  }
  if (!profile) return sendError(res, 404, 'Profile not found');
  const { posts: profilePosts, error: postsError } = await getOwnPosts(req);
  if (postsError) {
    console.error('Unable to reload profile posts', postsError);
    return sendError(res, 503, 'Profile posts are unavailable');
  }
  return res.json({
    success: true,
    data: {
      name: profile.display_name,
      username: profile.username,
      program: profile.program,
      college: profile.college,
      bio: profile.bio,
      avatarPath: profile.avatar_path,
      verificationStatus: profile.student_verification_status,
      joinedAt: profile.created_at,
      posts: profilePosts,
    },
  });
};
