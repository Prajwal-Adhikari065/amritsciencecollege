import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { submitStudentVerification } from '../services/campusApi'
import LoadingScreen from '../components/LoadingScreen'

const MAX_FILE_SIZE = 5 * 1024 * 1024
const ALLOWED_FILE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const statusDetails = {
  not_submitted: 'Submit a clear image of your current ASCOL student ID for staff review.',
  pending: 'Your ID is with the verification team. You can browse while it is under review.',
  verified: 'Your student identity is verified. You can now create campus content.',
  rejected: 'The submitted ID could not be verified. You may submit a new image.',
}

const StudentVerificationPage = () => {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('')
  const [canReview, setCanReview] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    const loadAccount = async () => {
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (!active) return
      if (sessionError) {
        setError(sessionError.message)
        setLoading(false)
        return
      }

      if (!data.session) {
        navigate('/login', { replace: true })
        return
      }

      setUser(data.session.user)
      const [profileResult, rolesResult] = await Promise.all([
        supabase
          .from('profiles')
          .select('student_verification_status')
          .eq('id', data.session.user.id)
          .maybeSingle(),
        supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', data.session.user.id),
      ])

      if (!active) return
      if (profileResult.error || rolesResult.error || !profileResult.data) {
        setError(profileResult.error?.message || rolesResult.error?.message || 'Account profile is not ready. Please contact campus support.')
      } else {
        setStatus(profileResult.data.student_verification_status)
        setCanReview(rolesResult.data.some(({ role }) => ['verification_reviewer', 'admin'].includes(role)))
      }
      setLoading(false)
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) navigate('/login', { replace: true })
      else setUser(session.user)
    })
    loadAccount()

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [navigate])

  const handleSubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const file = new FormData(form).get('studentId')
    if (!(file instanceof File) || !file.size) {
      setError('Choose an image of your ASCOL student ID.')
      return
    }
    if (!ALLOWED_FILE_TYPES.has(file.type)) {
      setError('Use a JPG, PNG, or WebP image.')
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('The image must be 5 MB or smaller.')
      return
    }

    setBusy(true)
    setError('')
    setMessage('')

    try {
      const submission = await submitStudentVerification(file)
      setStatus(submission.status)
      setMessage('ID submitted. Authorized staff will review it before posting is enabled.')
      form.reset()
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit your ID. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
    else navigate('/login', { replace: true })
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Supabase is not configured. Sign-in and verification are unavailable.
        </p>
        <Link to="/" className="mt-4 block text-center text-sm font-medium text-rose-600 hover:underline">
          Return to public campus feed
        </Link>
      </main>
    )
  }

  if (loading) return <LoadingScreen />

  return (
    <main className="mx-auto max-w-xl space-y-6 p-4 py-10 md:p-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-rose-600">ASCOL student verification</p>
          <h1 className="mt-1 text-2xl font-bold">Verify your student identity</h1>
          {user?.email && <p className="mt-1 text-sm text-zinc-500">{user.email}</p>}
        </div>
        {user && (
          <button type="button" onClick={signOut} className="text-sm font-medium text-zinc-500 hover:text-rose-600">
            Sign out
          </button>
        )}
      </header>
        {canReview && (
          <Link to="/admin/verification" className="inline-flex rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800">
            Open student ID review queue
          </Link>
        )}

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950 dark:text-green-200">{message}</p>}

      {status && (
        <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Status: {status.replace('_', ' ')}</p>
          <p className="mt-2 text-sm leading-6">{statusDetails[status] || 'Contact campus support for help with verification.'}</p>
        </section>
      )}

      {status !== 'pending' && status !== 'verified' && user && supabase && (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
          <label className="block space-y-2">
            <span className="text-sm font-semibold">ASCOL student ID image</span>
            <input
              name="studentId"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 dark:file:bg-zinc-800"
            />
            <span className="block text-xs leading-5 text-zinc-500">JPG, PNG, or WebP; maximum 5 MB. Upload a clear image showing the college affiliation.</span>
          </label>
          <div className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            Your ID image stays linked to your account for accountability. It is stored privately and can only be viewed by authorized verification staff. Do not upload unrelated documents.
          </div>
          <button
            type="submit"
            disabled={busy || !isSupabaseConfigured}
            className="w-full rounded-xl bg-rose-500 px-4 py-3 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
          >
            {busy ? 'Submitting…' : 'Submit ID for review'}
          </button>
        </form>
      )}

      <Link to="/" className="block text-center text-sm font-medium text-rose-600 hover:underline">
        Return to public campus feed
      </Link>
    </main>
  )
}

export default StudentVerificationPage
