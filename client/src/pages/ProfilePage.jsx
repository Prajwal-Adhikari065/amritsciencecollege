import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BadgeCheck,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Grid3X3,
  Heart,
  MessageCircle,
  Plus,
  Send,
  Settings,
  UserRound,
  X,
} from 'lucide-react'
import useProfileData from '../hooks/useProfileData'
import { getProfileConnections, getSavedPosts, getStories } from '../services/campusApi'
import { supabase } from '../lib/supabase'

const TABS = [
  { id: 'posts', label: 'Posts', icon: Grid3X3 },
  { id: 'reels', label: 'Reels', icon: Clapperboard },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'tagged', label: 'Tagged', icon: UserRound },
]
const EMPTY_POSTS = []
const PROFILE_ROLE_PRIORITY = ['admin', 'staff', 'student']

const getMediaItems = (post) => {
  if (post.mediaItems?.length) return post.mediaItems
  if (post.mediaUrl) {
    return [{ mediaUrl: post.mediaUrl, mediaType: post.mediaType || '' }]
  }
  return []
}

const getAvatarUrl = (avatarPath) => (
  avatarPath && supabase
    ? supabase.storage.from('profile-pictures').getPublicUrl(avatarPath).data.publicUrl
    : ''
)

const getInitials = (name = '') => name
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0])
  .join('')
  .toUpperCase() || 'U'

const formatCount = (value = 0) => new Intl.NumberFormat(undefined, {
  notation: value >= 10000 ? 'compact' : 'standard',
  maximumFractionDigits: 1,
}).format(value)

const ProfileAvatar = ({ name, avatarUrl, className = '', hasStory = false }) => (
  <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full p-[2px] ${
    hasStory
      ? 'bg-gradient-to-br from-rose-400 via-fuchsia-500 to-amber-400'
      : 'bg-zinc-200 dark:bg-zinc-700'
  } ${className}`}>
    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white dark:bg-zinc-950">
      {avatarUrl ? (
        <img src={avatarUrl} alt={`${name || 'Profile'} avatar`} className="h-full w-full rounded-full object-cover" />
      ) : (
        <span className="font-semibold text-zinc-600 dark:text-zinc-300">{getInitials(name)}</span>
      )}
    </div>
  </div>
)

const ProfilePage = () => {
  const {
    profile,
    avatarUrl,
    loading: profileLoading,
    postsLoading,
    error,
  } = useProfileData({ includePosts: true })
  const [savedPosts, setSavedPosts] = useState([])
  const [stories, setStories] = useState([])
  const [savedError, setSavedError] = useState('')
  const [storiesError, setStoriesError] = useState('')
  const [activeTab, setActiveTab] = useState('posts')
  const [connectionType, setConnectionType] = useState('')
  const [connections, setConnections] = useState([])
  const [connectionSearch, setConnectionSearch] = useState('')
  const [connectionsLoading, setConnectionsLoading] = useState(false)
  const [connectionsError, setConnectionsError] = useState('')
  const [activeStoryIndex, setActiveStoryIndex] = useState(-1)
  const [shareMessage, setShareMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const savedPostsRequest = getSavedPosts({ signal: controller.signal })
      .then((loadedSavedPosts) => {
        if (active) setSavedPosts(loadedSavedPosts)
      })
      .catch((requestError) => {
        if (active && requestError.name !== 'AbortError') setSavedError(requestError.message)
      })
    const storiesRequest = getStories({ signal: controller.signal })
      .then((loadedStories) => {
        const now = Date.now()
        if (active) {
          setStories(loadedStories.filter((story) => (
            story.isOwner && new Date(story.expiresAt).getTime() > now
          )))
        }
      })
      .catch((requestError) => {
        if (active && requestError.name !== 'AbortError') setStoriesError(requestError.message)
      })

    Promise.all([savedPostsRequest, storiesRequest])

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  useEffect(() => {
    if (!connectionType) return undefined

    const controller = new AbortController()
    getProfileConnections(connectionType, { signal: controller.signal })
      .then(setConnections)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setConnectionsError(requestError.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setConnectionsLoading(false)
      })

    return () => controller.abort()
  }, [connectionType])

  const posts = profile?.posts || EMPTY_POSTS
  const profileRoles = Array.isArray(profile?.roles) ? profile.roles : []
  const profileRole = PROFILE_ROLE_PRIORITY.find((role) => profileRoles.includes(role))
    || (profileRoles.includes('verification_reviewer') ? 'student' : '')
  const reels = useMemo(() => posts.filter((post) => (
    getMediaItems(post).some((item) => item.mediaType?.startsWith('video/'))
  )), [posts])
  const activeStories = stories
  const connectionCountsAvailable = profile?.connectionCountsAvailable !== false
  const visiblePosts = activeTab === 'saved'
    ? savedPosts
    : activeTab === 'reels'
      ? reels
      : activeTab === 'tagged'
        ? []
        : posts
  const currentStory = activeStories[activeStoryIndex]

  if (profileLoading) {
    return (
      <div className="space-y-5" role="status" aria-label="Loading profile">
        <div className="h-28 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-900" />
        <div className="h-10 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />
      </div>
    )
  }

  const handleOpenConnections = (type) => {
    setConnections([])
    setConnectionSearch('')
    setConnectionsError('')
    setConnectionType(type)
    setConnectionsLoading(true)
  }

  const handleShare = async () => {
    const handle = profile?.username ? `@${profile.username}` : profile?.name || 'Campus member'
    const text = `${handle} on Amrit Science Campus`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Campus profile', text })
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setShareMessage('Profile name copied. Friends can find you by searching it.')
      } else {
        throw new Error('Sharing is not available in this browser.')
      }
    } catch (shareError) {
      if (shareError.name !== 'AbortError') setShareMessage(shareError.message)
    }
  }

  const changeStory = (direction) => {
    setActiveStoryIndex((index) => Math.max(
      0,
      Math.min(activeStories.length - 1, index + direction)
    ))
  }

  const normalizedSearch = connectionSearch.trim().toLowerCase()
  const filteredConnections = connections.filter((account) => (
    `${account.name} ${account.username} ${account.college}`.toLowerCase().includes(normalizedSearch)
  ))

  return (
    <main className="mx-auto w-full max-w-[520px] pb-10 text-zinc-900 dark:text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-lg font-bold">{profile?.username || 'Your profile'}</h1>
          {profileRole && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                profileRole === 'admin'
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                  : profileRole === 'staff'
                    ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                    : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
              }`}
            >
              {profileRole}
            </span>
          )}
          {profile?.verificationStatus === 'verified' && (
            <BadgeCheck aria-label="Verified account" className="h-5 w-5 shrink-0 fill-sky-500 text-white" />
          )}
        </div>
        <div className="flex items-center gap-1">
          <Link
            to="/"
            aria-label="Go to home feed to create a post or story"
            className="rounded-full p-2 transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <Plus className="h-6 w-6" />
          </Link>
          <Link
            to="/settings"
            aria-label="Profile settings"
            className="rounded-full p-2 transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <Settings className="h-5 w-5" />
          </Link>
        </div>
      </header>

      {error && (
        <div role="alert" className="mx-4 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}
      {storiesError && (
        <p role="status" className="mx-4 mt-3 text-xs text-zinc-500 dark:text-zinc-400">
          Active stories could not be loaded: {storiesError}
        </p>
      )}

      <section className="px-4 pb-5 pt-5">
        <div className="flex items-center gap-5 sm:gap-10">
          <button
            type="button"
            aria-label={activeStories.length ? 'View your active stories' : 'Profile picture'}
            onClick={() => activeStories.length && setActiveStoryIndex(0)}
            className={`rounded-full ${activeStories.length ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <ProfileAvatar
              name={profile?.name}
              avatarUrl={avatarUrl}
              hasStory={activeStories.length > 0}
              className="h-[86px] w-[86px] sm:h-24 sm:w-24"
            />
          </button>
          <div className="grid flex-1 grid-cols-3 text-center">
            <div>
              <p className="text-lg font-bold">{formatCount(posts.length)}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">posts</p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenConnections('followers')}
              disabled={!connectionCountsAvailable}
              title={connectionCountsAvailable ? 'View followers' : 'Follower counts are unavailable'}
              className="rounded-lg py-1 hover:bg-zinc-100 disabled:cursor-not-allowed dark:hover:bg-zinc-900"
            >
              <p className="text-lg font-bold">{connectionCountsAvailable ? formatCount(profile?.followersCount) : '—'}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">followers</p>
            </button>
            <button
              type="button"
              onClick={() => handleOpenConnections('following')}
              disabled={!connectionCountsAvailable}
              title={connectionCountsAvailable ? 'View following' : 'Following counts are unavailable'}
              className="rounded-lg py-1 hover:bg-zinc-100 disabled:cursor-not-allowed dark:hover:bg-zinc-900"
            >
              <p className="text-lg font-bold">{connectionCountsAvailable ? formatCount(profile?.followingCount) : '—'}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">following</p>
            </button>
          </div>
        </div>
        {!connectionCountsAvailable && (
          <p role="status" className="mt-2 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Follower counts are currently unavailable.
          </p>
        )}

        <div className="mt-4">
          <h2 className="flex items-center gap-1 text-sm font-bold">
            {profile?.name || 'Campus member'}
            {profile?.verificationStatus === 'verified' && (
              <BadgeCheck aria-label="Verified account" className="h-4 w-4 fill-sky-500 text-white" />
            )}
          </h2>
          {profile?.program && <p className="text-sm text-zinc-500 dark:text-zinc-400">{profile.program}</p>}
          {profile?.bio && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{profile.bio}</p>}
          {profile?.college && <p className="mt-1 text-sm font-medium text-sky-700 dark:text-sky-300">{profile.college}</p>}
          {profile?.joinedAt && (
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Joined {new Date(profile.joinedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </p>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <Link
            to="/settings"
            className="rounded-lg bg-zinc-100 px-2 py-2 text-center text-xs font-semibold transition hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 sm:text-sm"
          >
            Edit profile
          </Link>
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share profile"
            title="Share profile"
            className="flex items-center justify-center rounded-lg bg-zinc-100 px-2 py-2 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
          <Link
            to="/?friends=1"
            className="rounded-lg bg-zinc-100 px-2 py-2 text-center text-xs font-semibold transition hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 sm:text-sm"
          >
            Discover people
          </Link>
        </div>
        {shareMessage && (
          <p role="status" className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{shareMessage}</p>
        )}
      </section>

      {activeStories.length > 0 && (
        <section aria-label="Active stories" className="border-t border-zinc-200 px-4 py-4 dark:border-zinc-800">
          <div className="flex gap-5 overflow-x-auto pb-1">
            {activeStories.map((story, index) => (
              <button
                type="button"
                key={story.id}
                onClick={() => setActiveStoryIndex(index)}
                className="flex w-[68px] shrink-0 flex-col items-center gap-1.5"
              >
                <ProfileAvatar
                  name={profile?.name}
                  avatarUrl={avatarUrl}
                  hasStory
                  className="h-[62px] w-[62px]"
                />
                <span className="max-w-full truncate text-xs">
                  {story.content?.trim().slice(0, 12) || 'Story'}
                </span>
              </button>
            ))}
            <Link to="/" className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
              <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full border border-zinc-300 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                <Camera className="h-6 w-6" />
              </span>
              <span className="text-xs">Add story</span>
            </Link>
          </div>
        </section>
      )}

      <nav aria-label="Profile posts" className="sticky top-14 z-20 grid grid-cols-4 border-y border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 md:top-0">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            key={id}
            onClick={() => setActiveTab(id)}
            aria-pressed={activeTab === id}
            className={`flex items-center justify-center gap-2 border-t-2 py-3 text-xs font-semibold uppercase tracking-wide transition sm:text-sm ${
              activeTab === id
                ? 'border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100'
                : 'border-transparent text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </nav>

      {activeTab === 'tagged' ? (
        <section className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
          <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-zinc-900 dark:border-zinc-100">
            <UserRound className="h-8 w-8" />
          </span>
          <h2 className="text-lg font-bold">Photos of you</h2>
          <p className="mt-1 max-w-xs text-sm text-zinc-500 dark:text-zinc-400">
            Posts you are tagged in will appear here. Tagging is not available yet.
          </p>
        </section>
      ) : activeTab === 'saved' && savedError ? (
        <p role="alert" className="p-6 text-center text-sm text-rose-600 dark:text-rose-300">{savedError}</p>
      ) : (activeTab === 'posts' || activeTab === 'reels') && postsLoading ? (
        <div className="grid grid-cols-3 gap-[2px] sm:gap-1" role="status" aria-label="Loading profile posts">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="aspect-square animate-pulse bg-zinc-100 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : visiblePosts.length ? (
        <div className="grid grid-cols-3 gap-[2px] sm:gap-1">
          {visiblePosts.map((post) => (
            <PostTile key={post.id} post={post} />
          ))}
        </div>
      ) : (
        <section className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
          <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-zinc-900 dark:border-zinc-100">
            {activeTab === 'saved' ? <Bookmark className="h-8 w-8" /> : <Camera className="h-8 w-8" />}
          </span>
          <h2 className="text-lg font-bold">
            {activeTab === 'saved' ? 'No saved posts yet' : activeTab === 'reels' ? 'No reels yet' : 'Share your first photo'}
          </h2>
          <p className="mt-1 max-w-xs text-sm text-zinc-500 dark:text-zinc-400">
            {activeTab === 'saved'
              ? 'Posts you save will be collected here.'
              : activeTab === 'reels'
                ? 'Videos you post will appear in this tab.'
                : 'Your posts will appear here after you share them.'}
          </p>
          {activeTab === 'posts' && (
            <Link to="/" className="mt-4 text-sm font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400">
              Create a post
            </Link>
          )}
        </section>
      )}

      {connectionType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConnectionType('')
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="connections-title"
            className="flex max-h-[min(620px,85vh)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
              <h2 id="connections-title" className="font-semibold capitalize">{connectionType}</h2>
              <button type="button" onClick={() => setConnectionType('')} aria-label="Close connections" className="rounded-full p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
              <input
                type="search"
                value={connectionSearch}
                onChange={(event) => setConnectionSearch(event.target.value)}
                placeholder="Search"
                aria-label={`Search ${connectionType}`}
                className="w-full rounded-lg bg-zinc-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500 dark:bg-zinc-900"
              />
            </div>
            <div className="overflow-y-auto p-2">
              {connectionsLoading && <p className="p-4 text-center text-sm text-zinc-500">Loading {connectionType}…</p>}
              {connectionsError && <p role="alert" className="p-4 text-sm text-rose-600">{connectionsError}</p>}
              {!connectionsLoading && !connectionsError && filteredConnections.map((account) => (
                <div key={account.userId} className="flex items-center gap-3 rounded-xl px-2 py-2">
                  <ProfileAvatar
                    name={account.name}
                    avatarUrl={getAvatarUrl(account.avatarPath)}
                    className="h-11 w-11"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate text-sm font-semibold">
                      {account.username || account.name}
                      {account.verified && <BadgeCheck className="h-4 w-4 shrink-0 fill-sky-500 text-white" />}
                    </p>
                    <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {account.username ? account.name : account.college || ''}
                    </p>
                  </div>
                  {account.favorite && <Heart aria-label="Favorite" className="h-4 w-4 fill-rose-500 text-rose-500" />}
                </div>
              ))}
              {!connectionsLoading && !connectionsError && filteredConnections.length === 0 && (
                <p className="p-5 text-center text-sm text-zinc-500">
                  {connections.length ? 'No matching accounts.' : `No ${connectionType} yet.`}
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {currentStory && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black p-3 sm:p-6">
          <div className="relative flex h-[min(92vh,820px)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-zinc-900 text-white">
            <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center gap-2">
                <ProfileAvatar name={profile?.name} avatarUrl={avatarUrl} hasStory className="h-9 w-9" />
                <div>
                  <p className="text-sm font-semibold">{profile?.username || profile?.name}</p>
                  <p className="text-xs text-white/70">{new Date(currentStory.createdAt).toLocaleString()}</p>
                </div>
              </div>
              <button type="button" onClick={() => setActiveStoryIndex(-1)} aria-label="Close story" className="rounded-full p-2 hover:bg-white/15">
                <X className="h-5 w-5" />
              </button>
            </header>
            {currentStory.mediaUrl && currentStory.mediaType?.startsWith('video/') ? (
              <video src={currentStory.mediaUrl} controls autoPlay playsInline className="h-full w-full object-contain" />
            ) : currentStory.mediaUrl ? (
              <img src={currentStory.mediaUrl} alt="Your active story" className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full items-center justify-center bg-gradient-to-br from-fuchsia-700 to-rose-600 p-8 text-center text-2xl font-semibold">
                {currentStory.content}
              </div>
            )}
            {currentStory.mediaUrl && currentStory.content && (
              <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-5 pb-6 pt-12 text-center">
                {currentStory.content}
              </p>
            )}
            {activeStoryIndex > 0 && (
              <button type="button" onClick={() => changeStory(-1)} aria-label="Previous story" className="absolute left-2 top-1/2 rounded-full bg-black/50 p-2">
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            {activeStoryIndex < activeStories.length - 1 && (
              <button type="button" onClick={() => changeStory(1)} aria-label="Next story" className="absolute right-2 top-1/2 rounded-full bg-black/50 p-2">
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  )
}

const PostTile = ({ post }) => {
  const mediaItems = getMediaItems(post)
  const cover = mediaItems[0]
  const isVideo = cover?.mediaType?.startsWith('video/')

  return (
    <Link
      to={`/#post-${encodeURIComponent(post.id)}`}
      aria-label={`Open post: ${(post.content || post.description || 'Post').slice(0, 100)}`}
      className="group relative block aspect-square w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900"
    >
      {cover && isVideo ? (
        <video
          src={cover.mediaUrl || undefined}
          poster={cover.posterUrl}
          muted
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
      ) : cover ? (
        <img src={cover.mediaUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-100 to-fuchsia-100 p-3 text-center text-xs text-zinc-700 dark:from-rose-950 dark:to-fuchsia-950 dark:text-zinc-200">
          <span className="line-clamp-6 whitespace-pre-wrap">
            {post.content || post.description}
          </span>
        </div>
      )}
      {mediaItems.length > 1 && <Grid3X3 className="absolute right-2 top-2 h-5 w-5 fill-black/40 text-white drop-shadow" />}
      {isVideo && <Clapperboard className="absolute right-2 top-2 h-5 w-5 fill-black/40 text-white drop-shadow" />}
      <div className="absolute inset-0 flex items-center justify-center gap-4 bg-black/0 text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">
        <span className="flex items-center gap-1 text-sm font-bold"><Heart className="h-4 w-4 fill-white" />{formatCount(post.likes)}</span>
        <span className="flex items-center gap-1 text-sm font-bold"><MessageCircle className="h-4 w-4 fill-white" />{formatCount(post.commentCount)}</span>
      </div>
    </Link>
  )
}

export default ProfilePage
