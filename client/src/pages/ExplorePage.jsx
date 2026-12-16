import React, { useEffect, useState } from 'react'
import { Clapperboard, Heart, ImageOff, Layers, Shuffle } from 'lucide-react'
import {
  createExploreItem,
  getExploreItems,
  getPosts,
} from '../services/campusApi'
import LoadingScreen from '../components/LoadingScreen'

const shufflePosts = (items) => {
  const shuffled = [...items]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

const ExplorePage = () => {
  const [posts, setPosts] = useState([])
  const [items, setItems] = useState([])
  const [postsLoading, setPostsLoading] = useState(true)
  const [itemsLoading, setItemsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('for-you')
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    getPosts({ signal: controller.signal })
      .then((loadedPosts) => setPosts(shufflePosts(loadedPosts)))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => setPostsLoading(false))

    getExploreItems({ signal: controller.signal })
      .then(setItems)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => setItemsLoading(false))

    return () => controller.abort()
  }, [])

  const handleAddItem = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const title = String(formData.get('title') || '').trim()
    const description = String(formData.get('description') || '').trim()
    if (!title || !description) return

    setError('')
    try {
      const item = await createExploreItem({ title, description })
      setItems((current) => [item, ...current])
      form.reset()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const handleShuffle = () => setPosts((current) => shufflePosts(current))

  if (postsLoading || itemsLoading) return <LoadingScreen />

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Explore</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Discover what's happening around campus.</p>
        </div>
        {activeTab === 'for-you' && posts.length > 1 && (
          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-medium shadow-sm transition hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-800"
          >
            <Shuffle className="h-4 w-4" />
            Shuffle
          </button>
        )}
      </header>

      <div role="tablist" aria-label="Explore content" className="flex gap-2">
        {[
          ['for-you', 'For you'],
          ['resources', 'Resources'],
        ].map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              activeTab === tab
                ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                : 'bg-white text-zinc-600 shadow-sm hover:bg-zinc-100 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {activeTab === 'for-you' ? (
        postsLoading ? (
          <p className="text-sm text-zinc-500">Finding campus posts…</p>
        ) : posts.length === 0 ? (
          <p className="rounded-2xl bg-white p-8 text-center text-sm text-zinc-500 shadow-sm dark:bg-zinc-950">
            No campus posts to explore yet.
          </p>
        ) : (
          <section aria-label="Random campus posts" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {posts.map((post, index) => (
              <ExplorePostCard key={post.id} post={post} index={index} />
            ))}
          </section>
        )
      ) : (
        <div className="space-y-5">
          <form onSubmit={handleAddItem} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-950">
            <h2 className="font-semibold">Add a campus resource</h2>
            <input name="title" required placeholder="Title" className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900" />
            <textarea name="description" required placeholder="Description" className="h-20 w-full resize-none rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900" />
            <div className="flex justify-end">
              <button type="submit" className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-600">Add resource</button>
            </div>
          </form>
          {itemsLoading ? (
            <p className="text-sm text-zinc-500">Loading campus resources…</p>
          ) : items.length === 0 ? (
            <p className="rounded-2xl bg-white p-8 text-center text-sm text-zinc-500 shadow-sm dark:bg-zinc-950">No campus resources available yet.</p>
          ) : (
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {items.map((item) => (
                <article key={item.id} className="rounded-2xl bg-white p-6 shadow-sm dark:bg-zinc-950">
                  <h2 className="text-lg font-semibold">{item.title}</h2>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{item.description}</p>
                </article>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  )
}

const ExplorePostCard = ({ post, index }) => {
  const [mediaFailed, setMediaFailed] = useState(false)
  const mediaItems = post.mediaItems?.length
    ? post.mediaItems
    : post.mediaUrl
      ? [{ mediaUrl: post.mediaUrl, mediaType: post.mediaType || '' }]
      : []
  const firstItem = mediaItems[0]
  const media = firstItem?.mediaUrl
    ? firstItem
    : post.mediaUrl
      ? { ...firstItem, mediaUrl: post.mediaUrl, mediaType: post.mediaType || firstItem?.mediaType || '' }
      : firstItem
  const isVideo = Boolean(media?.mediaType?.startsWith('video/'))
  const fallbackColors = [
    'from-sky-200 to-teal-100 dark:from-sky-950 dark:to-teal-950',
    'from-fuchsia-200 to-rose-100 dark:from-fuchsia-950 dark:to-rose-950',
    'from-amber-200 to-orange-100 dark:from-amber-950 dark:to-orange-950',
  ]

  return (
    <article className="group relative aspect-square min-w-0 overflow-hidden rounded-xl bg-zinc-100 shadow-sm dark:bg-zinc-900">
      {media?.mediaUrl && !mediaFailed ? (
        isVideo ? (
          <video
            src={media.mediaUrl}
            muted
            playsInline
            controls
            preload="metadata"
            aria-label={`Video posted by ${post.author || 'a campus member'}`}
            onError={() => setMediaFailed(true)}
            className="absolute inset-0 h-full w-full bg-black object-cover"
          />
        ) : (
          <img
            src={media.mediaUrl}
            alt={post.content || post.description
              ? `Post image: ${post.content || post.description}`
              : `Post by ${post.author || 'a campus member'}`}
            loading="lazy"
            onError={() => setMediaFailed(true)}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )
      ) : (
        <div
          className={`absolute inset-0 bg-gradient-to-br ${
            mediaFailed
              ? 'from-zinc-200 to-zinc-100 dark:from-zinc-800 dark:to-zinc-900'
              : fallbackColors[index % fallbackColors.length]
          }`}
          aria-label={mediaFailed ? 'Post image could not be loaded' : undefined}
        />
      )}
      {mediaItems.length > 1 && (
        <Layers className="absolute right-2 top-2 z-10 h-5 w-5 text-white drop-shadow [filter:drop-shadow(0_1px_3px_rgba(0,0,0,0.8))]" aria-label="Multiple photos" />
      )}
      {isVideo && (
        <Clapperboard className="pointer-events-none absolute right-2 top-2 z-10 h-5 w-5 text-white drop-shadow" aria-label="Video post" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/80" />
      {mediaFailed && (
        <span className="absolute left-3 top-14 z-10 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[11px] text-white">
          <ImageOff className="h-3.5 w-3.5" />
          Image unavailable
        </span>
      )}
      <header className="absolute inset-x-0 top-0 flex min-w-0 items-center gap-2 p-3 text-white">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/25 text-xs font-semibold backdrop-blur">
          {(post.author || '?').slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold drop-shadow">{post.author || 'Campus member'}</h2>
          <p className="truncate text-xs text-white/80">{post.role || 'Campus post'}</p>
        </div>
      </header>
      <div className="absolute inset-x-0 bottom-0 p-3 text-white">
        {post.content && (
          <p className="line-clamp-4 break-words text-sm leading-snug drop-shadow">{post.content}</p>
        )}
        {post.description && (
          <p className="mt-1 line-clamp-2 break-words text-xs leading-snug drop-shadow">
            <span className="font-semibold">Description: </span>{post.description}
          </p>
        )}
        {!post.content && !post.description && mediaFailed && (
          <p className="text-sm leading-snug drop-shadow">This post image could not be loaded.</p>
        )}
        <footer className="mt-2 flex items-center justify-between gap-2 text-xs text-white/85">
          <span className="truncate">
            {post.createdAt && new Date(post.createdAt).toLocaleDateString()}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <Heart className="h-3.5 w-3.5 text-rose-300" />
            {post.likes}
          </span>
        </footer>
      </div>
    </article>
  )
}

export default ExplorePage
