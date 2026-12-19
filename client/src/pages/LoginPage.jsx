import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const getAppUrl = () => {
  const configuredUrl = import.meta.env.VITE_APP_URL?.trim()
  return (configuredUrl || window.location.origin).replace(/\/$/, '')
}

const LoginPage = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const isRecoveryRoute = location.pathname === '/reset-password'
  const [mode, setMode] = useState(isRecoveryRoute ? 'reset' : 'login')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (active && event === 'PASSWORD_RECOVERY') setMode('reset')
    })

    if (isRecoveryRoute) setMode('reset')
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [isRecoveryRoute])

  const sendPasswordReset = async (email) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getAppUrl()}/reset-password`,
    })
    if (error) throw error
    setMessage('Password reset email sent. Check your inbox.')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') || '').trim()
    const password = String(formData.get('password') || '')
    const displayName = String(formData.get('displayName') || '').trim()
    if (mode === 'signup' && !displayName) {
      setError('Enter a display name to create your account.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')

    try {
      if (mode === 'reset') {
        const newPassword = password
        if (newPassword.length < 8) {
          throw new Error('Your new password must be at least 8 characters.')
        }
        const { error: updateError } = await supabase.auth.updateUser({
          password: newPassword,
        })
        if (updateError) throw updateError
        await supabase.auth.signOut()
        setMessage('Password updated. Sign in with your new password.')
        navigate('/login', { replace: true })
        return
      }

      if (mode === 'forgot') {
        if (!email) throw new Error('Enter your email address.')
        await sendPasswordReset(email)
        setMode('login')
        return
      }

      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName },
            emailRedirectTo: `${getAppUrl()}/verify-student`,
          },
        })
        if (signUpError) throw signUpError

        if (data.session) {
          navigate('/verify-student', { replace: true })
        } else {
          setMessage('Account created. Check your email to confirm it, then sign in.')
        }
        return
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) throw signInError
      navigate('/verify-student', { replace: true })
    } catch (requestError) {
      setError(requestError.message || 'Unable to authenticate. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10 dark:bg-zinc-900">
      <section className="w-full max-w-md rounded-2xl bg-white p-8 text-zinc-900 shadow-xl dark:bg-zinc-950 dark:text-zinc-100">
        <img src="/amrit-science-campus-logo.svg" alt="Amrit Science Campus logo" className="mx-auto mb-3 h-24 w-24 object-contain" />
        <h1 className="text-center text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          Amrit Campus
        </h1>
        <p className="mt-2 text-center text-sm text-zinc-500 dark:text-zinc-400">
          {mode === 'reset'
            ? 'Choose a new password for your account.'
            : mode === 'forgot'
              ? 'Enter your email to receive a password reset link.'
              : 'Create an account to join the campus community. ASCOL ID verification is required before you can post.'}
        </p>

        {!isSupabaseConfigured ? (
          <div className="mt-6 space-y-4">
            <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable sign-in.
            </p>
          </div>
        ) : (
          <>
            {mode !== 'reset' && mode !== 'forgot' && (
              <div className="mt-6 grid grid-cols-2 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
                {[
                  ['login', 'Sign in'],
                  ['signup', 'Create account'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setMode(value)
                      setShowPassword(false)
                      setError('')
                      setMessage('')
                    }}
                    className={`rounded-lg px-3 py-2 text-sm font-medium ${
                      mode === value
                        ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                    aria-pressed={mode === value}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'signup' && (
                <label className="block space-y-1">
                  <span className="text-sm font-medium">Display name</span>
                  <input
                    name="displayName"
                    type="text"
                    required
                    maxLength={100}
                    autoComplete="name"
                    className="w-full rounded-xl bg-zinc-100 p-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                </label>
              )}
              {mode !== 'reset' && (
                <label className="block space-y-1">
                  <span className="text-sm font-medium">Email</span>
                  <input
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    className="w-full rounded-xl bg-zinc-100 p-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                </label>
              )}
              {mode !== 'forgot' && (
                <label className="block space-y-1">
                  <span className="text-sm font-medium">{mode === 'reset' ? 'New password' : 'Password'}</span>
                <span className="relative block">
                  <input
                    id="account-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={mode === 'signup' || mode === 'reset' ? 'new-password' : 'current-password'}
                    className="w-full rounded-xl bg-zinc-100 p-3 pr-12 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    aria-controls="account-password"
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-500 hover:text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:hover:text-zinc-100"
                  >
                    <svg
                      aria-hidden="true"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {showPassword ? (
                        <>
                          <path d="m3 3 18 18" />
                          <path d="M10.58 10.58a2 2 0 0 0 2.83 2.83" />
                          <path d="M9.88 5.09A10.94 10.94 0 0 1 12 4.9c5.73 0 9.36 4.1 10 6a13.96 13.96 0 0 1-2.14 3.19" />
                          <path d="M6.61 6.61A13.85 13.85 0 0 0 2 12c.64 1.9 4.27 6 10 6a10.94 10.94 0 0 0 5.39-1.42" />
                        </>
                      ) : (
                        <>
                          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                        </>
                      )}
                    </svg>
                  </button>
                </span>
                </label>
              )}
              {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
              {message && <p role="status" className="text-sm text-green-700 dark:text-green-400">{message}</p>}
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot')
                    setError('')
                    setMessage('')
                  }}
                  className="text-sm font-medium text-rose-600 hover:underline"
                >
                  Forgot password?
                </button>
              )}
              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setError('')
                    setMessage('')
                    navigate('/login', { replace: true })
                  }}
                  className="text-sm font-medium text-zinc-500 hover:underline"
                >
                  Back to sign in
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-rose-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:opacity-50"
              >
                {busy
                  ? 'Please wait…'
                  : mode === 'signup'
                    ? 'Create account'
                    : mode === 'forgot'
                      ? 'Send reset email'
                      : mode === 'reset'
                        ? 'Update password'
                        : 'Sign in'}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  )
}

export default LoginPage
