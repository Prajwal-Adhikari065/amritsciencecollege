import React, { useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { 
  Home, 
  Compass, 
  Bell, 
  Calendar, 
  UsersRound, 
  User,
  LogIn,
  Settings,
  UserRoundPlus,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

const Navbar = () => {
  const navigate = useNavigate()
  const [session, setSession] = useState(null)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      if (!nextSession) {
        setIsSuperAdmin(false)
        return
      }
      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', nextSession.user.id)
      if (active) setIsSuperAdmin((roles || []).some(({ role }) => role === 'super_admin'))
    })

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session) {
        const { data: roles } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', data.session.user.id)
        if (active) setIsSuperAdmin((roles || []).some(({ role }) => role === 'super_admin'))
      } else if (active) {
        setIsSuperAdmin(false)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const handleSignOut = async () => {
    if (!supabase || signingOut) return
    setSigningOut(true)
    const { error } = await supabase.auth.signOut()
    setSigningOut(false)
    if (error) {
      window.alert(error.message || 'Unable to log out. Please try again.')
      return
    }
    navigate('/login', { replace: true })
  }

  const navItems = [
    { name: 'Home', path: '/', icon: Home },
    { name: 'Explore', path: '/explore', icon: Compass },
    { name: 'Notice', path: '/notice', icon: Bell },
    { name: 'Events', path: '/events', icon: Calendar },
    { name: 'Groups', path: '/groups', icon: UsersRound },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  return (
    <>
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex flex-col justify-between w-64 h-screen fixed left-0 top-0 bg-zinc-50 dark:bg-zinc-900 px-4 py-6 z-50">
        <div>
          {/* Logo */}
          <div className="flex items-center gap-3 px-3 mb-8">
            <img src="/amrit-science-campus-logo.svg" alt="" className="h-12 w-12 shrink-0 object-contain" />
            <div>
              <h1 className="font-bold text-lg leading-tight text-zinc-900 dark:text-zinc-100">Amrit Campus</h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Student Portal</p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.name}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) => `flex items-center gap-4 w-full px-3 py-3 rounded-xl font-medium transition-all duration-200 ${
                    isActive 
                      ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-white font-semibold shadow-sm' 
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={`w-6 h-6 ${isActive ? 'text-rose-500 dark:text-rose-400 stroke-[2.5]' : 'stroke-[1.75]'}`} />
                      <span className="text-base">{item.name}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Account shortcuts */}
        <div className="space-y-2 pt-4">
          <NavLink 
            to="/settings"
            className="flex items-center gap-3 w-full p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition text-left"
          >
            <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 font-semibold text-sm">
              <Settings className="h-4 w-4" />
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">Settings</p>
            </div>
          </NavLink>
          {isSuperAdmin && (
            <NavLink
              to="/admin/super"
              className="flex items-center gap-3 w-full p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition text-left"
            >
              <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-950 flex items-center justify-center text-rose-700 dark:text-rose-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Super Admin</p>
            </NavLink>
          )}
          {session ? (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex items-center gap-3 rounded-xl p-2 text-sm font-medium text-rose-600 transition hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-900"
            >
              <LogOut className="h-5 w-5" />
              <span>{signingOut ? 'Logging out…' : 'Log out'}</span>
            </button>
          ) : (
            <NavLink
              to="/login"
              className="flex items-center gap-3 rounded-xl p-2 text-sm font-medium text-rose-600 transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <LogIn className="h-5 w-5" />
              <span>Sign in / Create account</span>
            </NavLink>
          )}
        </div>
      </aside>

      {/* MOBILE TOP HEADER */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-14 bg-zinc-50/90 dark:bg-zinc-900/90 backdrop-blur-md flex items-center justify-between px-4 z-40">
        <div className="flex items-center gap-2">
        <img src="/amrit-science-campus-logo.svg" alt="" className="h-9 w-9 shrink-0 object-contain" />
          <span className="font-bold text-base text-zinc-900 dark:text-zinc-100">Amrit Campus</span>
        </div>

        <div className="flex items-center gap-3">
          {isSuperAdmin && (
            <NavLink
              to="/admin/super"
              className="rounded-full p-2 text-rose-600 hover:bg-zinc-100 dark:text-rose-400 dark:hover:bg-zinc-900"
              aria-label="Super Admin"
              title="Super Admin"
            >
              <ShieldCheck className="h-5 w-5" />
            </NavLink>
          )}
          {session && (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="rounded-full p-2 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
              aria-label="Log out"
              title="Log out"
            >
              <LogOut className="h-5 w-5" />
            </button>
          )}
          <NavLink
            to="/settings"
            className="rounded-full p-2 text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
            aria-label="Settings"
          >
            <Settings className="h-5 w-5" />
          </NavLink>
          <NavLink 
            to="/notice"
            className="p-2 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-full relative"
            aria-label="Notices"
          >
            <Bell className="w-6 h-6 stroke-[1.75]" />
          </NavLink>
          <NavLink
            to="/?friends=1"
            className="rounded-full p-2 text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
            aria-label="Friends"
            title="Friends"
          >
            <UserRoundPlus className="h-5 w-5" />
          </NavLink>
        </div>
      </header>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-around px-2 z-50 shadow-[0_-8px_24px_rgba(0,0,0,0.04)] dark:shadow-[0_-8px_24px_rgba(0,0,0,0.2)]">
        {navItems.filter((item) => item.name !== 'Notice').map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.name}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
                isActive 
                  ? 'text-rose-500 dark:text-rose-400 font-semibold' 
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {({ isActive }) => (
                <>
                  <Icon className={`w-6 h-6 ${isActive ? 'stroke-[2.5]' : 'stroke-[1.75]'}`} />
                  <span className="text-[10px] mt-1 tracking-tight">{item.name}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </>
  )
}

export default Navbar
