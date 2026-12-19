import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import LoadingScreen from './LoadingScreen'

const RequireSuperAdmin = () => {
  const [access, setAccess] = useState({ loading: true, allowed: false })

  useEffect(() => {
    let active = true

    const checkRole = async () => {
      if (!supabase) {
        if (active) setAccess({ loading: false, allowed: false })
        return
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || !session) {
        if (active) setAccess({ loading: false, allowed: false })
        return
      }

      const { data: roles, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', session.user.id)
      if (error) throw error

      if (active) {
        setAccess({
          loading: false,
          allowed: (roles || []).some(({ role }) => role === 'super_admin'),
        })
      }
    }

    checkRole().catch(() => {
      if (active) setAccess({ loading: false, allowed: false })
    })
  }, [])

  if (access.loading) return <LoadingScreen deferStartup />
  if (!access.allowed) return <Navigate to="/" replace />
  return <Outlet />
}

export default RequireSuperAdmin
