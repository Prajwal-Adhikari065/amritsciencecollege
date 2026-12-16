import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import LoadingScreen from './LoadingScreen'

const REVIEWER_ROLES = ['verification_reviewer', 'admin']

const RequireVerificationReviewer = () => {
  const [access, setAccess] = useState({
    loading: true,
    allowed: false,
    error: '',
  })

  useEffect(() => {
    let active = true

    const checkRole = async () => {
      if (!supabase) {
        setAccess({ loading: false, allowed: false, error: '' })
        return
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      if (!session) {
        setAccess({ loading: false, allowed: false, error: '' })
        return
      }

      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', session.user.id)
      if (rolesError) throw rolesError

      if (active) {
        setAccess({
          loading: false,
          allowed: roles.some(({ role }) => REVIEWER_ROLES.includes(role)),
          error: '',
        })
      }
    }

    checkRole().catch((error) => {
      if (active) {
        setAccess({
          loading: false,
          allowed: false,
          error: error.message || 'Unable to verify reviewer access.',
        })
      }
    })

    return () => {
      active = false
    }
  }, [])

  if (access.loading) return <LoadingScreen deferStartup />
  if (access.error) {
    return <main className="p-6"><p role="alert" className="text-sm text-red-600">{access.error}</p></main>
  }
  if (!access.allowed) return <Navigate to="/" replace />

  return <Outlet />
}

export default RequireVerificationReviewer
