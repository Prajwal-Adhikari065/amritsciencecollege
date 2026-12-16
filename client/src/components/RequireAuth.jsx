import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import LoadingScreen from './LoadingScreen'

const RequireAuth = () => {
  const [authState, setAuthState] = useState(() => ({
    loading: Boolean(supabase),
    session: null,
    error: '',
  }))

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setAuthState({ loading: false, session, error: '' })
    })

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return
        setAuthState({
          loading: false,
          session: error ? null : data.session,
          error: error?.message || '',
        })
      })
      .catch((error) => {
        if (!active) return
        setAuthState({
          loading: false,
          session: null,
          error: error.message || 'Unable to check your sign-in session.',
        })
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  if (!isSupabaseConfigured) return <Navigate to="/login" replace />
  if (authState.loading) return <LoadingScreen deferStartup />
  if (authState.error) {
    return (
      <main className="p-6">
        <p role="alert" className="text-sm text-red-600">{authState.error}</p>
      </main>
    )
  }
  if (!authState.session) return <Navigate to="/login" replace />

  return <Outlet />
}

export default RequireAuth
