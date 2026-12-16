import React, { useCallback, useEffect, useState } from 'react'
import { Check, Search, UserRoundPlus, UserRoundX, X } from 'lucide-react'
import {
  getFriends,
  removeFriend,
  respondToFriendRequest,
  searchFriends,
  sendFriendRequest,
} from '../services/campusApi'
import { supabase } from '../lib/supabase'

const getAvatarUrl = (path) => (
  path && supabase
    ? supabase.storage.from('profile-pictures').getPublicUrl(path).data.publicUrl
    : ''
)

const PersonAvatar = ({ person, size = 'h-9 w-9' }) => {
  const image = getAvatarUrl(person.avatarPath)
  return (
    <span className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-200 text-sm font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300`}>
      {image ? (
        <img src={image} alt="" className="h-full w-full object-cover" />
      ) : (person.name || 'C').slice(0, 1).toUpperCase()}
    </span>
  )
}

const FriendsPanel = ({ forceOpen = false, onClose }) => {
  const [friendData, setFriendData] = useState({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
  })
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const loadFriends = useCallback(async (signal) => {
    setFriendData(await getFriends(signal ? { signal } : undefined))
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    getFriends({ signal: controller.signal })
      .then((data) => {
        if (active) setFriendData(data)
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

  useEffect(() => {
    const trimmedQuery = query.trim()
    if (trimmedQuery.length < 2) return undefined
    const controller = new AbortController()
    const timeoutId = window.setTimeout(async () => {
      setSearchLoading(true)
      try {
        setResults(await searchFriends(trimmedQuery, { signal: controller.signal }))
      } catch (requestError) {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false)
      }
    }, 250)
    return () => {
      window.clearTimeout(timeoutId)
      controller.abort()
    }
  }, [query])

  const runAction = async (id, action, successMessage) => {
    setBusyId(id)
    setError('')
    setStatus('')
    try {
      await action()
      await loadFriends()
      setStatus(successMessage)
      return true
    } catch (requestError) {
      setError(requestError.message)
      return false
    } finally {
      setBusyId('')
    }
  }

  const closeDialog = () => {
    setIsDialogOpen(false)
    if (forceOpen) onClose?.()
  }

  const sendRequest = async (person) => {
    const sent = await runAction(
      person.userId,
      () => sendFriendRequest(person.userId),
      `Friend request sent to ${person.name}.`
    )
    if (sent) setResults((current) => current.filter(({ userId }) => userId !== person.userId))
  }

  const removeConnection = (friend) => {
    if (!window.confirm(`Remove ${friend.name} from your friends?`)) return
    runAction(friend.id, () => removeFriend(friend.id), `${friend.name} was removed from your friends.`)
  }

  const isOpen = forceOpen || isDialogOpen

  return (
    <>
      <aside className="hidden rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-950 lg:sticky lg:top-6 lg:block">
        <header className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Friends <span className="text-xs font-normal text-zinc-500">({friendData.friends.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => setIsDialogOpen(true)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/40"
          >
            Find people
          </button>
        </header>
        {error && <p role="alert" className="mb-3 text-xs text-red-600">{error}</p>}
        {loading ? (
          <p className="text-sm text-zinc-500">Loading friends…</p>
        ) : friendData.friends.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Your friends will appear here.</p>
        ) : (
          <ul className="space-y-2">
            {friendData.friends.slice(0, 6).map((friend) => (
              <li key={friend.id || friend.userId} className="flex min-w-0 items-center gap-2.5">
                <PersonAvatar person={friend} size="h-8 w-8" />
                <span className="min-w-0 flex-1 truncate text-sm">{friend.name}</span>
              </li>
            ))}
          </ul>
        )}
        {friendData.friends.length > 6 && (
          <p className="mt-2 text-xs text-zinc-500">and {friendData.friends.length - 6} more</p>
        )}
        {(friendData.incomingRequests.length > 0 || friendData.outgoingRequests.length > 0) && (
          <button
            type="button"
            onClick={() => setIsDialogOpen(true)}
            className="mt-3 w-full rounded-lg bg-zinc-100 px-3 py-2 text-left text-xs font-medium hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800"
          >
            {friendData.incomingRequests.length} incoming · {friendData.outgoingRequests.length} sent requests
          </button>
        )}
      </aside>

      {isOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDialog()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="friends-dialog-title"
            className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-zinc-950"
          >
            <header className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
              <h2 id="friends-dialog-title" className="font-semibold">Friends</h2>
              <button
                type="button"
                onClick={closeDialog}
                aria-label="Close friends"
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="min-h-0 space-y-4 overflow-y-auto p-4">
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
              {status && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{status}</p>}

              <section>
                <h3 className="mb-2 text-sm font-semibold">Find campus members</h3>
                <label className="flex items-center gap-2 rounded-xl bg-zinc-100 px-3 dark:bg-zinc-900">
                  <Search className="h-4 w-4 shrink-0 text-zinc-500" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setResults([])
                      setError('')
                      setSearchLoading(false)
                      setQuery(event.target.value)
                    }}
                    placeholder="Search by name"
                    aria-label="Search campus members by name"
                    className="min-h-11 w-full bg-transparent text-sm outline-none placeholder:text-zinc-500"
                  />
                </label>
                {query.trim().length >= 2 && (
                  <div className="mt-2">
                    {searchLoading ? (
                      <p className="py-2 text-sm text-zinc-500">Searching…</p>
                    ) : results.length === 0 ? (
                      <p className="py-2 text-sm text-zinc-500">No members found or all matching members are already connected.</p>
                    ) : (
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {results.map((person) => (
                          <li key={person.userId} className="flex items-center gap-3 py-2">
                            <PersonAvatar person={person} />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{person.name}</span>
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => sendRequest(person)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              <UserRoundPlus className="h-4 w-4" />
                              Add
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>

              {loading ? (
                <p className="text-sm text-zinc-500">Loading friends…</p>
              ) : (
                <>
                  {friendData.incomingRequests.length > 0 && (
                    <section>
                      <h3 className="mb-2 text-sm font-semibold">Friend requests ({friendData.incomingRequests.length})</h3>
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {friendData.incomingRequests.map((request) => (
                          <li key={request.id} className="flex items-center gap-3 py-2">
                            <PersonAvatar person={request} />
                            <span className="min-w-0 flex-1 truncate text-sm">{request.name}</span>
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => runAction(request.id, () => respondToFriendRequest(request.id, 'accepted'), `You and ${request.name} are now friends.`)}
                              aria-label={`Accept ${request.name}'s request`}
                              className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 dark:text-emerald-400 dark:hover:bg-emerald-950"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => runAction(request.id, () => respondToFriendRequest(request.id, 'declined'), 'Friend request declined.')}
                              aria-label={`Decline ${request.name}'s request`}
                              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-900"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {friendData.outgoingRequests.length > 0 && (
                    <section>
                      <h3 className="mb-2 text-sm font-semibold">Sent requests ({friendData.outgoingRequests.length})</h3>
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {friendData.outgoingRequests.map((request) => (
                          <li key={request.id} className="flex items-center gap-3 py-2">
                            <PersonAvatar person={request} />
                            <span className="min-w-0 flex-1 truncate text-sm">{request.name}</span>
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => runAction(request.id, () => removeFriend(request.id), 'Friend request cancelled.')}
                              aria-label={`Cancel request to ${request.name}`}
                              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-900"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  <section>
                    <h3 className="mb-2 text-sm font-semibold">Your friends ({friendData.friends.length})</h3>
                    {friendData.friends.length === 0 ? (
                      <p className="text-sm text-zinc-500">You have not added any friends yet.</p>
                    ) : (
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {friendData.friends.map((friend) => (
                          <li key={friend.id || friend.userId} className="flex items-center gap-3 py-2">
                            <PersonAvatar person={friend} />
                            <span className="min-w-0 flex-1 truncate text-sm">{friend.name}</span>
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => removeConnection(friend)}
                              aria-label={`Remove ${friend.name} from friends`}
                              className="rounded-lg p-2 text-zinc-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40"
                            >
                              <UserRoundX className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}

export default FriendsPanel
