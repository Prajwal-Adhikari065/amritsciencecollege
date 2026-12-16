import React, { useEffect, useRef, useState } from 'react'
import { Calendar, ImagePlus, Plus, Send, X } from 'lucide-react'
import { createEvent, getEvents } from '../services/campusApi'
import LoadingScreen from '../components/LoadingScreen'

const EventsPage = () => {
  const [events, setEvents] = useState([])
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [nextCursor, setNextCursor] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [error, setError] = useState('')
  const imageInputRef = useRef(null)

  useEffect(() => {
    const controller = new AbortController()

    getEvents({ signal: controller.signal })
      .then(({ items, nextCursor: cursor }) => {
        setEvents(items)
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
      const page = await getEvents({ cursor: nextCursor })
      setEvents((current) => [...current, ...page.items])
      setNextCursor(page.nextCursor)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    if (!imagePreview) return undefined
    return () => URL.revokeObjectURL(imagePreview)
  }, [imagePreview])

  useEffect(() => {
    if (!selectedEvent) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedEvent(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedEvent])

  const clearImage = () => {
    setImageFile(null)
    setImagePreview('')
  }

  const handleImageSelection = (event) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WebP event poster.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Event posters must be 5 MB or smaller.')
      return
    }

    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
    setError('')
  }

  const handleCreateEvent = async (event) => {
    event.preventDefault()
    if (!title.trim() && !imageFile) {
      setError('Add an event title or upload an event poster.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const createdEvent = await createEvent({
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        startsAt: startsAt ? new Date(startsAt).toISOString() : '',
        image: imageFile,
      })
      setEvents((current) => [createdEvent, ...current])
      clearImage()
      setTitle('')
      setDescription('')
      setCategory('')
      setStartsAt('')
      setShowForm(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <LoadingScreen />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Calendar className="h-5 w-5 text-rose-500" />
          <span>Events</span>
        </h1>
        <button
          type="button"
          onClick={() => setShowForm((open) => !open)}
          className="flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-rose-600"
        >
          <Plus className="h-4 w-4" />
          <span>{showForm ? 'Cancel' : 'Create event'}</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreateEvent} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
          <div>
            <h2 className="font-semibold">New event</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Upload a ready-made event poster, or add event details below.
            </p>
          </div>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageSelection}
            className="sr-only"
          />
          {imagePreview ? (
            <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
              <img src={imagePreview} alt="Event poster preview" className="max-h-80 w-full object-contain" />
              <button
                type="button"
                onClick={clearImage}
                aria-label="Remove event poster"
                className="absolute right-2 top-2 rounded-full bg-black/70 p-2 text-white hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 px-4 py-6 text-sm font-medium text-zinc-600 transition hover:border-rose-400 hover:bg-rose-50/50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-rose-950/20"
            >
              <ImagePlus className="h-5 w-5 text-rose-500" />
              Upload event poster (JPG, PNG, or WebP · max 5 MB)
            </button>
          )}
          {imagePreview && (
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={submitting}
              className="text-sm font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400"
            >
              Replace poster
            </button>
          )}
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required={!imageFile}
            maxLength={200}
            placeholder={imageFile ? 'Event title (optional with a poster)' : 'Event title'}
            aria-label="Event title"
            className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
          />
          <input value={category} onChange={(event) => setCategory(event.target.value)} maxLength={100} placeholder="Category (optional)" className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900" />
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} aria-label="Event date and time" className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900" />
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={10000} placeholder="Event description (optional)" className="h-24 w-full resize-none rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900" />
          <div className="flex justify-end">
            <button type="submit" disabled={submitting} className="flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-600 disabled:opacity-50">
              <Send className="h-4 w-4" />
              {submitting ? 'Publishing…' : 'Publish'}
            </button>
          </div>
        </form>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {events.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-zinc-500 shadow-sm dark:bg-zinc-950">No events available.</p>
      ) : (
        <section className="space-y-4">
          {events.map((event) => (
            <article key={event.id} className="space-y-2 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
              {event.imageUrl && (
                <img
                  src={event.imageUrl}
                  alt={event.title || 'Event poster'}
                  loading="lazy"
                  className="max-h-72 w-full rounded-xl bg-zinc-50 object-contain dark:bg-zinc-900"
                />
              )}
              {event.category && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{event.category}</p>}
              {event.title && <h2 className="text-lg font-semibold">{event.title}</h2>}
              {event.startsAt && <p className="text-xs text-zinc-500">{new Date(event.startsAt).toLocaleString()}</p>}
              {event.description && (
                <p className="line-clamp-2 whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-400">
                  {event.description}
                </p>
              )}
              <button
                type="button"
                onClick={() => setSelectedEvent(event)}
                aria-label={`See more about ${event.title || 'this event'}`}
                className="pt-1 text-sm font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400"
              >
                See more
              </button>
            </article>
          ))}
          {nextCursor && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-wait disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {loadingMore ? 'Loading…' : 'Load more events'}
              </button>
            </div>
          )}
        </section>
      )}

      {selectedEvent && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedEvent(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-details-title"
            className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-zinc-100 bg-white/95 px-5 py-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
              <h2 id="event-details-title" className="text-lg font-semibold">Event details</h2>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Close event details"
                className="rounded-full bg-zinc-100 p-2 text-zinc-600 transition hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            {selectedEvent.imageUrl && (
              <div className="bg-zinc-50 dark:bg-zinc-900">
                <img
                  src={selectedEvent.imageUrl}
                  alt={selectedEvent.title || 'Event poster'}
                  className="max-h-[55vh] w-full object-contain"
                />
              </div>
            )}
            <div className="space-y-4 p-5 sm:p-7">
              {selectedEvent.category && (
                <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                  {selectedEvent.category}
                </p>
              )}
              {selectedEvent.title && (
                <h3 className="text-xl font-bold">{selectedEvent.title}</h3>
              )}
              {selectedEvent.startsAt && (
                <p className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                  <Calendar className="h-4 w-4" />
                  {new Date(selectedEvent.startsAt).toLocaleString()}
                </p>
              )}
              {selectedEvent.description && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold">About this event</h3>
                  <p className="whitespace-pre-wrap break-words text-sm leading-7 text-zinc-700 dark:text-zinc-300">
                    {selectedEvent.description}
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default EventsPage
