import React, { useEffect, useRef, useState } from 'react'
import { Bell, Pencil, Plus, Send, Trash2, X } from 'lucide-react'
import { createNotice, deleteNotice, getNotices, updateNotice } from '../services/campusApi'
import LoadingScreen from '../components/LoadingScreen'
import useProfileData from '../hooks/useProfileData'

const getLocalDate = () => {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const formatNoticeDate = (issueDate, createdAt) => {
  const date = issueDate ? new Date(`${issueDate}T00:00:00`) : new Date(createdAt)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', day: 'numeric' }).format(date)
}

const NoticePage = () => {
  const { profile } = useProfileData()
  const noticeFormRef = useRef(null)
  const [notices, setNotices] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [nextCursor, setNextCursor] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [deletingNoticeId, setDeletingNoticeId] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingNotice, setEditingNotice] = useState(null)
  const [institutionName, setInstitutionName] = useState('Amrit Science Campus')
  const [institutionAddress, setInstitutionAddress] = useState('')
  const [issueDate, setIssueDate] = useState(getLocalDate)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [signatoryName, setSignatoryName] = useState('')
  const [designation, setDesignation] = useState('')
  const [error, setError] = useState('')
  const canCreateNotices = profile?.roles?.some((role) => ['staff', 'admin'].includes(role))

  useEffect(() => {
    const controller = new AbortController()

    getNotices({ signal: controller.signal })
      .then(({ items, nextCursor: cursor }) => {
        setNotices(items)
        setNextCursor(cursor)
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [])

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    setError('')
    try {
      const page = await getNotices({ cursor: nextCursor })
      setNotices((current) => [...current, ...page.items])
      setNextCursor(page.nextCursor)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    if (editingNotice) noticeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [editingNotice])

  const resetForm = () => {
    setEditingNotice(null)
    setInstitutionName('Amrit Science Campus')
    setInstitutionAddress('')
    setIssueDate(getLocalDate())
    setTitle('')
    setContent('')
    setSignatoryName('')
    setDesignation('')
  }

  const closeForm = () => {
    setShowForm(false)
    resetForm()
    setError('')
  }

  const handleEditNotice = (notice) => {
    setEditingNotice(notice)
    setInstitutionName(notice.institutionName || 'Amrit Science Campus')
    setInstitutionAddress(notice.institutionAddress || '')
    setIssueDate(notice.issueDate || getLocalDate())
    setTitle(notice.title)
    setContent(notice.content)
    setSignatoryName(notice.signatoryName || '')
    setDesignation(notice.designation || '')
    setShowForm(true)
    setError('')
  }

  const handleCreateNotice = async (event) => {
    event.preventDefault()
    if (!title.trim() || !content.trim()) return

    setSubmitting(true)
    setError('')
    try {
      const noticeFields = {
        institutionName: institutionName.trim(),
        institutionAddress: institutionAddress.trim(),
        issueDate,
        title: title.trim(),
        content: content.trim(),
        signatoryName: signatoryName.trim(),
        designation: designation.trim(),
      }
      if (editingNotice) {
        const updatedNotice = await updateNotice(editingNotice.id, noticeFields)
        setNotices((current) => current.map((item) => (
          item.id === updatedNotice.id ? updatedNotice : item
        )))
      } else {
        const notice = await createNotice(noticeFields)
        setNotices((current) => [notice, ...current])
      }
      resetForm()
      setShowForm(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteNotice = async (notice) => {
    if (!window.confirm(`Permanently delete "${notice.title}"? This cannot be undone.`)) return

    setDeletingNoticeId(notice.id)
    setError('')
    try {
      await deleteNotice(notice.id)
      setNotices((current) => current.filter((item) => item.id !== notice.id))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setDeletingNoticeId('')
    }
  }

  if (loading) return <LoadingScreen />

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Bell className="h-6 w-6 text-rose-500" />
            <span>Official notices</span>
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Announcements from the campus administration
          </p>
        </div>
        {canCreateNotices && (
          <button
            type="button"
            onClick={() => (showForm ? closeForm() : setShowForm(true))}
            className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
          >
            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{showForm ? 'Cancel' : 'Create notice'}</span>
          </button>
        )}
      </header>

      {showForm && canCreateNotices && (
        <form
          ref={noticeFormRef}
          onSubmit={handleCreateNotice}
          className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6"
        >
          <div>
          <h2 className="text-lg font-semibold">
            {editingNotice ? 'Edit official notice' : 'Create an official notice'}
          </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Fill in the details that will appear on the published notice.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-sm font-medium">Institution name</span>
              <input
                value={institutionName}
                onChange={(event) => setInstitutionName(event.target.value)}
                maxLength={150}
                required
                aria-label="Institution name"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-rose-950"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium">Address <span className="font-normal text-zinc-500">(optional)</span></span>
              <input
                value={institutionAddress}
                onChange={(event) => setInstitutionAddress(event.target.value)}
                maxLength={250}
                placeholder="Campus address"
                aria-label="Institution address"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-rose-950"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium">Date of issue</span>
              <input
                type="date"
                value={issueDate}
                onChange={(event) => setIssueDate(event.target.value)}
                required
                aria-label="Date of issue"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-rose-950"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium">Heading / title (subject)</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                required
                placeholder="What is this notice about?"
                aria-label="Notice heading or subject"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-rose-950"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Body of the notice</span>
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              maxLength={10000}
              required
              rows={7}
              placeholder="Include relevant dates, days, times, venue, and the people concerned."
              aria-label="Notice body"
              className="w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-rose-950"
            />
            <span className="block text-right text-xs tabular-nums text-zinc-500">
              {content.length}/10000
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-sm font-medium">Name / signature <span className="font-normal text-zinc-500">(optional)</span></span>
              <input
                value={signatoryName}
                onChange={(event) => setSignatoryName(event.target.value)}
                maxLength={120}
                placeholder="Authorized signatory"
                aria-label="Signatory name"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-rose-950"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium">Designation <span className="font-normal text-zinc-500">(optional)</span></span>
              <input
                value={designation}
                onChange={(event) => setDesignation(event.target.value)}
                maxLength={120}
                placeholder="e.g. Campus Chief"
                aria-label="Signatory designation"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-rose-950"
              />
            </label>
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {submitting ? (editingNotice ? 'Saving…' : 'Publishing…') : (
                editingNotice ? 'Save changes' : 'Publish notice'
              )}
            </button>
          </div>
        </form>
      )}

      {error && !showForm && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {notices.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-zinc-500 shadow-sm dark:bg-zinc-950">
          No official notices available.
        </p>
      ) : (
        <section aria-label="Published notices" className="space-y-5">
          {notices.map((notice) => (
            <div key={notice.id} className="mx-auto w-full max-w-3xl space-y-2">
              {(profile?.roles?.includes('admin') || (
                profile?.roles?.includes('staff') && notice.isOwner
              )) && (
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={Boolean(deletingNoticeId) || submitting}
                    onClick={() => handleEditNotice(notice)}
                    aria-label={`Edit notice: ${notice.title}`}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit notice
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(deletingNoticeId) || submitting}
                    onClick={() => handleDeleteNotice(notice)}
                    aria-label={`Delete notice: ${notice.title}`}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                    {deletingNoticeId === notice.id ? 'Deleting…' : 'Delete notice'}
                  </button>
                </div>
              )}
              <article className="border-4 border-double border-zinc-300 bg-[#fffdf7] p-6 text-zinc-900 shadow-sm sm:p-10">
              <header className="text-center font-serif">
                <h2 className="text-lg font-bold sm:text-xl">
                  {notice.institutionName || 'Amrit Science Campus'}
                </h2>
                {notice.institutionAddress && (
                  <p className="mt-1 text-sm text-zinc-700">{notice.institutionAddress}</p>
                )}
                <div className="mx-auto my-5 h-px max-w-md bg-zinc-300" />
                <p className="text-xl font-bold tracking-[0.2em]">NOTICE</p>
              </header>

              <p className="mt-5 text-right text-sm">
                <span className="font-semibold">Date of issue: </span>
                {formatNoticeDate(notice.issueDate, notice.createdAt)}
              </p>
              <h3 className="mt-6 text-center font-serif text-lg font-bold sm:text-xl">
                {notice.title}
              </h3>
              <p className="mt-6 whitespace-pre-wrap break-words font-serif text-[15px] leading-8">
                {notice.content}
              </p>

              {(notice.signatoryName || notice.designation) && (
                <footer className="mt-10 flex justify-end">
                  <div className="min-w-40 text-center font-serif">
                    {notice.signatoryName && (
                      <p className="border-b border-zinc-400 px-2 pb-2 text-sm italic">
                        {notice.signatoryName}
                      </p>
                    )}
                    {notice.designation && (
                      <p className="mt-2 text-sm font-semibold">{notice.designation}</p>
                    )}
                  </div>
                </footer>
              )}
              </article>
            </div>
          ))}
          {nextCursor && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-wait disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {loadingMore ? 'Loading…' : 'Load more notices'}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export default NoticePage
