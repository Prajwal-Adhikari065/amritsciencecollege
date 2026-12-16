import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, BadgeCheck, Image } from 'lucide-react'
import LoadingScreen from '../components/LoadingScreen'
import { getPublicProfile } from '../services/campusApi'
import { supabase } from '../lib/supabase'

const getAvatarUrl = (avatarPath) => (
  avatarPath && supabase
    ? supabase.storage.from('profile-pictures').getPublicUrl(avatarPath).data.publicUrl
    : ''
)

const getPostMedia = (post) => {
  if (post.mediaItems?.length) return post.mediaItems
  if (post.mediaUrl) return [{ mediaUrl: post.mediaUrl, mediaType: post.mediaType || '' }]
  return []
}

const PublicProfilePage = () => {
  const { userId } = useParams()
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    getPublicProfile(userId, { signal: controller.signal })
      .then((data) => {
        if (active) setResult({ userId, profile: data })
      })
      .catch((requestError) => {
        if (active && requestError.name !== 'AbortError') {
          setResult({ userId, error: requestError.message })
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [userId])

  if (result?.userId !== userId) return <LoadingScreen deferStartup />

  const { profile, error } = result
  if (error || !profile) {
    return (
      <main className="mx-auto max-w-2xl space-y-4">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:underline dark:text-sky-400">
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error || 'This profile could not be found.'}
        </p>
      </main>
    )
  }

  const avatarUrl = getAvatarUrl(profile.avatarPath)

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 pb-8">
      <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
        <ArrowLeft className="h-4 w-4" />
        Back to home
      </Link>

      <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950 sm:p-7">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-200 text-2xl font-semibold dark:bg-zinc-800">
            {avatarUrl ? (
              <img src={avatarUrl} alt={`${profile.name}'s profile`} className="h-full w-full object-cover" />
            ) : profile.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="flex items-center gap-1.5 text-xl font-bold">
              <span className="truncate">{profile.name}</span>
              {profile.verificationStatus === 'verified' && (
                <BadgeCheck aria-label="Verified account" className="h-5 w-5 shrink-0 fill-sky-500 text-white" />
              )}
            </h1>
            {profile.username && <p className="truncate text-sm text-zinc-500">@{profile.username}</p>}
            {profile.program && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{profile.program}</p>}
          </div>
        </div>
        {profile.bio && <p className="mt-4 whitespace-pre-wrap break-words text-sm">{profile.bio}</p>}
        {profile.college && <p className="mt-2 text-sm font-medium text-sky-700 dark:text-sky-300">{profile.college}</p>}
        {profile.joinedAt && (
          <p className="mt-2 text-xs text-zinc-500">
            Joined {new Date(profile.joinedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Posts</h2>
        {profile.posts.length === 0 ? (
          <p className="rounded-xl bg-white p-6 text-center text-sm text-zinc-500 shadow-sm dark:bg-zinc-950">
            No posts available.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {profile.posts.map((post) => {
              const media = getPostMedia(post)[0]
              return (
                <article key={post.id} className="group relative aspect-square overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-900">
                  {media?.mediaUrl ? (
                    media.mediaType?.startsWith('video/') ? (
                      <video src={media.mediaUrl} className="h-full w-full object-cover" muted playsInline />
                    ) : (
                      <img src={media.mediaUrl} alt={post.content || `${profile.name}'s post`} className="h-full w-full object-cover" />
                    )
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                      <Image className="h-6 w-6 text-zinc-400" />
                      <p className="line-clamp-4 whitespace-pre-wrap text-xs text-zinc-600 dark:text-zinc-300">
                        {post.content || post.description || 'Post'}
                      </p>
                    </div>
                  )}
                  {(post.content || post.description) && media?.mediaUrl && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <p className="line-clamp-3">{post.content || post.description}</p>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}

export default PublicProfilePage
