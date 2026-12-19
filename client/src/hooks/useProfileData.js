import { useEffect, useState } from 'react'
import { getProfile } from '../services/campusApi'
import { supabase } from '../lib/supabase'

const useProfileData = ({
  includePosts = false,
  includeAccountEmail = false,
} = {}) => {
  const [profile, setProfile] = useState(null)
  const [verificationStatus, setVerificationStatus] = useState('')
  const [accountEmail, setAccountEmail] = useState('')
  const [loading, setLoading] = useState(true)
  const [postsLoading, setPostsLoading] = useState(Boolean(includePosts))
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    getProfile({
      includePosts: false,
      signal: controller.signal,
    })
      .then((loadedProfile) => {
        if (active) {
          setProfile(loadedProfile)
          setVerificationStatus(loadedProfile.verificationStatus || '')
        }
      })
      .catch((requestError) => {
        if (
          active
          && requestError.name !== 'AbortError'
          && !requestError.message.includes('Profile not found')
        ) {
          setError(requestError.message)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    let postsRequest = Promise.resolve()
    if (includePosts) {
      postsRequest = getProfile({
        includePosts: true,
        signal: controller.signal,
      })
        .then((loadedProfile) => {
          if (active) {
            setProfile((current) => ({
              ...(current || {}),
              ...loadedProfile,
              posts: loadedProfile.posts,
            }))
          }
        })
        .catch((requestError) => {
          if (
            active
            && requestError.name !== 'AbortError'
            && !requestError.message.includes('Profile not found')
          ) {
            setError(requestError.message)
          }
        })
        .finally(() => {
          if (active) setPostsLoading(false)
        })
    }

    const accountDetailsRequest = (async () => {
      if (!includeAccountEmail) return
      if (!supabase) throw new Error('Supabase is not configured.')

      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      if (!session) throw new Error('Your sign-in session has expired. Please sign in again.')
      if (active) setAccountEmail(session.user.email || '')
    })().catch((requestError) => {
      if (active) setError(requestError.message)
    })

    Promise.all([accountDetailsRequest, postsRequest])

    return () => {
      active = false
      controller.abort()
    }
  }, [includeAccountEmail, includePosts])

  const avatarUrl = profile?.avatarPath && supabase
    ? supabase.storage.from('profile-pictures').getPublicUrl(profile.avatarPath).data.publicUrl
    : ''

  return {
    profile,
    setProfile,
    verificationStatus,
    accountEmail,
    avatarUrl,
    loading,
    postsLoading,
    error,
    setError,
  }
}

export default useProfileData
