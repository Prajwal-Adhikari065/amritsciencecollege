import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getVerificationSubmissions,
  getVerificationSubmissionPreview,
  reviewVerificationSubmission,
} from '../services/campusApi'
import LoadingScreen from '../components/LoadingScreen'

const VerificationReviewPage = () => {
  const [submissions, setSubmissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [previewLoadingId, setPreviewLoadingId] = useState('')
  const [previewUrls, setPreviewUrls] = useState({})

  const loadSubmissions = useCallback(async (signal) => {
    try {
      setSubmissions(await getVerificationSubmissions({ signal }))
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    loadSubmissions(controller.signal)
    return () => controller.abort()
  }, [loadSubmissions])

  const review = async (submissionId, decision) => {
    setBusyId(submissionId)
    setError('')
    try {
      await reviewVerificationSubmission(submissionId, decision)
      setSubmissions((current) => current.filter((item) => item.id !== submissionId))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  const openPreview = async (submissionId) => {
    setPreviewLoadingId(submissionId)
    setError('')
    try {
      const preview = await getVerificationSubmissionPreview(submissionId)
      setPreviewUrls((current) => ({ ...current, [submissionId]: preview.previewUrl }))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setPreviewLoadingId('')
    }
  }

  if (loading) return <LoadingScreen />

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 py-8 md:p-8">
      <header>
        <p className="text-sm font-medium text-rose-600">Restricted staff area</p>
        <h1 className="mt-1 text-2xl font-bold">Student ID reviews</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Verify ASCOL affiliation only. Treat each document as confidential; access is role-gated and audited.
        </p>
        <Link to="/admin/post-reports" className="mt-3 inline-block text-sm font-medium text-rose-600 hover:underline">
          Review post reports
        </Link>
      </header>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {!loading && !error && submissions.length === 0 && (
        <p className="rounded-2xl bg-white p-5 text-sm text-zinc-500 shadow-sm dark:bg-zinc-950">
          No pending ID submissions.
        </p>
      )}

      <div className="space-y-4">
        {submissions.map((submission) => (
          <article key={submission.id} className="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-zinc-950">
            <div className="bg-zinc-100 p-3 dark:bg-zinc-900">
              {previewUrls[submission.id] ? (
                <img
                  src={previewUrls[submission.id]}
                  alt="Student ID submitted for verification"
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-96 max-w-full object-contain"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => openPreview(submission.id)}
                  disabled={previewLoadingId === submission.id}
                  className="mx-auto block rounded-xl bg-white px-4 py-2 text-sm font-medium text-rose-600 shadow-sm disabled:opacity-50 dark:bg-zinc-950"
                >
                  {previewLoadingId === submission.id ? 'Opening ID…' : 'Open student ID'}
                </button>
              )}
            </div>
            <div className="space-y-3 p-4">
              <p className="text-sm font-semibold">Account name: {submission.displayName || 'Not provided'}</p>
              <p className="break-all text-xs text-zinc-500">Account: {submission.userId}</p>
              <p className="text-xs text-zinc-500">Submitted {new Date(submission.submittedAt).toLocaleString()}</p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => review(submission.id, 'rejected')}
                  className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                >
                  {busyId === submission.id ? 'Saving…' : 'Reject'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => review(submission.id, 'verified')}
                  className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
                >
                  {busyId === submission.id ? 'Saving…' : 'Verify student'}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <Link to="/" className="block text-center text-sm font-medium text-rose-600 hover:underline">
        Return to campus feed
      </Link>
    </main>
  )
}

export default VerificationReviewPage
