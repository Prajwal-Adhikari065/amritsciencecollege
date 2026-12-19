import { supabase } from '../lib/supabase'

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
).replace(/\/$/, '')
const API_CACHE_PREFIX = 'campus-api-cache:'
const API_CACHE_TTL_MS = 30_000
const API_CACHE_MAX_ENTRIES = 12
const apiCache = new Map()

const getCacheEntry = (key) => {
  const now = Date.now()
  const memoryEntry = apiCache.get(key)
  if (memoryEntry && now - memoryEntry.cachedAt <= API_CACHE_TTL_MS) {
    return memoryEntry.data
  }
  apiCache.delete(key)

  try {
    const storedEntry = sessionStorage.getItem(`${API_CACHE_PREFIX}${encodeURIComponent(key)}`)
    if (!storedEntry) return undefined

    const entry = JSON.parse(storedEntry)
    if (
      typeof entry.cachedAt !== 'number'
      || now - entry.cachedAt < 0
      || now - entry.cachedAt > API_CACHE_TTL_MS
    ) {
      sessionStorage.removeItem(`${API_CACHE_PREFIX}${encodeURIComponent(key)}`)
      return undefined
    }

    apiCache.set(key, entry)
    return entry.data
  } catch (error) {
    console.warn('Unable to read cached campus data.', error)
    return undefined
  }
}

const cacheResponse = (key, data) => {
  const entry = { cachedAt: Date.now(), data }
  apiCache.set(key, entry)
  if (apiCache.size > API_CACHE_MAX_ENTRIES) {
    apiCache.delete(apiCache.keys().next().value)
  }

  try {
    const storageKey = `${API_CACHE_PREFIX}${encodeURIComponent(key)}`
    const existingKeys = []
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const currentKey = sessionStorage.key(index)
      if (currentKey?.startsWith(API_CACHE_PREFIX) && currentKey !== storageKey) {
        existingKeys.push(currentKey)
      }
    }
    while (existingKeys.length >= API_CACHE_MAX_ENTRIES) {
      sessionStorage.removeItem(existingKeys.shift())
    }
    sessionStorage.setItem(storageKey, JSON.stringify(entry))
  } catch (error) {
    console.warn('Unable to persist cached campus data for this tab.', error)
  }
}

const clearApiCache = () => {
  apiCache.clear()
  try {
    const cacheKeys = []
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index)
      if (key?.startsWith(API_CACHE_PREFIX)) cacheKeys.push(key)
    }
    cacheKeys.forEach((key) => sessionStorage.removeItem(key))
  } catch (error) {
    console.warn('Unable to clear cached campus data for this tab.', error)
  }
}

async function request(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers = {
    ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  }

  const method = (options.method || 'GET').toUpperCase()
  const pathname = path.split('?')[0]
  const requiresAuth = method !== 'GET'
    || pathname === '/posts'
    || pathname === '/stories'
    || pathname === '/shares'
    || pathname.startsWith('/saved/')
    || pathname.startsWith('/users/')
    || /^\/posts\/[^/]+\/comments$/.test(pathname)
    || pathname === '/profile'
    || pathname.startsWith('/profile/')
    || pathname.startsWith('/friends')
    || pathname.startsWith('/admin/')
    || pathname.startsWith('/verification/')
    || /^\/groups\/[^/]+\/posts\/[^/]+\/chat(?:\/messages(?:\/[^/]+\/image)?)?$/.test(pathname)
  let sessionUserId = ''
  if (supabase && requiresAuth) {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    sessionUserId = data.session?.user.id || ''
    if (data.session?.access_token && !headers.Authorization) {
      headers.Authorization = `Bearer ${data.session.access_token}`
    }
  }

  const isGroupChatPath = /^\/groups\/[^/]+\/posts\/[^/]+\/chat(?:\/messages(?:\/[^/]+\/image)?)?$/.test(pathname)
  const isSensitivePreview = /\/verification\/submissions\/[^/]+\/preview$/.test(pathname)
  const cacheKey = method === 'GET' && !isGroupChatPath && !isSensitivePreview
    ? `${sessionUserId || 'public'}:${path}`
    : ''
  if (cacheKey) {
    const cachedData = getCacheEntry(cacheKey)
    if (cachedData !== undefined) return cachedData
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })

  const payload = await response.json()

  if (!response.ok || payload.success !== true) {
    throw new Error(payload.message || `Request failed (${response.status})`)
  }

  if (method === 'GET' && cacheKey) cacheResponse(cacheKey, payload.data)
  else clearApiCache()

  return payload.data
}

const postJson = (body) => ({
  method: 'POST',
  body: JSON.stringify(body),
})

export const getPosts = (options) => request('/posts', options)
export const getStories = (options) => request('/stories', options)
export const createStory = (story, options) => {
  if (typeof File !== 'undefined' && story.media instanceof File) {
    const body = new FormData()
    body.append('content', story.content)
    body.append('audience', story.audience || 'everyone')
    body.append('media', story.media)
    return request('/stories', { method: 'POST', body, ...options })
  }
  return request('/stories', { ...postJson(story), ...options })
}
export const deleteStory = (id, options) => request(`/stories/${encodeURIComponent(id)}`, {
  method: 'DELETE',
  ...options,
})
export const createPost = (post, options) => {
  const mediaFiles = Array.isArray(post.media) ? post.media : post.media ? [post.media] : []
  if (typeof File !== 'undefined' && mediaFiles.some((file) => file instanceof File)) {
    const body = new FormData()
    body.append('content', post.content)
    body.append('description', post.description || '')
    body.append('audience', post.audience || 'everyone')
    if (post.location) body.append('location', post.location)
    if (post.audioLabel) body.append('audioLabel', post.audioLabel)
    mediaFiles.forEach((file) => body.append('media', file))
    return request('/posts', { method: 'POST', body, ...options })
  }
  return request('/posts', { ...postJson(post), ...options })
}
export const updatePost = (id, post, options) => request(`/posts/${encodeURIComponent(id)}`, {
  method: 'PATCH',
  body: JSON.stringify(post),
  ...options,
})
export const deletePost = (id, options) => request(`/posts/${encodeURIComponent(id)}`, {
  method: 'DELETE',
  ...options,
})
export const likePost = (id, options) => request(`/posts/${encodeURIComponent(id)}/like`, {
  method: 'PATCH',
  ...options,
})
export const getPostComments = (id, options) => request(
  `/posts/${encodeURIComponent(id)}/comments`,
  options
)
export const createPostComment = (id, content, parentCommentId, options) => request(
  `/posts/${encodeURIComponent(id)}/comments`,
  { ...postJson({ content, ...(parentCommentId ? { parentCommentId } : {}) }), ...options }
)
export const likePostComment = (postId, commentId, options) => request(
  `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
  { method: 'PATCH', ...options }
)
export const savePost = (id, saved, collectionId, options) => request(`/posts/${encodeURIComponent(id)}/saved`, {
  method: 'PUT',
  body: JSON.stringify({ saved, ...(collectionId ? { collectionId } : {}) }),
  ...options,
})
export const getSavedCollections = (options) => request('/saved/collections', options)
export const createSavedCollection = (name, options) => request(
  '/saved/collections',
  { ...postJson({ name }), ...options }
)
export const deleteSavedCollection = (id, options) => request(
  `/saved/collections/${encodeURIComponent(id)}`,
  { method: 'DELETE', ...options }
)
export const sharePostWithFriends = (id, recipientIds, message, options) => request(
  `/posts/${encodeURIComponent(id)}/shares`,
  { ...postJson({ recipientIds, message }), ...options }
)
export const getPostShares = (options) => request('/shares', options)
export const setFollowing = (userId, following, options) => request(
  `/users/${encodeURIComponent(userId)}/follow`,
  { method: 'PUT', body: JSON.stringify({ following }), ...options }
)
export const setFavorite = (userId, favorite, options) => request(
  `/users/${encodeURIComponent(userId)}/favorite`,
  { method: 'PUT', body: JSON.stringify({ favorite }), ...options }
)
export const hidePost = (id, options) => request(
  `/posts/${encodeURIComponent(id)}/not-recommended`,
  { ...postJson({}), ...options }
)
export const restoreHiddenPost = (id, options) => request(
  `/posts/${encodeURIComponent(id)}/not-recommended`,
  { method: 'DELETE', ...options }
)
export const reportPost = (id, report, options) => request(`/posts/${encodeURIComponent(id)}/report`, {
  ...postJson(report),
  ...options,
})

export const getFriends = (options) => request('/friends', options)
export const getProfileConnections = (type, options) => request(
  `/profile/connections?type=${encodeURIComponent(type)}`,
  options
)
export const searchFriends = (query, options) => request(`/friends/search?q=${encodeURIComponent(query)}`, options)
export const sendFriendRequest = (recipientId, options) => request('/friends/requests', {
  ...postJson({ recipientId }),
  ...options,
})
export const respondToFriendRequest = (id, status, options) => request(
  `/friends/requests/${encodeURIComponent(id)}`,
  { method: 'PATCH', body: JSON.stringify({ status }), ...options }
)
export const removeFriend = (id, options) => request(`/friends/${encodeURIComponent(id)}`, {
  method: 'DELETE',
  ...options,
})

export const getPostReports = (options) => request('/admin/post-reports', options)
export const resolvePostReport = (id, status, options) => request(
  `/admin/post-reports/${encodeURIComponent(id)}`,
  { method: 'PATCH', body: JSON.stringify({ status }), ...options }
)

export const getNotices = ({ cursor, ...options } = {}) => request(
  `/notices${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  options
)
export const createNotice = (notice, options) => request('/notices', { ...postJson(notice), ...options })
export const updateNotice = (id, notice, options) => request(`/notices/${encodeURIComponent(id)}`, {
  method: 'PATCH',
  body: JSON.stringify(notice),
  ...options,
})
export const deleteNotice = (id, options) => request(`/notices/${encodeURIComponent(id)}`, {
  method: 'DELETE',
  ...options,
})

export const getEvents = ({ cursor, ...options } = {}) => request(
  `/events${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  options
)
export const createEvent = (event, options) => {
  if (typeof File !== 'undefined' && event.image instanceof File) {
    const body = new FormData()
    body.append('title', event.title || '')
    body.append('description', event.description || '')
    body.append('category', event.category || '')
    body.append('startsAt', event.startsAt || '')
    body.append('image', event.image)
    return request('/events', { method: 'POST', body, ...options })
  }
  const eventDetails = { ...event }
  delete eventDetails.image
  return request('/events', { ...postJson(eventDetails), ...options })
}

export const getGroups = (options) => request('/groups', options)
export const getGroupPosts = (slug, options) => request(`/groups/${encodeURIComponent(slug)}/posts`, options)
export const createGroupPost = (slug, post, options) => {
  const media = Array.isArray(post.media) ? post.media : []
  if (typeof File !== 'undefined' && media.some((file) => file instanceof File)) {
    const body = new FormData()
    body.append('type', post.type || '')
    body.append('title', post.title || '')
    body.append('content', post.content || '')
    body.append('fields', JSON.stringify(post.fields || {}))
    body.append('isAnonymous', String(Boolean(post.isAnonymous)))
    media.forEach((file) => body.append('media', file))
    return request(`/groups/${encodeURIComponent(slug)}/posts`, {
      method: 'POST',
      body,
      ...options,
    })
  }
  const postDetails = { ...post }
  delete postDetails.media
  return request(`/groups/${encodeURIComponent(slug)}/posts`, {
    ...postJson(postDetails),
    ...options,
  })
}
export const getGroupPostComments = (slug, postId, options) => request(
  `/groups/${encodeURIComponent(slug)}/posts/${encodeURIComponent(postId)}/comments`,
  options
)
export const createGroupPostComment = (slug, postId, content, options) => request(
  `/groups/${encodeURIComponent(slug)}/posts/${encodeURIComponent(postId)}/comments`,
  { ...postJson({ content }), ...options }
)
export const getGroupPostChatMessages = (slug, postId, options) => request(
  `/groups/${encodeURIComponent(slug)}/posts/${encodeURIComponent(postId)}/chat/messages`,
  options
)
export const createGroupPostChatMessage = (slug, postId, message, options) => {
  const path = `/groups/${encodeURIComponent(slug)}/posts/${encodeURIComponent(postId)}/chat/messages`
  if (typeof File !== 'undefined' && message.image instanceof File) {
    const body = new FormData()
    body.append('content', message.content || '')
    body.append('isAnonymous', String(message.isAnonymous !== false))
    body.append('image', message.image)
    return request(path, { method: 'POST', body, ...options })
  }
  return request(path, {
    ...postJson({
      content: message.content || '',
      isAnonymous: message.isAnonymous !== false,
    }),
    ...options,
  })
}
export const getGroupPostChatMessageImage = (slug, postId, messageId, options) => request(
  `/groups/${encodeURIComponent(slug)}/posts/${encodeURIComponent(postId)}/chat/messages/${encodeURIComponent(messageId)}/image`,
  options
)

export const getExploreItems = (options) => request('/explore', options)
export const createExploreItem = (item, options) => request('/explore', { ...postJson(item), ...options })

export const getProfile = ({ includePosts = true, ...options } = {}) => request(
  `/profile${includePosts ? '' : '?includePosts=false'}`,
  options
)
export const getPublicProfile = (id, options) => request(
  `/users/${encodeURIComponent(id)}/profile`,
  options
)
export const getSavedPosts = (options) => request('/saved/posts', options)
export const updateProfile = (profile, options) => {
  if (typeof File !== 'undefined' && profile.avatar instanceof File) {
    const body = new FormData()
    Object.entries(profile).forEach(([key, value]) => {
      if (key !== 'avatar') body.append(key, value)
    })
    body.append('avatar', profile.avatar)
    return request('/profile', { method: 'PUT', body, ...options })
  }
  return request('/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
    ...options,
  })
}

export const getVerificationSubmissions = (options) => request('/verification/submissions', options)
export const getVerificationSubmissionPreview = (id, options) => request(
  `/verification/submissions/${encodeURIComponent(id)}/preview`,
  options
)
export const submitStudentVerification = (file) => {
  const body = new FormData()
  body.append('studentId', file)
  return request('/verification/submissions', { method: 'POST', body })
}
export const reviewVerificationSubmission = (id, decision, options) => request(
  `/verification/submissions/${encodeURIComponent(id)}`,
  {
    method: 'PATCH',
    body: JSON.stringify({ decision }),
    ...options,
  }
)

export const getSuperAdminDashboard = (options) => request('/admin/super/dashboard', options)
export const listSuperAdminAccounts = (search = '', options) => request(
  `/admin/super/accounts${search ? `?search=${encodeURIComponent(search)}` : ''}`,
  options
)
export const changeSuperAdminAccountRole = (id, body, options) => request(
  `/admin/super/accounts/${encodeURIComponent(id)}/role`,
  { method: 'PATCH', body: JSON.stringify(body), ...options }
)
export const updateSuperAdminAccountSuspension = (id, body, options) => request(
  `/admin/super/accounts/${encodeURIComponent(id)}/suspension`,
  { method: 'PATCH', body: JSON.stringify(body), ...options }
)
export const sendSuperAdminPasswordReset = (id, options) => request(
  `/admin/super/accounts/${encodeURIComponent(id)}/password-reset`,
  { method: 'POST', ...options }
)
export const getSuperAdminAccountIdCard = (id, body, options) => request(
  `/admin/super/accounts/${encodeURIComponent(id)}/id-card`,
  { method: 'POST', body: JSON.stringify(body), ...options }
)
