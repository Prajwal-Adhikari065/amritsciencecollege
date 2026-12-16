import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Hash,
  ImagePlus,
  MessageCircle,
  Search,
  Send,
  UsersRound,
  X,
} from 'lucide-react'
import {
  createGroupPost,
  createGroupPostChatMessage,
  getGroupPostChatMessageImage,
  getGroupPostChatMessages,
  getGroupPosts,
  getGroups,
} from '../services/campusApi'
import CommunityArtwork from '../components/CommunityArtwork'
import LoadingScreen from '../components/LoadingScreen'
import { supabase } from '../lib/supabase'

const MAX_GROUP_POST_IMAGES = 4
const MAX_GROUP_POST_IMAGE_SIZE = 5 * 1024 * 1024
const ALLOWED_GROUP_POST_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const DEFAULT_GROUP_COMPOSER = {
  postTypes: [{
    value: 'discussion',
    label: 'Discussion',
    titleLabel: 'Post title',
    titleRequired: true,
    bodyLabel: 'Write your post',
    fields: [],
    allowImages: false,
  }],
}
const getGroupComposer = (group) => (
  group.composer?.postTypes?.length ? group.composer : DEFAULT_GROUP_COMPOSER
)

const GroupComposer = ({ group, submitting, submitError, onSubmit }) => {
  const postTypes = getGroupComposer(group).postTypes
  const [selectedType, setSelectedType] = useState(postTypes[0])
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [fields, setFields] = useState({})
  const [isAnonymous, setIsAnonymous] = useState(Boolean(group.isAnonymous))
  const [media, setMedia] = useState([])
  const [composerError, setComposerError] = useState('')
  const previewUrls = React.useRef(new Set())

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
    previewUrls.current.clear()
  }, [])

  const clearMedia = () => {
    media.forEach(({ preview }) => {
      URL.revokeObjectURL(preview)
      previewUrls.current.delete(preview)
    })
    setMedia([])
  }

  const handleTypeChange = (event) => {
    const nextType = postTypes.find(({ value }) => value === event.target.value)
    if (!nextType) return
    setSelectedType(nextType)
    setTitle('')
    setContent('')
    setFields({})
    setComposerError('')
    if (!nextType.allowImages) clearMedia()
  }

  const handleFiles = (event) => {
    const selectedFiles = Array.from(event.target.files || [])
    event.target.value = ''
    if (media.length + selectedFiles.length > MAX_GROUP_POST_IMAGES) {
      setComposerError(`Choose no more than ${MAX_GROUP_POST_IMAGES} images.`)
      return
    }
    const invalidFile = selectedFiles.find((file) => (
      !ALLOWED_GROUP_POST_IMAGE_TYPES.has(file.type) || file.size > MAX_GROUP_POST_IMAGE_SIZE
    ))
    if (invalidFile) {
      setComposerError('Images must be JPG, PNG, or WebP and no larger than 5 MB each.')
      return
    }
    setComposerError('')
    const newMedia = selectedFiles.map((file) => {
      const preview = URL.createObjectURL(file)
      previewUrls.current.add(preview)
      return { file, preview }
    })
    setMedia((current) => [...current, ...newMedia])
  }

  const removeMedia = (preview) => {
    URL.revokeObjectURL(preview)
    previewUrls.current.delete(preview)
    setMedia((current) => current.filter((item) => item.preview !== preview))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!content.trim() || (selectedType.titleRequired && !title.trim())) return
    setComposerError('')
    const created = await onSubmit({
      type: selectedType.value,
      title: title.trim(),
      content: content.trim(),
      fields,
      isAnonymous,
    }, media.map(({ file }) => file))
    if (created) {
      setTitle('')
      setContent('')
      setFields({})
      clearMedia()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <MessageCircle className="h-4 w-4 text-rose-500" />
        Create a community post
      </div>
      {group.isAnonymous && (
        <p className="mb-3 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800 dark:bg-violet-950/40 dark:text-violet-300">
          Posts in this community are always anonymous.
        </p>
      )}
      {!group.isAnonymous && (
        <fieldset className="mb-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <legend className="px-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">Post visibility</legend>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input
                type="radio"
                name={`post-visibility-${group.slug}`}
                value="public"
                checked={!isAnonymous}
                onChange={() => setIsAnonymous(false)}
                className="accent-rose-600"
              />
              Publicly
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input
                type="radio"
                name={`post-visibility-${group.slug}`}
                value="anonymous"
                checked={isAnonymous}
                onChange={() => setIsAnonymous(true)}
                className="accent-rose-600"
              />
              Anonymously
            </label>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            {isAnonymous ? 'Your name will be hidden on this post.' : 'Your profile name will be visible to the community.'}
          </p>
        </fieldset>
      )}
      <label className="mb-3 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
        Post type
        <select
          value={selectedType.value}
          onChange={handleTypeChange}
          className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm font-normal text-zinc-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-rose-950"
        >
          {postTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
      </label>

      {selectedType.titleLabel && (
        <label className="mb-3 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
          {selectedType.titleLabel}
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            required={selectedType.titleRequired}
            placeholder={selectedType.titleLabel}
            className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm font-normal text-zinc-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-rose-950"
          />
        </label>
      )}

      {selectedType.fields.map((field) => (
        <label key={field.key} className="mb-3 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
          {field.label}
          {field.type === 'textarea' ? (
            <textarea
              value={fields[field.key] || ''}
              onChange={(event) => setFields((current) => ({ ...current, [field.key]: event.target.value }))}
              maxLength={field.maxLength}
              required={field.required}
              placeholder={field.placeholder}
              rows={3}
              className="mt-1.5 w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm font-normal text-zinc-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-rose-950"
            />
          ) : (
            <input
              type={field.type}
              value={fields[field.key] || ''}
              onChange={(event) => setFields((current) => ({ ...current, [field.key]: event.target.value }))}
              maxLength={field.maxLength}
              required={field.required}
              placeholder={field.placeholder}
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm font-normal text-zinc-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-rose-950"
            />
          )}
        </label>
      ))}

      <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
        {selectedType.bodyLabel}
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder={selectedType.bodyLabel}
          aria-label={selectedType.bodyLabel}
          required
          maxLength={5000}
          rows={4}
          className="mt-1.5 w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm font-normal leading-relaxed text-zinc-900 outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-rose-950"
        />
      </label>

      {selectedType.allowImages && (
        <div className="mt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 transition hover:border-rose-300 dark:border-zinc-700 dark:text-zinc-300">
            Add images
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFiles}
              className="sr-only"
              aria-label="Add images to post"
            />
          </label>
          <p className="mt-1 text-[11px] text-zinc-400">Up to 4 JPG, PNG, or WebP images, 5 MB each.</p>
          {media.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {media.map(({ file, preview }) => (
                <div key={preview} className="relative overflow-hidden rounded-lg">
                  <img src={preview} alt={`Preview: ${file.name}`} className="h-24 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeMedia(preview)}
                    aria-label={`Remove ${file.name}`}
                    className="absolute right-1 top-1 rounded-full bg-zinc-950/75 px-2 py-1 text-[10px] font-semibold text-white"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {composerError && <p role="alert" className="mt-2 text-xs text-red-600">{composerError}</p>}
      {submitError && <p role="alert" className="mt-2 text-xs text-red-600">{submitError}</p>}
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs tabular-nums text-zinc-400">{content.length}/5000</span>
        <button
          type="submit"
          disabled={!content.trim() || (selectedType.titleRequired && !title.trim()) || submitting}
          className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Posting…' : 'Post'}
        </button>
      </div>
    </form>
  )
}

const mergeChatMessages = (current, incoming) => {
  const messagesById = new Map(current.map((message) => [message.id, message]))
  incoming.forEach((message) => {
    messagesById.set(message.id, { ...messagesById.get(message.id), ...message })
  })
  return [...messagesById.values()].sort((first, second) => (
    new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime()
  ))
}

const GroupPostChat = ({ group, post }) => {
  const [messages, setMessages] = useState([])
  const [message, setMessage] = useState('')
  const [isAnonymous, setIsAnonymous] = useState(true)
  const [image, setImage] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [activeParticipants, setActiveParticipants] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const sentMessageIds = useRef(new Set())
  const messageEndRef = useRef(null)

  useEffect(() => {
    if (!imagePreview) return undefined
    return () => URL.revokeObjectURL(imagePreview)
  }, [imagePreview])

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    let active = true
    let channel
    const historyController = new AbortController()

    const updateParticipants = () => {
      if (active && channel) setActiveParticipants(Object.keys(channel.presenceState()).length)
    }

    const receiveMessage = (broadcast) => {
      const payload = broadcast.payload
      if (!active || payload?.postId !== post.id || !payload.id) return

      const incomingMessage = {
        id: payload.id,
        content: payload.content || '',
        imageUrl: '',
        createdAt: payload.createdAt,
        authorLabel: payload.authorLabel || 'Community member',
        isMine: sentMessageIds.current.has(payload.id),
      }
      setMessages((current) => mergeChatMessages(current, [incomingMessage]))
      if (payload.hasImage) {
        getGroupPostChatMessageImage(group.slug, post.id, payload.id, { signal: historyController.signal })
          .then(({ imageUrl }) => {
            if (active) {
              setMessages((current) => mergeChatMessages(current, [{
                ...incomingMessage,
                imageUrl,
                isMine: sentMessageIds.current.has(payload.id),
              }]))
            }
          })
          .catch((requestError) => {
            if (active && requestError.name !== 'AbortError') setError(requestError.message)
          })
      }
    }

    const startChat = async () => {
      if (!supabase) throw new Error('Live chat is unavailable because Supabase is not configured.')
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      if (!data.session) throw new Error('Sign in to join this chat.')
      await supabase.realtime.setAuth(data.session.access_token)
      if (!active) return

      channel = supabase.channel(`group-post-chat:${post.id}`, {
        config: {
          private: true,
          presence: { key: crypto.randomUUID() },
        },
      })
      channel
        .on('broadcast', { event: 'new-message' }, receiveMessage)
        .on('presence', { event: 'sync' }, updateParticipants)
        .on('presence', { event: 'join' }, updateParticipants)
        .on('presence', { event: 'leave' }, updateParticipants)
        .subscribe((status, statusError) => {
          if (!active) return
          if (status === 'SUBSCRIBED') {
            void (async () => {
              const trackStatus = await channel.track({ joinedAt: new Date().toISOString() })
              if (trackStatus !== 'ok') throw new Error('Could not join the live chat.')
              updateParticipants()

              const history = await getGroupPostChatMessages(group.slug, post.id, {
                signal: historyController.signal,
              })
              if (!active) return
              setMessages((current) => mergeChatMessages(current, history))
              setIsLoading(false)
              setError('')
            })().catch((requestError) => {
              if (active && requestError.name !== 'AbortError') {
                setError(requestError.message)
                setIsLoading(false)
              }
            })
          } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
            setError(statusError?.message || 'Live chat connection was interrupted.')
            setIsLoading(false)
          }
        })
    }

    startChat().catch((requestError) => {
      if (active) {
        setError(requestError.message)
        setIsLoading(false)
      }
    })

    return () => {
      active = false
      historyController.abort()
      if (channel && supabase) {
        supabase.removeChannel(channel).then((status) => {
          if (status !== 'ok') console.error('Unable to leave community post chat cleanly', status)
        }).catch((removeError) => {
          console.error('Unable to leave community post chat cleanly', removeError)
        })
      }
    }
  }, [group.slug, post.id])

  const clearImage = () => {
    setImage(null)
    setImagePreview('')
  }

  const handleImageChange = (event) => {
    const selectedImage = event.target.files?.[0]
    event.target.value = ''
    if (!selectedImage) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selectedImage.type) || selectedImage.size > MAX_GROUP_POST_IMAGE_SIZE) {
      setError('Chat images must be JPG, PNG, or WebP and no larger than 5 MB.')
      return
    }
    setError('')
    setImage(selectedImage)
    setImagePreview(URL.createObjectURL(selectedImage))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const content = message.trim()
    if ((!content && !image) || content.length > 2000) return

    setIsSubmitting(true)
    setError('')
    try {
      const sentMessage = await createGroupPostChatMessage(group.slug, post.id, {
        content,
        isAnonymous,
        image,
      })
      sentMessageIds.current.add(sentMessage.id)
      setMessages((current) => mergeChatMessages(current, [sentMessage]))
      setMessage('')
      clearImage()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section
      id={`chat-${post.id}`}
      aria-label={`Chat for ${post.title || 'community post'}`}
      className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">Post chat</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {activeParticipants} active {activeParticipants === 1 ? 'participant' : 'participants'}
          </p>
        </div>
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
        className="max-h-80 min-h-20 space-y-3 overflow-y-auto rounded-lg bg-white p-3 dark:bg-zinc-950"
      >
        {isLoading ? (
          <p className="py-4 text-center text-xs text-zinc-500">Loading chat…</p>
        ) : messages.length === 0 ? (
          <p className="py-4 text-center text-xs text-zinc-500">No messages yet. Start the conversation.</p>
        ) : messages.map((item) => (
          <article key={item.id} className={`max-w-[90%] rounded-xl border px-3 py-2 ${item.isMine ? 'ml-auto border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30' : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'}`}>
            <div className="mb-1 flex items-center gap-2 text-[10px] text-zinc-500">
              <span className="font-semibold">
                {item.isMine ? `You · ${item.authorLabel}` : item.authorLabel}
              </span>
              {item.createdAt && (
                <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
              )}
            </div>
            {item.content && (
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-zinc-800 dark:text-zinc-200">
                {item.content}
              </p>
            )}
            {item.imageUrl && (
              <a href={item.imageUrl} target="_blank" rel="noreferrer" className="mt-2 block overflow-hidden rounded-lg">
                <img src={item.imageUrl} alt="Chat attachment" className="max-h-64 max-w-full object-contain" loading="lazy" />
              </a>
            )}
          </article>
        ))}
        <div ref={messageEndRef} />
      </div>

      {imagePreview && (
        <div className="relative mt-3 w-fit overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700">
          <img src={imagePreview} alt={`Preview: ${image?.name || 'chat image'}`} className="max-h-28 max-w-48 object-cover" />
          <button
            type="button"
            onClick={clearImage}
            aria-label="Remove chat image"
            className="absolute right-1 top-1 rounded-full bg-zinc-950/75 p-1 text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}

      <fieldset className="mt-4 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
        <legend className="px-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
          Send this message as
        </legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input
              type="radio"
              name={`chat-visibility-${post.id}`}
              value="anonymous"
              checked={isAnonymous}
              onChange={() => setIsAnonymous(true)}
              className="accent-rose-600"
            />
            Anonymously
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input
              type="radio"
              name={`chat-visibility-${post.id}`}
              value="public"
              checked={!isAnonymous}
              onChange={() => setIsAnonymous(false)}
              className="accent-rose-600"
            />
            Publicly (show my name)
          </label>
        </div>
        <p className="mt-2 text-xs leading-5 text-zinc-500">
          Anonymous messages use a consistent participant number. Both options are visible to everyone in this chat.
        </p>
      </fieldset>

      <form onSubmit={handleSubmit} className="mt-3 flex items-end gap-2">
        <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 transition hover:border-rose-300 hover:text-rose-600 dark:border-zinc-700 dark:text-zinc-300">
          <ImagePlus className="h-4 w-4" />
          <span className="sr-only">Add chat image</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
            className="sr-only"
            aria-label="Add chat image"
          />
        </label>
        <label className="sr-only" htmlFor={`chat-message-${post.id}`}>Write a chat message</label>
        <textarea
          id={`chat-message-${post.id}`}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Write a message…"
          maxLength={2000}
          rows={2}
          className="min-w-0 flex-1 resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-800 dark:bg-zinc-950 dark:focus:ring-rose-950"
        />
        <button
          type="submit"
          disabled={(!message.trim() && !image) || isSubmitting || isLoading}
          aria-label="Send chat message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
      <p className="mt-1 text-right text-[10px] text-zinc-400">Up to 2000 characters · JPG, PNG, or WebP up to 5 MB</p>
    </section>
  )
}

const GroupPostChatToggle = ({ group, post }) => {
  return (
    <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
      <Link
        to={`/groups/${encodeURIComponent(group.slug)}/posts/${encodeURIComponent(post.id)}/chat`}
        className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-100 hover:text-rose-600 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-rose-400"
      >
        <MessageCircle className="h-4 w-4" />
        Open Chat
      </Link>
    </div>
  )
}

const GroupPostChatPage = ({ group, post }) => (
  <div className="mx-auto max-w-3xl space-y-4">
    <Link
      to={`/groups/${encodeURIComponent(group.slug)}`}
      className="inline-flex items-center gap-2 text-sm font-medium text-rose-600 transition hover:text-rose-700 dark:text-rose-400"
    >
      <ArrowLeft className="h-4 w-4" />
      Back to {group.name}
    </Link>
    <header className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
          <MessageCircle className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Chat in {group.name}
          </p>
          <h1 className="mt-1 break-words text-xl font-bold">
            {post.title || post.type || 'Community post'}
          </h1>
        </div>
      </div>
      <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        {post.content}
      </p>
    </header>
    <GroupPostChat group={group} post={post} />
  </div>
)

const GroupsPage = () => {
  const { slug, postId } = useParams()
  const [groups, setGroups] = useState([])
  const [posts, setPosts] = useState([])
  const [loadedGroupSlug, setLoadedGroupSlug] = useState('')
  const [query, setQuery] = useState('')
  const [groupsLoading, setGroupsLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [showComposer, setShowComposer] = useState(false)
  const [error, setError] = useState('')
  const composerTriggerRef = useRef(null)
  const composerCloseButtonRef = useRef(null)
  const activeGroup = groups.find((group) => group.slug === slug)
  const activeComposer = activeGroup ? getGroupComposer(activeGroup) : null
  const postsLoading = Boolean(slug) && loadedGroupSlug !== slug
  const filteredGroups = useMemo(() => {
    const searchTerm = query.trim().toLocaleLowerCase()
    if (!searchTerm) return groups
    return groups.filter((group) => (
      `${group.name} ${group.description}`.toLocaleLowerCase().includes(searchTerm)
    ))
  }, [groups, query])

  useEffect(() => {
    const controller = new AbortController()

    getGroups({ signal: controller.signal })
      .then(setGroups)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => setGroupsLoading(false))

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!slug) return undefined

    const controller = new AbortController()

    getGroupPosts(slug, { signal: controller.signal })
      .then((groupPosts) => {
        setPosts(groupPosts)
        setLoadedGroupSlug(slug)
        setError('')
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setError(requestError.message)
          setLoadedGroupSlug(slug)
        }
      })

    return () => controller.abort()
  }, [slug])

  useEffect(() => {
    if (!showComposer) return undefined

    const previousOverflow = document.body.style.overflow
    const composerTrigger = composerTriggerRef.current
    const focusFrame = window.requestAnimationFrame(() => composerCloseButtonRef.current?.focus())
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) setShowComposer(false)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      if (composerTrigger?.isConnected) composerTrigger.focus()
    }
  }, [showComposer, submitting])

  const handleSubmit = async (postData, media) => {
    if (!slug) return false
    setSubmitting(true)
    setError('')
    try {
      const post = await createGroupPost(slug, { ...postData, media })
      setPosts((current) => [post, ...current])
      setShowComposer(false)
      return true
    } catch (requestError) {
      setError(requestError.message)
      return false
    } finally {
      setSubmitting(false)
    }
  }

  if (groupsLoading || postsLoading) return <LoadingScreen />

  if (!slug) {
    return (
      <div className="space-y-7">
        <header className="rounded-3xl bg-gradient-to-br from-rose-600 to-fuchsia-700 px-6 py-8 text-white shadow-sm sm:px-8">
          <div className="flex items-center gap-2 text-sm font-medium text-white/80">
            <UsersRound className="h-4 w-4" />
            Campus communities
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Find your people.</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/85">
            Explore conversations, share ideas, and connect with students around campus.
          </p>
        </header>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Explore communities</h2>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                {groups.length} campus communities
              </p>
            </div>
            <label className="relative block w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search communities"
                aria-label="Search communities"
                className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-800 dark:bg-zinc-950 dark:focus:ring-rose-950"
              />
            </label>
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          {filteredGroups.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
              No communities match your search.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredGroups.map((group) => (
                <Link
                  key={group.slug}
                  to={`/groups/${group.slug}`}
                  className="group flex min-h-48 flex-col rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-200 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-rose-900"
                >
                  <CommunityArtwork group={group} className="mb-4 h-28 w-full" />
                  {group.isAnonymous && (
                    <span className="w-fit rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">
                      Anonymous
                    </span>
                  )}
                  <h3 className="mt-4 font-semibold text-zinc-900 dark:text-zinc-100">{group.name}</h3>
                  <p className="mt-1 line-clamp-3 text-sm leading-5 text-zinc-500 dark:text-zinc-400">
                    {group.description}
                  </p>
                  <span className="mt-auto flex items-center gap-1 pt-4 text-sm font-semibold text-rose-600 transition group-hover:gap-2 dark:text-rose-400">
                    Open community <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    )
  }

  if (!activeGroup) {
    return (
      <div className="space-y-4">
        <Link to="/groups" className="inline-flex items-center gap-2 text-sm font-medium text-rose-600 hover:text-rose-700">
          <ArrowLeft className="h-4 w-4" /> All communities
        </Link>
        <p role="alert" className="rounded-2xl bg-white p-6 text-sm text-zinc-600 shadow-sm dark:bg-zinc-950 dark:text-zinc-300">
          {error || 'This community is not available.'}
        </p>
      </div>
    )
  }

  if (postId) {
    const chatPost = posts.find((post) => post.id === postId)
    if (!chatPost) {
      return (
        <div className="space-y-4">
          <Link
            to={`/groups/${encodeURIComponent(activeGroup.slug)}`}
            className="inline-flex items-center gap-2 text-sm font-medium text-rose-600 hover:text-rose-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to {activeGroup.name}
          </Link>
          <p role="alert" className="rounded-2xl bg-white p-6 text-sm text-zinc-600 shadow-sm dark:bg-zinc-950 dark:text-zinc-300">
            {error || 'This community post is not available.'}
          </p>
        </div>
      )
    }
    return <GroupPostChatPage group={activeGroup} post={chatPost} />
  }

  return (
    <div className="space-y-5">
      <Link to="/groups" className="inline-flex items-center gap-2 text-sm font-medium text-rose-600 transition hover:text-rose-700 dark:text-rose-400">
        <ArrowLeft className="h-4 w-4" />
        All communities
      </Link>

      <header className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <CommunityArtwork group={activeGroup} className="h-36 w-full rounded-none sm:h-44" />
        <div className="px-5 pb-5 sm:px-7">
          <div className="-mt-8 flex items-end gap-3">
            <span className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white bg-rose-50 text-rose-600 shadow-sm dark:border-zinc-950 dark:bg-rose-950 dark:text-rose-300">
              <Hash className="h-7 w-7" />
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-2 pb-1">
              <h1 className="text-2xl font-bold">{activeGroup.name}</h1>
              {activeGroup.isAnonymous && (
                <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">
                  Anonymous community
                </span>
              )}
            </div>
          </div>
          <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{activeGroup.description}</p>
          <p className="mt-2 text-xs font-medium text-zinc-400">r/{activeGroup.slug}</p>
        </div>
      </header>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {showComposer && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/60 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) setShowComposer(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`create-post-title-${activeGroup.slug}`}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-3 shadow-2xl dark:bg-zinc-950 sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <h2 id={`create-post-title-${activeGroup.slug}`} className="font-bold">
                Create a post in {activeGroup.name}
              </h2>
              <button
                ref={composerCloseButtonRef}
                type="button"
                onClick={() => setShowComposer(false)}
                disabled={submitting}
                aria-label="Close post composer"
                className="rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <GroupComposer
              key={activeGroup.slug}
              group={activeGroup}
              submitting={submitting}
              submitError={error}
              onSubmit={handleSubmit}
            />
          </section>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <section className="min-w-0 space-y-3">
          <div className="flex items-center justify-between px-1 py-2">
            <h2 className="text-sm font-bold">Community posts</h2>
            <div className="flex items-center gap-3">
              <span className="text-xs text-zinc-500">{posts.length} {posts.length === 1 ? 'post' : 'posts'}</span>
              <button
                ref={composerTriggerRef}
                type="button"
                onClick={() => {
                  setError('')
                  setShowComposer(true)
                }}
                className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
              >
                Create post
              </button>
            </div>
          </div>
          {posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-700 dark:bg-zinc-950">
              <MessageCircle className="mx-auto h-8 w-8 text-zinc-300 dark:text-zinc-700" />
              <p className="mt-3 font-semibold">Be the first to start a conversation</p>
              <p className="mt-1 text-sm text-zinc-500">Share a question, thought, or useful update.</p>
            </div>
          ) : (
            posts.map((post) => {
              const postType = activeComposer.postTypes.find(({ value }) => value === post.type)
              const postFields = postType?.fields.filter(({ key }) => post.fields?.[key]) || []
              return (
                <article key={post.id} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-5">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {post.isAnonymous ? <Hash className="h-3.5 w-3.5" /> : <UsersRound className="h-3.5 w-3.5" />}
                    </span>
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      {post.isAnonymous ? 'Anonymous' : post.author || 'Group member'}
                    </span>
                    {post.createdAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleString()}</time>
                      </>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      {postType?.label || post.type || 'Discussion'}
                    </span>
                    {post.title && <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{post.title}</h3>}
                  </div>
                  {postFields.length > 0 && (
                    <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                      {postFields.map((field) => (
                        <div key={field.key} className="min-w-0 rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-900">
                          <dt className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">{field.label}</dt>
                          <dd className={`mt-1 break-words text-xs text-zinc-700 dark:text-zinc-300 ${field.type === 'textarea' ? 'whitespace-pre-wrap font-mono' : ''}`}>
                            {field.type === 'url' ? (
                              <a href={post.fields[field.key]} target="_blank" rel="noreferrer" className="text-rose-600 underline dark:text-rose-400">
                                {post.fields[field.key]}
                              </a>
                            ) : post.fields[field.key]}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-zinc-800 dark:text-zinc-200">
                    {post.content}
                  </p>
                  {post.mediaItems?.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {post.mediaItems.map((item) => (
                        <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-xl">
                          <img src={item.url} alt={`${activeGroup.name} post attachment`} className="max-h-72 w-full object-cover" loading="lazy" />
                        </a>
                      ))}
                    </div>
                  )}
                  <GroupPostChatToggle group={activeGroup} post={post} />
                </article>
              )
            })
          )}
        </section>

        <aside className="space-y-3 lg:sticky lg:top-6">
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="font-bold">About community</h2>
            <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{activeGroup.description}</p>
            <div className="my-4 border-t border-zinc-100 dark:border-zinc-800" />
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Community rules</p>
            <ul className="mt-2 space-y-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
              <li>Keep conversations respectful and relevant.</li>
              <li>Don’t share private or identifying information.</li>
              {activeGroup.isAnonymous && <li>Posts are anonymous to other students.</li>}
            </ul>
          </section>
          <Link
            to="/groups"
            className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 text-sm font-semibold text-zinc-700 shadow-sm transition hover:border-rose-200 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
          >
            Browse communities
            <ArrowRight className="h-4 w-4 text-rose-500" />
          </Link>
        </aside>
      </div>
    </div>
  )
}

export default GroupsPage
