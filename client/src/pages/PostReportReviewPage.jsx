import { useEffect, useState } from 'react'
import { getPostReports, resolvePostReport } from '../services/campusApi'
import LoadingScreen from '../components/LoadingScreen'

const REASONS = {
  spam: 'Spam',
  harassment: 'Harassment or bullying',
  hate: 'Hateful content',
  violence: 'Violence or threats',
  inappropriate: 'Inappropriate content',
  other: 'Something else',
}

const PostReportReviewPage = () => {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    getPostReports({ signal: controller.signal })
      .then((data) => {
        if (active) setReports(data)
      })
      .catch((requestError) => {
        if (active && requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const resolve = async (report, status) => {
    setBusyId(report.id)
    setError('')
    try {
      await resolvePostReport(report.id, status)
      setReports((current) => current.filter(({ id }) => id !== report.id))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  if (loading) return <LoadingScreen />

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 py-8 md:p-8">
      <header>
        <p className="text-sm font-medium text-rose-600">Restricted staff area</p>
        <h1 className="mt-1 text-2xl font-bold">Post reports</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Review reports privately. Mark each report reviewed or dismiss it.
        </p>
      </header>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {!loading && !error && reports.length === 0 && (
        <p className="rounded-2xl bg-white p-5 text-sm text-zinc-500 shadow-sm dark:bg-zinc-950">
          No open post reports.
        </p>
      )}

      <div className="space-y-4">
        {reports.map((report) => (
          <article key={report.id} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{REASONS[report.reason] || report.reason}</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Reported by {report.reporter} · {new Date(report.createdAt).toLocaleString()}
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                Open
              </span>
            </header>
            <div className="rounded-xl bg-zinc-50 p-4 dark:bg-zinc-900">
              <p className="mb-1 text-xs text-zinc-500">Post by {report.postAuthor}</p>
              {report.postText ? (
                <p className="whitespace-pre-wrap break-words text-sm">{report.postText}</p>
              ) : (
                <p className="text-sm italic text-zinc-500">No text in this post.</p>
              )}
              {report.audience === 'friends' && (
                <p className="mt-2 text-xs text-zinc-500">Originally shared with accepted friends.</p>
              )}
            </div>
            {report.details && (
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                <span className="font-medium">Reporter details: </span>{report.details}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => resolve(report, 'dismissed')}
                className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                {busyId === report.id ? 'Saving…' : 'Dismiss'}
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => resolve(report, 'reviewed')}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busyId === report.id ? 'Saving…' : 'Mark reviewed'}
              </button>
            </div>
          </article>
        ))}
      </div>
    </main>
  )
}

export default PostReportReviewPage
