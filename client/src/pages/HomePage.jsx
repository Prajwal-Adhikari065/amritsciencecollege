import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Heart,
  Send,
  X,
  Video,
  Images,
  Smile,
  Pencil,
  Trash2,
  Flag,
  MoreHorizontal,
  MessageCircle,
  Bookmark,
  Link2,
  EyeOff,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Star,
  MapPin,
  Music2,
  FolderHeart,
  Search,
  UserRoundPlus,
  Check,
  Reply,
} from 'lucide-react'
import {
  createStory,
  createPost,
  createPostComment,
  deletePost,
  getPostComments,
  getPosts,
  getStories,
  getFriends,
  getPostShares,
  getSavedCollections,
  createSavedCollection,
  sharePostWithFriends,
  setFollowing,
  setFavorite,
  likePostComment,
  likePost,
  hidePost,
  reportPost,
  restoreHiddenPost,
  savePost,
  deleteStory,
  updatePost,
} from '../services/campusApi'
import { supabase } from '../lib/supabase'
import useProfileData from '../hooks/useProfileData'
import LoadingScreen from '../components/LoadingScreen'
import PostMediaCarousel from '../components/PostMediaCarousel'
import FriendsPanel from '../components/FriendsPanel'

const getProfilePictureUrl = (avatarPath) => (
  avatarPath && supabase
    ? supabase.storage.from('profile-pictures').getPublicUrl(avatarPath).data.publicUrl
    : ''
)

const getRelativeTime = (dateString) => {
  const timestamp = new Date(dateString).getTime()
  if (!Number.isFinite(timestamp)) return ''
  const elapsedSeconds = Math.round((timestamp - Date.now()) / 1000)
  const units = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
  ]
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'narrow' })
  const unit = units.find(([, seconds]) => Math.abs(elapsedSeconds) >= seconds)
  if (!unit) return 'now'
  return formatter.format(Math.round(elapsedSeconds / unit[1]), unit[0])
}

const filterUnexpiredStories = (storyList) => storyList.filter((story) => (
  Number.isFinite(Date.parse(story.expiresAt))
  && Date.parse(story.expiresAt) > Date.now()
))

const updateCommentTree = (comments, commentId, update) => comments.map((comment) => (
  comment.id === commentId
    ? update(comment)
    : { ...comment, replies: updateCommentTree(comment.replies || [], commentId, update) }
))

const appendCommentToTree = (comments, comment) => {
  if (!comment.parentCommentId) return [...comments, comment]
  return comments.map((current) => (
    current.id === comment.parentCommentId
      ? { ...current, replies: [...(current.replies || []), comment] }
      : { ...current, replies: appendCommentToTree(current.replies || [], comment) }
  ))
}

const renderCaption = (caption) => String(caption || '')
  .split(/([#@][a-zA-Z0-9_.]+)/g)
  .map((part, index) => (
    /^[@#]/.test(part)
      ? <span key={`${part}-${index}`} className="text-sky-700 dark:text-sky-400">{part}</span>
      : part
  ))

const HomePage = () => {
  const { profile, avatarUrl } = useProfileData()
  const [searchParams, setSearchParams] = useSearchParams()
  const friendsDialogOpen = searchParams.get('friends') === '1'
  const [posts, setPosts] = useState([])
  const [stories, setStories] = useState([])
  const [content, setContent] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [audioLabel, setAudioLabel] = useState('')
  const [loading, setLoading] = useState(true)
  const [storiesLoading, setStoriesLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [isStoryComposerOpen, setIsStoryComposerOpen] = useState(false)
  const [mediaFiles, setMediaFiles] = useState([])
  const [mediaPreviews, setMediaPreviews] = useState([])
  const [storyContent, setStoryContent] = useState('')
  const [storyAudience, setStoryAudience] = useState('everyone')
  const [storyFile, setStoryFile] = useState(null)
  const [storyPreview, setStoryPreview] = useState('')
  const [storyError, setStoryError] = useState('')
  const [audience, setAudience] = useState('everyone')
  const [editingPost, setEditingPost] = useState(null)
  const [reportingPost, setReportingPost] = useState(null)
  const [reportReason, setReportReason] = useState('spam')
  const [reportDetails, setReportDetails] = useState('')
  const [activeMenuId, setActiveMenuId] = useState('')
  const [recentlyHiddenPostId, setRecentlyHiddenPostId] = useState('')
  const [commentsPost, setCommentsPost] = useState(null)
  const [commentsByPost, setCommentsByPost] = useState({})
  const [commentDraft, setCommentDraft] = useState('')
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentsSubmitting, setCommentsSubmitting] = useState(false)
  const [commentsError, setCommentsError] = useState('')
  const [commentReplyTarget, setCommentReplyTarget] = useState(null)
  const [sharePostModal, setSharePostModal] = useState(null)
  const [shareFriends, setShareFriends] = useState([])
  const [selectedShareFriendIds, setSelectedShareFriendIds] = useState([])
  const [shareSearch, setShareSearch] = useState('')
  const [shareMessage, setShareMessage] = useState('')
  const [shareLoading, setShareLoading] = useState(false)
  const [shareSubmitting, setShareSubmitting] = useState(false)
  const [shareError, setShareError] = useState('')
  const [postShares, setPostShares] = useState([])
  const [collections, setCollections] = useState([])
  const [collectionPost, setCollectionPost] = useState(null)
  const [collectionLoading, setCollectionLoading] = useState(false)
  const [collectionError, setCollectionError] = useState('')
  const [newCollectionName, setNewCollectionName] = useState('')
  const [collectionSubmitting, setCollectionSubmitting] = useState(false)
  const [aboutAccount, setAboutAccount] = useState(null)
  const [followBusyIds, setFollowBusyIds] = useState(() => new Set())
  const [expandedCaptionIds, setExpandedCaptionIds] = useState(() => new Set())
  const imageInputRef = useRef(null)
  const videoInputRef = useRef(null)
  const storyImageInputRef = useRef(null)
  const storyVideoInputRef = useRef(null)
  const mediaPreviewUrls = useRef([])
  const storyPreviewUrl = useRef('')
  const composerTriggerRef = useRef(null)
  const [activeStoryGroup, setActiveStoryGroup] = useState(null)
  const [activeStoryIndex, setActiveStoryIndex] = useState(0)
  const [watchedStoryIds, setWatchedStoryIds] = useState(() => (
    new Set((localStorage.getItem('campus-watched-stories') || '').split(',').filter(Boolean))
  ))

  const closeFriendsDialog = () => {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('friends')
    setSearchParams(nextParams, { replace: true })
  }

  const clearSelectedMedia = useCallback(() => {
    mediaPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url))
    mediaPreviewUrls.current = []
    setMediaPreviews([])
    setMediaFiles([])
    if (imageInputRef.current) imageInputRef.current.value = ''
    if (videoInputRef.current) videoInputRef.current.value = ''
  }, [])

  const clearSelectedStoryMedia = useCallback(() => {
    if (storyPreviewUrl.current) URL.revokeObjectURL(storyPreviewUrl.current)
    storyPreviewUrl.current = ''
    setStoryPreview('')
    setStoryFile(null)
    if (storyImageInputRef.current) storyImageInputRef.current.value = ''
    if (storyVideoInputRef.current) storyVideoInputRef.current.value = ''
  }, [])

  const closeStoryComposer = useCallback(() => {
    setIsStoryComposerOpen(false)
    setStoryContent('')
    setStoryAudience('everyone')
    setStoryError('')
    clearSelectedStoryMedia()
  }, [clearSelectedStoryMedia])

  const closeComposer = useCallback(() => {
    setIsComposerOpen(false)
    setEditingPost(null)
    setContent('')
    setDescription('')
    setLocation('')
    setAudioLabel('')
    setAudience('everyone')
    clearSelectedMedia()
    setError('')
    composerTriggerRef.current?.focus()
  }, [clearSelectedMedia])

  const visiblePosts = posts
  const storyGroups = Array.from(stories.reduce((byAuthor, story) => {
    const authorId = story.authorId || story.author || story.id
    if (!byAuthor.has(authorId)) {
      byAuthor.set(authorId, { ...story, stories: [] })
    }
    byAuthor.get(authorId).stories.push(story)
    return byAuthor
  }, new Map()).values()).map((group) => ({
    ...group,
    stories: group.stories.sort((left, right) => (
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
    )),
  }))
  const activeStory = activeStoryGroup?.stories[activeStoryIndex] || null
  const profileName = profile?.name

  useEffect(() => {
    const controller = new AbortController()

    getPosts({ signal: controller.signal })
      .then(setPosts)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getStories({ signal: controller.signal })
      .then((loadedStories) => setStories(filterUnexpiredStories(loadedStories)))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setStoryError(requestError.message)
      })
      .finally(() => setStoriesLoading(false))
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (profileName === undefined) return undefined
    const controller = new AbortController()
    getPostShares({ signal: controller.signal })
      .then(setPostShares)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
    return () => controller.abort()
  }, [profileName])

  useEffect(() => {
    const nextExpiration = Math.min(...stories
      .map(({ expiresAt }) => Date.parse(expiresAt))
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > Date.now()))
    if (!Number.isFinite(nextExpiration)) return undefined

    const expirationTimer = window.setTimeout(
      () => setStories(filterUnexpiredStories),
      Math.max(0, nextExpiration - Date.now() + 10)
    )
    return () => window.clearTimeout(expirationTimer)
  }, [stories])

  useEffect(() => {
    if (loading || !window.location.hash.startsWith('#post-')) return
    const postId = window.location.hash.slice('#post-'.length)
    document.getElementById(`post-${postId}`)?.scrollIntoView({ block: 'center' })
  }, [loading])

  useEffect(() => () => {
    mediaPreviewUrls.current.forEach((url) => URL.revokeObjectURL(url))
    if (storyPreviewUrl.current) URL.revokeObjectURL(storyPreviewUrl.current)
  }, [])

  useEffect(() => {
    if (!isComposerOpen) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEscape = (event) => {
      if (event.key === 'Escape') closeComposer()
    }
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleEscape)
    }
  }, [closeComposer, isComposerOpen])

  useEffect(() => {
    if (!isStoryComposerOpen) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEscape = (event) => {
      if (event.key === 'Escape') closeStoryComposer()
    }
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleEscape)
    }
  }, [closeStoryComposer, isStoryComposerOpen])

  const handleMediaSelection = (event) => {
    const selectedFiles = Array.from(event.currentTarget.files || [])
    if (!selectedFiles.length) return

    setIsComposerOpen(true)
    const supportedTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'video/mp4',
      'video/webm',
      'video/quicktime',
    ])
    if (selectedFiles.some((file) => !supportedTypes.has(file.type))) {
      setError('Choose JPG, PNG, WebP, MP4, WebM, or MOV files.')
      event.currentTarget.value = ''
      return
    }
    if (selectedFiles.some((file) => (
      file.size > (file.type.startsWith('video/') ? 25 : 5) * 1024 * 1024
    ))) {
      setError('Images must be 5 MB or smaller and videos must be 25 MB or smaller.')
      event.currentTarget.value = ''
      return
    }
    if (mediaFiles.length + selectedFiles.length > 5) {
      setError('A post can include up to five photos or videos.')
      event.currentTarget.value = ''
      return
    }
    const totalSize = [...mediaFiles, ...selectedFiles]
      .reduce((total, file) => total + file.size, 0)
    if (totalSize > 25 * 1024 * 1024) {
      setError('All post media together must be 25 MB or smaller.')
      event.currentTarget.value = ''
      return
    }
    const previews = selectedFiles.map((file) => URL.createObjectURL(file))
    mediaPreviewUrls.current.push(...previews)
    setMediaFiles((current) => [...current, ...selectedFiles])
    setMediaPreviews((current) => [...current, ...previews])
    setError('')
    event.currentTarget.value = ''
  }

  const removeSelectedMedia = (index) => {
    const [previewUrl] = mediaPreviews.slice(index, index + 1)
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      mediaPreviewUrls.current = mediaPreviewUrls.current.filter((url) => url !== previewUrl)
    }
    setMediaFiles((current) => current.filter((_, currentIndex) => currentIndex !== index))
    setMediaPreviews((current) => current.filter((_, currentIndex) => currentIndex !== index))
  }

  const handleStoryMediaSelection = (event) => {
    const file = event.currentTarget.files?.[0]
    if (!file) return

    const isVideo = file.type.startsWith('video/')
    const allowedTypes = isVideo
      ? ['video/mp4', 'video/webm', 'video/quicktime']
      : ['image/jpeg', 'image/png', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      setStoryError('Choose a JPG, PNG, WebP, MP4, WebM, or MOV file.')
      event.currentTarget.value = ''
      return
    }
    const maxSize = isVideo ? 25 * 1024 * 1024 : 5 * 1024 * 1024
    if (file.size > maxSize) {
      setStoryError(`${isVideo ? 'Videos' : 'Images'} must be ${isVideo ? '25' : '5'} MB or smaller.`)
      event.currentTarget.value = ''
      return
    }

    if (storyPreviewUrl.current) URL.revokeObjectURL(storyPreviewUrl.current)
    storyPreviewUrl.current = URL.createObjectURL(file)
    setStoryPreview(storyPreviewUrl.current)
    setStoryFile(file)
    setStoryError('')
  }

  const handleCreateStory = async (event) => {
    event.preventDefault()
    if (!storyContent.trim() && !storyFile) return

    setSubmitting(true)
    setStoryError('')
    try {
      const story = await createStory({
        content: storyContent.trim(),
        audience: storyAudience,
        ...(storyFile ? { media: storyFile } : {}),
      })
      setStories((current) => [story, ...current])
      setNotice('Your story is live for 24 hours.')
      closeStoryComposer()
    } catch (requestError) {
      setStoryError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreatePost = async (event) => {
    event.preventDefault()
    if (
      !content.trim()
      && !description.trim()
      && !mediaFiles.length
      && !editingPost?.mediaPath
      && !editingPost?.imagePath
    ) return

    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      if (editingPost) {
        const updatedPost = await updatePost(editingPost.id, {
          content: content.trim(),
          description: description.trim(),
          audience,
          location: location.trim(),
          audioLabel: audioLabel.trim(),
        })
        setPosts((currentPosts) => currentPosts.map((post) => (
          post.id === updatedPost.id
            ? {
                ...updatedPost,
                liked: post.liked,
                saved: post.saved,
                savedCollectionId: post.savedCollectionId,
                isFollowing: post.isFollowing,
                isFavorite: post.isFavorite,
              }
            : post
        )))
      } else {
        const post = await createPost({
          content: content.trim(),
          description: description.trim(),
          audience,
          location: location.trim(),
          audioLabel: audioLabel.trim(),
          media: mediaFiles,
        })
        setPosts((currentPosts) => [post, ...currentPosts])
      }
      setContent('')
      setDescription('')
      setLocation('')
      setAudioLabel('')
      setAudience('everyone')
      clearSelectedMedia()
      closeComposer()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleEditPost = (post) => {
    setEditingPost(post)
    clearSelectedMedia()
    setContent(post.content || '')
    setDescription(post.description || '')
    setLocation(post.location || '')
    setAudioLabel(post.audioLabel || '')
    setAudience(post.audience || 'everyone')
    setError('')
    setIsComposerOpen(true)
  }

  const handleDeletePost = async (post) => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return
    setError('')
    setNotice('')
    try {
      const result = await deletePost(post.id)
      setPosts((currentPosts) => currentPosts.filter((item) => item.id !== post.id))
      if (result.warning) setNotice(result.warning)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const handleSubmitReport = async (event) => {
    event.preventDefault()
    if (!reportingPost) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      await reportPost(reportingPost.id, { reason: reportReason, details: reportDetails })
      setReportingPost(null)
      setReportDetails('')
      setReportReason('spam')
      setNotice('Thanks. Your report was sent to the campus review team.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleLike = async (id) => {
    setError('')
    try {
      const updatedPost = await likePost(id)
      setPosts((currentPosts) => currentPosts.map((post) => (
        post.id === id
          ? {
              ...updatedPost,
              saved: post.saved,
              savedCollectionId: post.savedCollectionId,
              isFollowing: post.isFollowing,
              isFavorite: post.isFavorite,
            }
          : post
      )))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const handleNotRecommended = async (post) => {
    try {
      await hidePost(post.id)
      setRecentlyHiddenPostId(post.id)
      setActiveMenuId('')
      setNotice('Post hidden from your feed.')
      setPosts((current) => current.filter((item) => item.id !== post.id))
    } catch {
      setError('This post could not be hidden.')
    }
  }

  const handleUndoHidePost = async () => {
    try {
      await restoreHiddenPost(recentlyHiddenPostId)
      setPosts(await getPosts())
      setRecentlyHiddenPostId('')
      setNotice('')
    } catch {
      setError('This post could not be restored.')
    }
  }

  const handleGoToPost = (postId) => {
    setActiveMenuId('')
    window.history.replaceState(null, '', `#post-${encodeURIComponent(postId)}`)
    document.getElementById(`post-${postId}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }

  const handleOpenSharedPost = (post) => {
    setPosts((current) => (
      current.some((item) => item.id === post.id) ? current : [post, ...current]
    ))
    window.history.replaceState(null, '', `#post-${encodeURIComponent(post.id)}`)
    window.requestAnimationFrame(() => {
      document.getElementById(`post-${post.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      })
    })
  }

  const handleSharePost = async (post) => {
    const url = `${window.location.origin}/#post-${encodeURIComponent(post.id)}`
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${post.author || 'Campus member'}'s post`,
          text: [post.content, post.description].filter(Boolean).join('\n\n')
            || 'Take a look at this campus post.',
          url,
        })
        return
      }
      if (!navigator.clipboard?.writeText) throw new Error('Sharing is not available in this browser.')
      await navigator.clipboard.writeText(url)
      setNotice('Post link copied.')
    } catch (shareError) {
      if (shareError.name !== 'AbortError') setError(shareError.message || 'Post could not be shared.')
    }
  }

  const handleOpenShareModal = async (post) => {
    setSharePostModal(post)
    setSelectedShareFriendIds([])
    setShareMessage('')
    setShareSearch('')
    setShareError('')
    setShareLoading(true)
    try {
      const friendData = await getFriends()
      setShareFriends(friendData.friends || [])
    } catch (requestError) {
      setShareError(requestError.message)
    } finally {
      setShareLoading(false)
    }
  }

  const handleSendPostShare = async (event) => {
    event.preventDefault()
    if (!sharePostModal || !selectedShareFriendIds.length) return
    setShareSubmitting(true)
    setShareError('')
    try {
      await sharePostWithFriends(
        sharePostModal.id,
        selectedShareFriendIds,
        shareMessage.trim()
      )
      setSharePostModal(null)
      setNotice(`Post shared with ${selectedShareFriendIds.length} friend${selectedShareFriendIds.length === 1 ? '' : 's'}.`)
    } catch (requestError) {
      setShareError(requestError.message)
    } finally {
      setShareSubmitting(false)
    }
  }

  const handleOpenCollectionPicker = async (post) => {
    if (post.saved) {
      setError('')
      try {
        await savePost(post.id, false)
        setPosts((current) => current.map((item) => (
          item.id === post.id
            ? { ...item, saved: false, savedCollectionId: null }
            : item
        )))
      } catch (requestError) {
        setError(requestError.message)
      }
      return
    }
    setCollectionPost(post)
    setCollectionError('')
    setNewCollectionName('')
    setCollectionLoading(true)
    try {
      setCollections(await getSavedCollections())
    } catch (requestError) {
      setCollectionError(requestError.message)
    } finally {
      setCollectionLoading(false)
    }
  }

  const handleSavePostToCollection = async (collectionId = null) => {
    if (!collectionPost) return
    setCollectionSubmitting(true)
    setCollectionError('')
    try {
      const result = await savePost(collectionPost.id, true, collectionId)
      setPosts((current) => current.map((item) => (
        item.id === collectionPost.id
          ? { ...item, saved: true, savedCollectionId: result.collectionId }
          : item
      )))
      setCollectionPost(null)
    } catch (requestError) {
      setCollectionError(requestError.message)
    } finally {
      setCollectionSubmitting(false)
    }
  }

  const handleCreateCollection = async (event) => {
    event.preventDefault()
    if (!newCollectionName.trim()) return
    setCollectionSubmitting(true)
    setCollectionError('')
    try {
      const collection = await createSavedCollection(newCollectionName.trim())
      setCollections((current) => [...current, collection])
      setNewCollectionName('')
    } catch (requestError) {
      setCollectionError(requestError.message)
    } finally {
      setCollectionSubmitting(false)
    }
  }

  const handleToggleFollow = async (post) => {
    if (!post.authorId || followBusyIds.has(post.authorId)) return
    const following = !post.isFollowing
    setFollowBusyIds((current) => new Set(current).add(post.authorId))
    setError('')
    try {
      await setFollowing(post.authorId, following)
      setPosts((current) => current.map((item) => (
        item.authorId === post.authorId
          ? { ...item, isFollowing: following, isFavorite: following ? item.isFavorite : false }
          : item
      )))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setFollowBusyIds((current) => {
        const next = new Set(current)
        next.delete(post.authorId)
        return next
      })
    }
  }

  const handleToggleFavorite = async (post) => {
    if (!post.authorId || followBusyIds.has(post.authorId)) return
    const favorite = !post.isFavorite
    setFollowBusyIds((current) => new Set(current).add(post.authorId))
    setError('')
    try {
      await setFavorite(post.authorId, favorite)
      setPosts((current) => current.map((item) => (
        item.authorId === post.authorId
          ? { ...item, isFavorite: favorite, isFollowing: favorite || item.isFollowing }
          : item
      )))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setFollowBusyIds((current) => {
        const next = new Set(current)
        next.delete(post.authorId)
        return next
      })
    }
  }

  const handleLikeComment = async (postId, commentId) => {
    try {
      const result = await likePostComment(postId, commentId)
      setCommentsByPost((current) => ({
        ...current,
        [postId]: updateCommentTree(current[postId] || [], commentId, (comment) => ({
          ...comment,
          liked: result.liked,
          likes: result.likes,
        })),
      }))
    } catch (requestError) {
      setCommentsError(requestError.message)
    }
  }

  const handleAboutAccount = (post) => {
    setActiveMenuId('')
    setAboutAccount(post)
  }

  const handleOpenComments = async (post) => {
    setCommentsPost(post)
    setCommentReplyTarget(null)
    setCommentDraft('')
    setCommentsLoading(true)
    setCommentsError('')
    try {
      const comments = await getPostComments(post.id)
      setCommentsByPost((current) => ({ ...current, [post.id]: comments }))
    } catch (requestError) {
      setCommentsError(requestError.message)
    } finally {
      setCommentsLoading(false)
    }
  }

  const handleAddComment = async (event) => {
    event.preventDefault()
    if (!commentsPost || !commentDraft.trim()) return
    setCommentsSubmitting(true)
    setCommentsError('')
    try {
      const result = await createPostComment(
        commentsPost.id,
        commentDraft,
        commentReplyTarget?.id
      )
      setCommentsByPost((current) => ({
        ...current,
        [commentsPost.id]: appendCommentToTree(current[commentsPost.id] || [], result.comment),
      }))
      setPosts((current) => current.map((post) => (
        post.id === commentsPost.id ? { ...post, commentCount: result.commentCount } : post
      )))
      setCommentsPost((current) => (
        current?.id === commentsPost.id
          ? { ...current, commentCount: result.commentCount }
          : current
      ))
      setCommentDraft('')
      setCommentReplyTarget(null)
    } catch (requestError) {
      setCommentsError(requestError.message)
    } finally {
      setCommentsSubmitting(false)
    }
  }

  const markStoryWatched = (story) => {
    if (!story || watchedStoryIds.has(story.id)) return
    const nextWatchedIds = new Set(watchedStoryIds).add(story.id)
    setWatchedStoryIds(nextWatchedIds)
    localStorage.setItem('campus-watched-stories', Array.from(nextWatchedIds).join(','))
  }

  const handleOpenStory = (storyGroup) => {
    setActiveStoryGroup(storyGroup)
    setActiveStoryIndex(0)
    markStoryWatched(storyGroup.stories[0])
  }

  const handleMoveStory = (direction) => {
    const nextIndex = Math.max(
      0,
      Math.min(activeStoryGroup.stories.length - 1, activeStoryIndex + direction)
    )
    if (nextIndex === activeStoryIndex) return
    setActiveStoryIndex(nextIndex)
    markStoryWatched(activeStoryGroup.stories[nextIndex])
  }

  const handleDeleteActiveStory = async () => {
    if (!activeStory?.isOwner || !window.confirm('Delete this story?')) return
    setSubmitting(true)
    setStoryError('')
    try {
      await deleteStory(activeStory.id)
      setStories((current) => current.filter(({ id }) => id !== activeStory.id))
      const remainingStories = activeStoryGroup.stories.filter(({ id }) => id !== activeStory.id)
      if (!remainingStories.length) {
        setActiveStoryGroup(null)
      } else {
        setActiveStoryGroup({ ...activeStoryGroup, stories: remainingStories })
        setActiveStoryIndex(Math.min(activeStoryIndex, remainingStories.length - 1))
      }
    } catch (requestError) {
      setStoryError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const renderComment = (comment, depth = 0) => (
    <div key={comment.id} className={depth ? 'ml-9 border-l border-zinc-200 pl-3 dark:border-zinc-800' : ''}>
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-200 text-xs font-semibold dark:bg-zinc-800">
          {getProfilePictureUrl(comment.avatarPath) ? (
            <img src={getProfilePictureUrl(comment.avatarPath)} alt="" className="h-full w-full object-cover" />
          ) : (comment.author || 'C').slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="rounded-2xl bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
            <span className="mr-1 font-semibold">{comment.author || 'Campus member'}</span>
            <span className="whitespace-pre-wrap break-words">{comment.content}</span>
            <time
              dateTime={comment.createdAt}
              className="ml-2 text-xs text-zinc-500"
              title={new Date(comment.createdAt).toLocaleString()}
            >
              {getRelativeTime(comment.createdAt)}
            </time>
          </p>
          <div className="mt-1 flex items-center gap-3 pl-3 text-xs text-zinc-500">
            <button
              type="button"
              onClick={() => handleLikeComment(commentsPost.id, comment.id)}
              aria-label={comment.liked ? 'Unlike comment' : 'Like comment'}
              aria-pressed={Boolean(comment.liked)}
              className={`inline-flex items-center gap-1 hover:text-rose-600 ${comment.liked ? 'text-rose-600' : ''}`}
            >
              <Heart className={`h-3.5 w-3.5 ${comment.liked ? 'fill-current' : ''}`} />
              {comment.likes > 0 && <span>{comment.likes}</span>}
            </button>
            {!depth && (
              <button
                type="button"
                onClick={() => {
                  setCommentReplyTarget(comment)
                  setCommentDraft('')
                }}
                  className="inline-flex items-center gap-1 font-semibold hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                  <Reply className="h-3.5 w-3.5" />
                Reply
              </button>
            )}
          </div>
        </div>
      </div>
      {comment.replies?.length > 0 && (
        <div className="mt-3 space-y-3">
          {comment.replies.map((reply) => renderComment(reply, depth + 1))}
        </div>
      )}
    </div>
  )

  if (loading) return <LoadingScreen />

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] lg:items-start">
      <div className="min-w-0 space-y-6">
      <section className="rounded-2xl bg-white p-3 shadow-sm dark:bg-zinc-950">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <img src="/amrit-science-campus-logo.svg" alt="" className="h-8 w-8 object-contain" />
            )}
          </div>
          <button
            ref={composerTriggerRef}
            type="button"
            onClick={() => setIsComposerOpen(true)}
            className="min-h-11 flex-1 rounded-full bg-zinc-100 px-5 text-left text-sm text-zinc-500 transition hover:bg-zinc-200 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            What's on your mind, {profile?.name || 'campus member'}?
          </button>
        </div>
        <div className="my-3 h-px bg-zinc-100 dark:bg-zinc-800" />
        <div className="flex items-center justify-around gap-2">
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
          >
            <Images className="h-5 w-5" />
            Add photos
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-violet-700 transition hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/40"
          >
            <Video className="h-5 w-5" />
            Add videos
          </button>
          <button
            type="button"
            onClick={() => setIsStoryComposerOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <Plus className="h-5 w-5" />
            Story
          </button>
        </div>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handleMediaSelection}
          className="sr-only"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          multiple
          onChange={handleMediaSelection}
          className="sr-only"
        />
      </section>
      {error && !isComposerOpen && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {notice && (
        <p role="status" className="flex items-center gap-3 text-sm text-emerald-700 dark:text-emerald-400">
          <span>{notice}</span>
          {recentlyHiddenPostId && notice === 'Post hidden from your feed.' && (
            <button type="button" onClick={handleUndoHidePost} className="font-semibold underline">
              Undo
            </button>
          )}
        </p>
      )}

      {isComposerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeComposer()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-post-title"
            className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="w-10" />
              <div className="text-center">
                <h2 id="create-post-title" className="text-lg font-semibold">
                  {editingPost ? 'Edit post' : 'Create post'}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Share with your campus community</p>
              </div>
              <button
                type="button"
                onClick={closeComposer}
                aria-label="Close post composer"
                className="rounded-full bg-zinc-100 p-2 text-zinc-600 transition hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="h-px bg-zinc-100 dark:bg-zinc-800" />

            <form onSubmit={handleCreatePost} className="space-y-4 overflow-y-auto p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <img src="/amrit-science-campus-logo.svg" alt="" className="h-8 w-8 object-contain" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold">{profile?.name || 'Campus member'}</p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {audience === 'friends' ? 'Accepted friends' : 'Everyone'}
                  </p>
                </div>
              </div>

              <label className="block space-y-2">
                <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Caption</span>
                <textarea
                  value={content}
                  autoFocus
                  disabled={submitting}
                  maxLength={5000}
                  rows={3}
                  onChange={(event) => setContent(event.target.value)}
                  placeholder="Write a caption..."
                  aria-label="Post caption"
                  className="w-full resize-y rounded-2xl bg-zinc-50 px-4 py-3.5 text-sm leading-relaxed placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900 dark:placeholder:text-zinc-500"
                />
                <span className="block text-right text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {content.length}/5000
                </span>
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Description</span>
                <textarea
                  value={description}
                  disabled={submitting}
                  maxLength={5000}
                  rows={3}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Add more details..."
                  aria-label="Post description"
                  className="w-full resize-y rounded-2xl bg-zinc-50 px-4 py-3.5 text-sm leading-relaxed placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900 dark:placeholder:text-zinc-500"
                />
                <span className="block text-right text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {description.length}/5000
                </span>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="relative block">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    value={location}
                    maxLength={150}
                    disabled={submitting}
                    onChange={(event) => setLocation(event.target.value)}
                    placeholder="Add location"
                    aria-label="Post location"
                    className="w-full rounded-xl bg-zinc-50 py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                  />
                </label>
                <label className="relative block">
                  <Music2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    value={audioLabel}
                    maxLength={150}
                    disabled={submitting}
                    onChange={(event) => setAudioLabel(event.target.value)}
                    placeholder="Add music or audio"
                    aria-label="Audio label"
                    className="w-full rounded-xl bg-zinc-50 py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                  />
                </label>
              </div>

              <label className="block space-y-2">
                <span className="text-sm font-semibold">Who can see this?</span>
                <select
                  value={audience}
                  disabled={submitting || Boolean(editingPost?.mediaPath)}
                  onChange={(event) => setAudience(event.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="everyone">Everyone</option>
                  <option value="friends">Accepted friends</option>
                </select>
                <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                  {editingPost?.mediaPath
                    ? "A post's audience cannot be changed after media is published. Delete and recreate it to choose a different audience."
                    : audience === 'friends'
                    ? 'Only you and people you have accepted as friends can see this post.'
                    : 'Everyone who can access the campus feed can see this post.'}
                </span>
              </label>

              {(mediaFiles.length > 0 || editingPost?.mediaItems?.length > 0) && (
                <div className="overflow-hidden rounded-2xl bg-zinc-50 dark:bg-zinc-900">
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                        {editingPost ? 'Published media' : `Post media (${mediaFiles.length}/5)`}
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-2 p-2 sm:grid-cols-2">
                    {(editingPost?.mediaItems || mediaFiles.map((file, index) => ({
                      mediaUrl: mediaPreviews[index],
                      mediaType: file.type,
                      name: file.name,
                    }))).map((item, index) => (
                      <div key={item.id || `${item.name}-${index}`} className="relative overflow-hidden rounded-xl bg-black">
                        {item.mediaType?.startsWith('video/') ? (
                          <video src={item.mediaUrl} controls playsInline className="h-40 w-full object-contain" />
                        ) : (
                          <img src={item.mediaUrl} alt={`Selected post media ${index + 1}`} className="h-40 w-full object-contain" />
                        )}
                        {!editingPost && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => removeSelectedMedia(index)}
                            aria-label={`Remove ${item.name}`}
                            className="absolute right-2 top-2 rounded-full bg-black/70 p-2 text-white hover:bg-black"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                        {item.name && <p className="truncate px-3 py-2 text-xs text-white">{item.name}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting || Boolean(editingPost)}
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                  >
                    <Images className="h-4 w-4" />
                    Add photos
                  </button>
                  <button
                    type="button"
                    disabled={submitting || Boolean(editingPost)}
                    onClick={() => videoInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm font-medium text-violet-800 transition hover:bg-violet-100 disabled:opacity-50 dark:bg-violet-950/40 dark:text-violet-300 dark:hover:bg-violet-950/70"
                  >
                    <Video className="h-4 w-4" />
                    Add videos
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setContent((current) => `${current}${current ? ' ' : ''}🙂`)}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
                  >
                    <Smile className="h-4 w-4" />
                    Feeling
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || (
                  !content.trim()
                  && !description.trim()
                  && !mediaFiles.length
                  && !editingPost?.mediaPath
                  && !editingPost?.imagePath
                )}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Saving…' : editingPost ? 'Save changes' : 'Post'}
              </button>
              {!editingPost && (
                <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Up to 5 media files · 25 MB total
                </p>
              )}
            </form>
          </section>
        </div>
      )}

      {isStoryComposerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) closeStoryComposer()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-story-title"
            className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="w-10" />
              <div className="text-center">
                <h2 id="create-story-title" className="text-lg font-semibold">Create story</h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Stories disappear after 24 hours</p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={closeStoryComposer}
                aria-label="Close story composer"
                className="rounded-full bg-zinc-100 p-2 text-zinc-600 transition hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="h-px bg-zinc-100 dark:bg-zinc-800" />
            <form onSubmit={handleCreateStory} className="space-y-4 overflow-y-auto p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <img src="/amrit-science-campus-logo.svg" alt="" className="h-8 w-8 object-contain" />
                  )}
                </div>
                <p className="text-sm font-semibold">{profile?.name || 'Campus member'}</p>
              </div>

              <textarea
                value={storyContent}
                autoFocus
                disabled={submitting}
                maxLength={5000}
                rows={3}
                onChange={(event) => setStoryContent(event.target.value)}
                placeholder="Add a thought to your story…"
                aria-label="Story text"
                className="min-h-24 w-full resize-y rounded-2xl bg-zinc-50 px-4 py-3.5 text-sm leading-relaxed placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900 dark:placeholder:text-zinc-500"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => storyImageInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-3 py-2 text-sm font-medium hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                >
                  <Images className="h-4 w-4" />
                  Add photo
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => storyVideoInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-3 py-2 text-sm font-medium hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                >
                  <Video className="h-4 w-4" />
                  Add video
                </button>
                <input
                  ref={storyImageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleStoryMediaSelection}
                  className="sr-only"
                />
                <input
                  ref={storyVideoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleStoryMediaSelection}
                  className="sr-only"
                />
              </div>

              {storyPreview && storyFile && (
                <div className="relative overflow-hidden rounded-2xl bg-black">
                  {storyFile.type.startsWith('video/') ? (
                    <video
                      src={storyPreview}
                      controls
                      playsInline
                      className="max-h-80 w-full object-contain"
                    />
                  ) : (
                    <img src={storyPreview} alt="Story preview" className="max-h-80 w-full object-contain" />
                  )}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={clearSelectedStoryMedia}
                    aria-label="Remove story media"
                    className="absolute right-2 top-2 rounded-full bg-black/65 p-2 text-white hover:bg-black/80"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <p className="truncate px-3 py-2 text-xs text-white">{storyFile.name}</p>
                </div>
              )}

              <label className="block space-y-2">
                <span className="text-sm font-semibold">Who can see this?</span>
                <select
                  value={storyAudience}
                  disabled={submitting}
                  onChange={(event) => setStoryAudience(event.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="everyone">Everyone</option>
                  <option value="friends">Accepted friends</option>
                </select>
              </label>
              {storyError && <p role="alert" className="text-sm text-red-600">{storyError}</p>}
              <button
                type="submit"
                disabled={submitting || (!storyContent.trim() && !storyFile)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Sharing…' : 'Share story'}
              </button>
            </form>
          </section>
        </div>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-950">
        <h2 className="mb-3 text-base font-semibold">Stories</h2>
        {storiesLoading ? (
          <p className="text-sm text-zinc-500">Loading stories…</p>
        ) : storyError ? (
          <p role="alert" className="text-sm text-red-600">{storyError}</p>
        ) : storyGroups.length === 0 ? (
          <p className="text-sm text-zinc-500">No stories yet.</p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {storyGroups.map((storyGroup) => {
              const isWatched = storyGroup.stories.every(({ id }) => watchedStoryIds.has(id))
              const author = storyGroup.author || 'Campus member'
              const storyAvatarUrl = getProfilePictureUrl(storyGroup.avatarPath)
              return (
                <button
                  key={storyGroup.authorId || storyGroup.id}
                  type="button"
                  onClick={() => handleOpenStory(storyGroup)}
                  aria-label={`View ${author}'s story`}
                  className="flex w-16 shrink-0 flex-col items-center gap-1.5 rounded-lg text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <span className={`flex h-16 w-16 items-center justify-center rounded-full p-[3px] transition ${
                    isWatched
                      ? 'bg-zinc-300 dark:bg-zinc-700'
                      : 'bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.45)]'
                  }`}>
                    <span className="flex h-full w-full items-center justify-center rounded-full bg-zinc-200 text-sm font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {storyAvatarUrl ? (
                        <img src={storyAvatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
                      ) : author.slice(0, 1).toUpperCase()}
                    </span>
                  </span>
                  <span className="w-full truncate text-xs text-zinc-600 dark:text-zinc-400">{author}</span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {postShares.length > 0 && (
        <section className="mx-auto max-w-2xl space-y-3">
          <h2 className="px-1 text-lg font-semibold">Shared with you</h2>
          {postShares.map((share) => (
            <article key={share.id} className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-zinc-200/70 dark:bg-zinc-950 dark:ring-zinc-800">
              <header className="flex items-center gap-2.5 px-3 py-3 sm:px-4">
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-zinc-200 text-sm font-semibold dark:bg-zinc-800">
                  {getProfilePictureUrl(share.senderAvatarPath) ? (
                    <img src={getProfilePictureUrl(share.senderAvatarPath)} alt="" className="h-full w-full object-cover" />
                  ) : (share.sender || 'C').slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{share.sender || 'A friend'} shared a post</p>
                  {share.message && <p className="truncate text-xs text-zinc-500">{share.message}</p>}
                </div>
                <time dateTime={share.createdAt} className="text-xs text-zinc-500">
                  {getRelativeTime(share.createdAt)}
                </time>
              </header>
              {share.post.mediaItems?.length > 0 && (
                <div className="max-h-64 overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                  <img
                    src={share.post.mediaItems[0].mediaUrl}
                    alt={`Post shared by ${share.post.author || 'a campus member'}`}
                    className="max-h-64 w-full object-contain"
                  />
                </div>
              )}
              {(share.post.content || share.post.description) && (
                <div className="space-y-2 px-4 py-3 text-sm text-zinc-700 dark:text-zinc-300">
                  {share.post.content && (
                    <p className="line-clamp-2">
                      <span className="mr-1 font-semibold">{share.post.author || 'Campus member'}</span>
                      {share.post.content}
                    </p>
                  )}
                  {share.post.description && (
                    <p className="line-clamp-2 text-xs">
                      <span className="font-semibold">Description: </span>
                      {share.post.description}
                    </p>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => handleOpenSharedPost(share.post)}
                className="w-full border-t border-zinc-100 px-4 py-2.5 text-left text-sm font-semibold text-sky-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-sky-400 dark:hover:bg-zinc-900"
              >
                View original post
              </button>
            </article>
          ))}
        </section>
      )}

      <section className="mx-auto max-w-2xl space-y-4">
        <h2 className="px-1 text-lg font-semibold">Latest posts</h2>
        {loading ? (
          <p className="px-1 text-sm text-zinc-500">Loading posts…</p>
        ) : visiblePosts.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center text-zinc-500 shadow-sm dark:bg-zinc-950">
            {posts.length ? 'You have hidden all posts currently in your feed.' : 'No posts yet.'}
          </div>
        ) : visiblePosts.map((post) => {
          const mediaItems = post.mediaItems?.length
            ? post.mediaItems
            : post.mediaUrl
              ? [{ mediaUrl: post.mediaUrl, mediaType: post.mediaType }]
              : []
          const mediaUrl = mediaItems[0]?.mediaUrl || ''
          const isVideo = Boolean(mediaUrl && mediaItems[0]?.mediaType?.startsWith('video/'))
          const authorAvatarUrl = getProfilePictureUrl(post.avatarPath)
          const isSaved = Boolean(post.saved)
          const isLiked = Boolean(post.liked)
          const isCaptionExpanded = expandedCaptionIds.has(post.id)
          const captionIsLong = (post.content || '').length > 180
          const authorLabel = post.author || 'Campus member'
          const authorProfilePath = post.authorId
            ? `/profile/${encodeURIComponent(post.authorId)}`
            : ''
          const postMenu = (
            <div className="relative">
              <button
                type="button"
                onClick={() => setActiveMenuId((current) => current === post.id ? '' : post.id)}
                aria-label={`More options for ${authorLabel}'s post`}
                aria-haspopup="menu"
                aria-expanded={activeMenuId === post.id}
                className="rounded-full p-2 text-current transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
              {activeMenuId === post.id && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 text-zinc-800 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleGoToPost(post.id)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Link2 className="h-4 w-4" />
                    Go to post
                  </button>
                  {post.isOwner ? (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveMenuId('')
                          handleEditPost(post)
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Pencil className="h-4 w-4" />
                        Edit
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveMenuId('')
                          handleDeletePost(post)
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleAboutAccount(post)}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        About this account
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveMenuId('')
                          handleToggleFollow(post)
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <UserRoundPlus className="h-4 w-4" />
                        {post.isFollowing ? 'Unfollow' : 'Follow'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveMenuId('')
                          handleToggleFavorite(post)
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Star className={`h-4 w-4 ${post.isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
                        {post.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveMenuId('')
                          handleOpenShareModal(post)
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Send className="h-4 w-4" />
                        Share with friends
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveMenuId('')
                          setReportingPost(post)
                          setReportDetails('')
                          setReportReason('spam')
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Flag className="h-4 w-4" />
                        Report
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNotRecommended(post)}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <EyeOff className="h-4 w-4" />
                        Don't recommend
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveMenuId('')
                          handleSharePost(post)
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Send className="h-4 w-4" />
                        Share post link
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )
          const authorDetails = (
            <Link
              to={authorProfilePath || '/profile'}
              aria-label={`View ${authorLabel}'s profile`}
              className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${
                isVideo
                  ? 'border border-white/80 bg-white/20 text-white'
                  : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}>
                {authorAvatarUrl ? (
                  <img src={authorAvatarUrl} alt="" className="h-full w-full object-cover" />
                ) : authorLabel.slice(0, 1).toUpperCase()}
              </div>
              <div className={`min-w-0 flex-1 ${isVideo ? 'text-white drop-shadow' : ''}`}>
                <h3 className="flex items-center gap-1 truncate text-sm font-semibold">
                  <span className="truncate">{authorLabel}</span>
                  {post.authorVerified && <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-500" aria-label="Verified campus account" />}
                </h3>
                <p className={`text-xs ${isVideo ? 'text-white/80' : 'text-zinc-500 dark:text-zinc-400'}`}>
                  @{post.username || authorLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'campus_member'}
                  {' · '}
                  <time dateTime={post.createdAt} title={post.createdAt ? new Date(post.createdAt).toLocaleString() : ''}>
                    {getRelativeTime(post.createdAt)}
                  </time>
                  {post.audience === 'friends' && ' · Friends'}
                </p>
              </div>
            </Link>
          )
          const authorActions = post.isOwner ? postMenu : (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => handleToggleFollow(post)}
                disabled={followBusyIds.has(post.authorId)}
                aria-label={post.isFollowing ? `Unfollow ${authorLabel}` : `Follow ${authorLabel}`}
                aria-pressed={Boolean(post.isFollowing)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${
                  post.isFollowing
                    ? 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                    : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300'
                }`}
              >
                {post.isFollowing ? <Check className="h-3.5 w-3.5" /> : <UserRoundPlus className="h-3.5 w-3.5" />}
                {post.isFollowing ? 'Following' : 'Follow'}
              </button>
              <button
                type="button"
                onClick={() => handleToggleFavorite(post)}
                disabled={followBusyIds.has(post.authorId)}
                aria-label={post.isFavorite ? `Remove ${authorLabel} from favorites` : `Add ${authorLabel} to favorites`}
                aria-pressed={Boolean(post.isFavorite)}
                className={`rounded-full p-2 transition hover:bg-amber-50 dark:hover:bg-amber-950/40 ${
                  post.isFavorite ? 'text-amber-500' : 'text-current'
                }`}
              >
                <Star className={`h-4 w-4 ${post.isFavorite ? 'fill-current' : ''}`} />
              </button>
              {postMenu}
            </div>
          )

          return (
          <article
            id={`post-${post.id}`}
            key={post.id}
            className="overflow-visible rounded-xl bg-white shadow-sm ring-1 ring-zinc-200/70 dark:bg-zinc-950 dark:ring-zinc-800"
          >
            {!isVideo && (
              <header className="flex items-center gap-2.5 px-3 py-3 sm:px-4">
                {authorDetails}
                {authorActions}
              </header>
            )}
            {mediaItems.length > 0 && (
              <div className={`relative ${isVideo ? 'bg-black' : ''}`}>
                <PostMediaCarousel
                  items={mediaItems}
                  author={authorLabel}
                  onDoubleLike={() => {
                    if (!isLiked) handleLike(post.id)
                  }}
                />
                {isVideo && (
                  <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2.5 bg-gradient-to-b from-black/70 to-transparent px-3 pb-8 pt-3 sm:px-4">
                  {authorDetails}
                    <div className="pointer-events-auto">{authorActions}</div>
                  </header>
                )}
              </div>
            )}
            <div className="flex items-center justify-between px-3 pb-1 pt-2 sm:px-4">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleLike(post.id)}
                  aria-label={isLiked ? 'Unlike post' : 'Like post'}
                  aria-pressed={isLiked}
                  className="inline-flex items-center gap-1.5 text-sm transition hover:text-rose-500"
                >
                  <Heart className={`h-6 w-6 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                  <span>{post.likes || 0}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenComments(post)}
                  aria-label={`View ${post.commentCount || 0} comments`}
                  className="inline-flex items-center gap-1.5 text-sm transition hover:text-rose-500"
                >
                  <MessageCircle className="h-6 w-6" />
                  <span>{post.commentCount || 0}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenShareModal(post)}
                  aria-label="Share post"
                  className="rounded-md p-1 transition hover:text-rose-500"
                >
                  <Send className="h-6 w-6" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleOpenCollectionPicker(post)}
                aria-label={isSaved ? 'Remove saved post' : 'Save post'}
                aria-pressed={isSaved}
                className={`rounded-md p-1 transition hover:text-rose-500 ${isSaved ? 'text-rose-600' : ''}`}
              >
                <Bookmark className={`h-6 w-6 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            </div>
            {(post.content || post.description) && (
              <div className="px-3 pb-3 pt-1 text-sm leading-relaxed sm:px-4">
                {post.content && (
                  <>
                    <p className={`whitespace-pre-wrap break-words ${captionIsLong && !isCaptionExpanded ? 'line-clamp-2' : ''}`}>
                      <span className="mr-1 font-semibold">{authorLabel}</span>
                      <span>{renderCaption(post.content)}</span>
                    </p>
                    {captionIsLong && (
                      <button
                        type="button"
                        onClick={() => setExpandedCaptionIds((current) => {
                          const next = new Set(current)
                          if (next.has(post.id)) next.delete(post.id)
                          else next.add(post.id)
                          return next
                        })}
                        className="mt-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
                      >
                        {isCaptionExpanded ? 'less' : 'more'}
                      </button>
                    )}
                  </>
                )}
                {post.description && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-zinc-600 dark:text-zinc-300">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      Description
                    </span>
                    {renderCaption(post.description)}
                  </p>
                )}
              </div>
            )}
            {(post.location || post.audioLabel) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 px-3 pb-3 text-xs text-zinc-500 dark:text-zinc-400 sm:px-4">
                {post.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {post.location}
                  </span>
                )}
                {post.audioLabel && (
                  <span className="inline-flex items-center gap-1">
                    <Music2 className="h-3.5 w-3.5" /> {post.audioLabel}
                  </span>
                )}
              </div>
            )}
          </article>
          )
        })}
      </section>
      {activeStory && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-0 sm:p-4"
          onClick={() => setActiveStoryGroup(null)}
        >
          <article
            role="dialog"
            aria-modal="true"
            aria-labelledby="story-author"
            className="relative flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-zinc-950 text-white shadow-xl sm:h-[min(88dvh,56rem)] sm:rounded-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="absolute inset-x-3 top-3 z-10 flex gap-1">
              {activeStoryGroup.stories.map((story, index) => (
                <span key={story.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/40">
                  <span className={`block h-full bg-white ${index <= activeStoryIndex ? 'w-full' : 'w-0'}`} />
                </span>
              ))}
            </div>
            <header className="absolute inset-x-4 top-7 z-10 flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-700 font-semibold">
                {getProfilePictureUrl(activeStory.avatarPath) ? (
                  <img src={getProfilePictureUrl(activeStory.avatarPath)} alt="" className="h-full w-full object-cover" />
                ) : (activeStory.author || 'C').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="story-author" className="truncate text-sm font-semibold">{activeStory.author || 'Campus member'}</h2>
                <p className="text-xs text-white/70">{getRelativeTime(activeStory.createdAt)}</p>
              </div>
              {activeStory.isOwner && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDeleteActiveStory}
                  aria-label="Delete your story"
                  className="rounded-full p-2 text-white/90 hover:bg-white/15 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveStoryGroup(null)}
                aria-label="Close story"
                className="rounded-full p-2 text-white/90 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black">
              {activeStory.mediaUrl && activeStory.mediaType?.startsWith('video/') ? (
                <video
                  key={activeStory.id}
                  src={activeStory.mediaUrl}
                  autoPlay
                  controls
                  playsInline
                  onEnded={() => {
                    if (activeStoryIndex < activeStoryGroup.stories.length - 1) handleMoveStory(1)
                    else setActiveStoryGroup(null)
                  }}
                  className="max-h-full max-w-full object-contain"
                />
              ) : activeStory.mediaUrl ? (
                <img
                  src={activeStory.mediaUrl}
                  alt={`Story shared by ${activeStory.author || 'a campus member'}`}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-700 via-purple-800 to-indigo-950 p-8">
                  <p className="whitespace-pre-wrap break-words text-center text-2xl font-semibold leading-relaxed">
                    {activeStory.content}
                  </p>
                </div>
              )}
            </div>
            {activeStory.mediaUrl && activeStory.content && (
              <p className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 via-black/50 to-transparent px-5 pb-6 pt-12 text-center text-base leading-relaxed">
                {activeStory.content}
              </p>
            )}
            {storyError && (
              <p role="alert" className="absolute bottom-1 left-2 z-20 text-xs text-red-300">{storyError}</p>
            )}
            <button
              type="button"
              disabled={activeStoryIndex === 0}
              onClick={() => handleMoveStory(-1)}
              aria-label="Previous story"
              className="absolute bottom-1/2 left-2 z-10 rounded-full bg-black/35 p-2 text-white hover:bg-black/60 disabled:invisible"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              disabled={activeStoryIndex === activeStoryGroup.stories.length - 1}
              onClick={() => handleMoveStory(1)}
              aria-label="Next story"
              className="absolute bottom-1/2 right-2 z-10 rounded-full bg-black/35 p-2 text-white hover:bg-black/60 disabled:invisible"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </article>
        </div>
      )}
      {commentsPost && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !commentsSubmitting) setCommentsPost(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="post-comments-title"
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
              <h2 id="post-comments-title" className="font-semibold">Comments</h2>
              <button
                type="button"
                onClick={() => setCommentsPost(null)}
                aria-label="Close comments"
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            {commentsPost.content && (
              <p className="border-b border-zinc-100 px-4 py-3 text-sm dark:border-zinc-800">
                <span className="mr-1 font-semibold">{commentsPost.author || 'Campus member'}</span>
                {commentsPost.content}
              </p>
            )}
            <div className="min-h-32 flex-1 space-y-4 overflow-y-auto p-4">
              {commentsLoading ? (
                <p className="text-sm text-zinc-500">Loading comments…</p>
              ) : (commentsByPost[commentsPost.id] || []).length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500">No comments yet. Be the first to comment.</p>
              ) : (
                <div className="space-y-4">
                  {(commentsByPost[commentsPost.id] || []).map((comment) => renderComment(comment))}
                </div>
              )}
            </div>
            <form onSubmit={handleAddComment} className="border-t border-zinc-100 p-3 dark:border-zinc-800">
              {commentsError && <p role="alert" className="mb-2 text-sm text-red-600">{commentsError}</p>}
              {commentReplyTarget && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-zinc-100 px-3 py-2 text-xs dark:bg-zinc-900">
                  <span>Replying to <strong>{commentReplyTarget.author || 'Campus member'}</strong></span>
                  <button
                    type="button"
                    onClick={() => setCommentReplyTarget(null)}
                    className="font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={commentDraft}
                  maxLength={2000}
                  onChange={(event) => setCommentDraft(event.target.value)}
                  placeholder={commentReplyTarget ? 'Write a reply…' : 'Add a comment…'}
                  aria-label={commentReplyTarget ? 'Write a reply' : 'Write a comment'}
                  disabled={commentsSubmitting}
                  className="min-h-11 min-w-0 flex-1 rounded-full bg-zinc-100 px-4 text-sm outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                />
                <button
                  type="submit"
                  disabled={commentsSubmitting || !commentDraft.trim()}
                  className="rounded-full px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-950/40"
                >
                  {commentsSubmitting ? 'Posting…' : 'Post'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {sharePostModal && (
        <div
          className="fixed inset-0 z-[78] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !shareSubmitting) setSharePostModal(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-post-title"
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
              <h2 id="share-post-title" className="font-semibold">Share with friends</h2>
              <button
                type="button"
                disabled={shareSubmitting}
                onClick={() => setSharePostModal(null)}
                aria-label="Close share dialog"
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <form onSubmit={handleSendPostShare} className="flex min-h-0 flex-1 flex-col">
              <div className="border-b border-zinc-100 p-3 dark:border-zinc-800">
                <label className="relative block">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    value={shareSearch}
                    onChange={(event) => setShareSearch(event.target.value)}
                    placeholder="Search friends"
                    aria-label="Search friends"
                    className="w-full rounded-xl bg-zinc-100 py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                  />
                </label>
              </div>
              <div className="min-h-32 flex-1 space-y-1 overflow-y-auto p-2">
                {shareLoading ? (
                  <p className="p-4 text-sm text-zinc-500">Loading friends…</p>
                ) : shareFriends.filter((friend) => friend.name.toLowerCase().includes(shareSearch.trim().toLowerCase())).length === 0 ? (
                  <p className="p-4 text-sm text-zinc-500">
                    {shareFriends.length ? 'No friends match your search.' : 'Add friends before sharing posts with them.'}
                  </p>
                ) : shareFriends
                  .filter((friend) => friend.name.toLowerCase().includes(shareSearch.trim().toLowerCase()))
                  .map((friend) => {
                    const selected = selectedShareFriendIds.includes(friend.userId)
                    return (
                      <label key={friend.userId} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900">
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!selected && selectedShareFriendIds.length >= 20}
                          onChange={() => setSelectedShareFriendIds((current) => (
                            selected
                              ? current.filter((id) => id !== friend.userId)
                              : [...current, friend.userId]
                          ))}
                          className="h-4 w-4 accent-rose-600"
                        />
                        <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-zinc-200 text-sm font-semibold dark:bg-zinc-800">
                          {getProfilePictureUrl(friend.avatarPath) ? (
                            <img src={getProfilePictureUrl(friend.avatarPath)} alt="" className="h-full w-full object-cover" />
                          ) : (friend.name || 'C').slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{friend.name}</span>
                        {selected && <Check className="h-4 w-4 text-rose-600" />}
                      </label>
                    )
                  })}
              </div>
              <div className="space-y-3 border-t border-zinc-100 p-3 dark:border-zinc-800">
                <textarea
                  value={shareMessage}
                  maxLength={500}
                  onChange={(event) => setShareMessage(event.target.value)}
                  rows={2}
                  placeholder="Add a message (optional)"
                  aria-label="Share message"
                  className="w-full resize-none rounded-xl bg-zinc-100 p-3 text-sm outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                />
                {shareError && <p role="alert" className="text-sm text-red-600">{shareError}</p>}
                <button
                  type="submit"
                  disabled={shareLoading || shareSubmitting || !selectedShareFriendIds.length}
                  className="w-full rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="mr-2 h-4 w-4" />
                  {shareSubmitting ? 'Sharing…' : `Share${selectedShareFriendIds.length ? ` · ${selectedShareFriendIds.length}` : ''}`}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {collectionPost && (
        <div
          className="fixed inset-0 z-[78] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !collectionSubmitting) setCollectionPost(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-post-title"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
              <h2 id="save-post-title" className="font-semibold">Save post</h2>
              <button type="button" onClick={() => setCollectionPost(null)} aria-label="Close saved collections" className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="space-y-2 p-3">
              <button
                type="button"
                disabled={collectionSubmitting}
                onClick={() => handleSavePostToCollection()}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-900"
              >
                <Bookmark className="h-5 w-5" /> All saved posts
              </button>
              {collectionLoading ? (
                <p className="px-3 py-2 text-sm text-zinc-500">Loading collections…</p>
              ) : collections.map((collection) => (
                <button
                  key={collection.id}
                  type="button"
                  disabled={collectionSubmitting}
                  onClick={() => handleSavePostToCollection(collection.id)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-900"
                >
                  <FolderHeart className="h-5 w-5" /> {collection.name}
                </button>
              ))}
            </div>
            <form onSubmit={handleCreateCollection} className="flex gap-2 border-t border-zinc-100 p-3 dark:border-zinc-800">
              <input
                value={newCollectionName}
                maxLength={60}
                onChange={(event) => setNewCollectionName(event.target.value)}
                placeholder="New collection"
                aria-label="New collection name"
                className="min-w-0 flex-1 rounded-xl bg-zinc-100 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
              />
              <button
                type="submit"
                disabled={collectionSubmitting || !newCollectionName.trim()}
                className="rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                Create
              </button>
            </form>
            {collectionError && <p role="alert" className="px-4 pb-3 text-sm text-red-600">{collectionError}</p>}
          </section>
        </div>
      )}
      {aboutAccount && (
        <div
          className="fixed inset-0 z-[78] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAboutAccount(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-account-title"
            className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-2xl dark:bg-zinc-950"
          >
            <span className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-zinc-200 text-xl font-semibold dark:bg-zinc-800">
              {getProfilePictureUrl(aboutAccount.avatarPath) ? (
                <img src={getProfilePictureUrl(aboutAccount.avatarPath)} alt="" className="h-full w-full object-cover" />
              ) : (aboutAccount.author || 'C').slice(0, 1).toUpperCase()}
            </span>
            <h2 id="about-account-title" className="mt-3 text-lg font-semibold">{aboutAccount.author || 'Campus member'}</h2>
            <p className="text-sm text-zinc-500">@{aboutAccount.username || 'campus_member'}</p>
            {aboutAccount.authorVerified && (
              <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                <CheckCircle2 className="h-4 w-4" /> Verified campus account
              </p>
            )}
            {aboutAccount.authorCollege && <p className="mt-3 text-sm">{aboutAccount.authorCollege}</p>}
            {aboutAccount.authorJoinedAt && (
              <p className="mt-2 text-xs text-zinc-500">
                Joined {new Date(aboutAccount.authorJoinedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </p>
            )}
            <button type="button" onClick={() => setAboutAccount(null)} className="mt-5 w-full rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800">
              Close
            </button>
          </section>
        </div>
      )}
      {reportingPost && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) setReportingPost(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-post-title"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-zinc-950"
          >
            <header className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 id="report-post-title" className="text-lg font-semibold">Report post</h2>
                <p className="mt-1 text-xs text-zinc-500">Reports are reviewed privately by campus moderators.</p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReportingPost(null)}
                aria-label="Close report dialog"
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-900"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <form onSubmit={handleSubmitReport} className="space-y-4">
              <label className="block space-y-2">
                <span className="text-sm font-medium">Why are you reporting this?</span>
                <select
                  value={reportReason}
                  disabled={submitting}
                  onChange={(event) => setReportReason(event.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <option value="spam">Spam</option>
                  <option value="harassment">Harassment or bullying</option>
                  <option value="hate">Hateful content</option>
                  <option value="violence">Violence or threats</option>
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="other">Something else</option>
                </select>
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">More details (optional)</span>
                <textarea
                  value={reportDetails}
                  maxLength={1000}
                  disabled={submitting}
                  onChange={(event) => setReportDetails(event.target.value)}
                  rows={3}
                  className="w-full resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900"
                />
              </label>
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {submitting ? 'Sending…' : 'Submit report'}
              </button>
            </form>
          </section>
        </div>
      )}
      </div>
      <FriendsPanel forceOpen={friendsDialogOpen} onClose={closeFriendsDialog} />
    </div>
  )
}

export default HomePage
