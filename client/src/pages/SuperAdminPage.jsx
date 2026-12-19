import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getSuperAdminDashboard,
  listSuperAdminAccounts,
  changeSuperAdminAccountRole,
  updateSuperAdminAccountSuspension,
  sendSuperAdminPasswordReset,
  getSuperAdminAccountIdCard,
} from '../services/campusApi'
import LoadingScreen from '../components/LoadingScreen'

const roles = ['student', 'staff', 'admin', 'verification_reviewer', 'super_admin']

const SuperAdminPage = () => {
  const [dashboard, setDashboard] = useState(null)
  const [accounts, setAccounts] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [roleConfirmation, setRoleConfirmation] = useState(null)
  const [resetConfirmation, setResetConfirmation] = useState(null)
  const [idCardConfirmation, setIdCardConfirmation] = useState(null)
  const [idCardPreview, setIdCardPreview] = useState(null)
  const [confirmationText, setConfirmationText] = useState('')
  const [confirmationReason, setConfirmationReason] = useState('')

  const formatRole = (role) => ({
    student: 'Student',
    staff: 'Staff',
    admin: 'Admin',
    verification_reviewer: 'Verification Reviewer',
    super_admin: 'Super Admin',
  })[role] || role

  const getRoleConfirmationText = (account, role, action) => (
    `${action === 'grant' ? 'Grant' : 'Revoke'} ${formatRole(role)}`
  )

  const loadDashboard = async (signal) => {
    try {
      setDashboard(await getSuperAdminDashboard({ signal }))
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message)
    }
  }

  const loadAccounts = async (signal, query = '') => {
    try {
      setAccounts(await listSuperAdminAccounts(query, { signal }))
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      loadDashboard(controller.signal),
      loadAccounts(controller.signal),
    ]).finally(() => setLoading(false))
    return () => controller.abort()
  }, [])

  const openRoleConfirmation = (account, role, action) => {
    setRoleConfirmation({ account, role, action })
    setConfirmationText('')
    setConfirmationReason('')
    setError('')
  }

  const changeRole = async () => {
    if (!roleConfirmation) return
    const { account, role, action } = roleConfirmation
    const expectedText = getRoleConfirmationText(account, role, action)
    if (confirmationText.trim() !== expectedText) {
      setError(`Type exactly: ${expectedText}`)
      return
    }
    if (!confirmationReason.trim()) {
      setError('Enter a reason for this role change.')
      return
    }

    const reason = confirmationReason.trim()
    setBusyId(account.id)
    setError('')
    setMessage('')
    try {
      await changeSuperAdminAccountRole(account.id, { role, action, reason })
      setMessage(`Role ${action}ed: ${role}`)
      setRoleConfirmation(null)
      setConfirmationText('')
      setConfirmationReason('')
      await loadAccounts(undefined, search)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  const toggleSuspension = async (account) => {
    const reason = window.prompt(
      account.suspended
        ? `Reason for unsuspending ${account.email || account.id}`
        : `Reason for suspending ${account.email || account.id}`,
      ''
    )
    if (reason === null) return

    setBusyId(account.id)
    setError('')
    setMessage('')
    try {
      await updateSuperAdminAccountSuspension(account.id, {
        suspended: !account.suspended,
        reason,
      })
      setMessage(account.suspended ? 'Account unsuspended.' : 'Account suspended.')
      await loadAccounts(undefined, search)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  const openPasswordResetConfirmation = (account) => {
    setResetConfirmation(account)
    setConfirmationText('')
    setError('')
  }

  const openIdCardConfirmation = (account) => {
    setIdCardConfirmation(account)
    setConfirmationText('')
    setConfirmationReason('')
    setError('')
  }

  const openIdCard = async () => {
    if (!idCardConfirmation) return
    if (confirmationText.trim() !== 'View ID Card') {
      setError('Type exactly: View ID Card')
      return
    }
    if (!confirmationReason.trim()) {
      setError('Enter a reason for viewing this student ID.')
      return
    }

    setBusyId(idCardConfirmation.id)
    setError('')
    try {
      const preview = await getSuperAdminAccountIdCard(idCardConfirmation.id, {
        reason: confirmationReason.trim(),
      })
      setIdCardPreview({
        account: idCardConfirmation,
        ...preview,
      })
      setIdCardConfirmation(null)
      setConfirmationText('')
      setConfirmationReason('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  const sendPasswordReset = async () => {
    if (!resetConfirmation) return
    const account = resetConfirmation
    if (confirmationText.trim() !== 'Reset Password') {
      setError('Type exactly: Reset Password')
      return
    }

    setBusyId(account.id)
    setError('')
    setMessage('')
    try {
      await sendSuperAdminPasswordReset(account.id)
      setMessage(`Password reset email sent to ${account.email}.`)
      setResetConfirmation(null)
      setConfirmationText('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  const runSearch = async (event) => {
    event.preventDefault()
    setError('')
    await loadAccounts(undefined, search)
  }

  if (loading) return <LoadingScreen />

  const totals = dashboard?.totals || {}

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 py-8 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-rose-600">Owner-only controls</p>
          <h1 className="mt-1 text-3xl font-bold">Super Admin</h1>
        </div>
        <div className="flex gap-2">
          <Link to="/" className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-600">
            Return to app
          </Link>
          <Link to="/admin/verification" className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium dark:bg-zinc-900">
            Verify students
          </Link>
          <Link to="/admin/post-reports" className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium dark:bg-zinc-900">
            Review reports
          </Link>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950 dark:text-green-200">{message}</p>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ['Accounts', totals.accounts],
          ['Auth accounts', totals.authAccounts],
          ['Pending IDs', totals.pendingVerifications],
          ['Open reports', totals.openReports],
          ['Posts', totals.posts],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-950">
            <p className="text-sm text-zinc-500">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value ?? 0}</p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Account control</h2>
            <p className="mt-1 text-sm text-zinc-500">Manage roles, suspension, and password recovery.</p>
          </div>
          <form onSubmit={runSearch} className="flex gap-2">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search email or name"
              className="rounded-xl bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900"
            />
            <button type="submit" className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">
              Search
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-2 py-3">Account</th>
                <th className="px-2 py-3">Status</th>
                <th className="px-2 py-3">Roles</th>
                <th className="px-2 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id} className="border-t border-zinc-100 dark:border-zinc-900">
                  <td className="px-2 py-3">
                    <p className="font-medium">{account.displayName || account.email || 'Campus account'}</p>
                    <p className="text-xs text-zinc-500">{account.email}</p>
                  </td>
                  <td className="px-2 py-3">
                    {account.suspended ? 'Suspended' : account.verificationStatus === 'verified' ? 'Verified student' : 'Active'}
                  </td>
                  <td className="px-2 py-3">
                    <div className="flex flex-wrap gap-1">
                      {account.roles.map((role) => (
                        <span key={role} className="rounded-full bg-zinc-100 px-2 py-1 text-xs dark:bg-zinc-900">{role}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-2 py-3">
                    <div className="flex flex-wrap gap-2">
                      {roles.map((role) => (
                        <span key={role} className="flex gap-1">
                          {account.roles.includes(role) ? (
                            <button type="button" disabled={busyId === account.id} onClick={() => openRoleConfirmation(account, role, 'revoke')} className="rounded-lg bg-zinc-100 px-2 py-1 text-xs hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-900">
                              Revoke {role}
                            </button>
                          ) : (
                            <button type="button" disabled={busyId === account.id} onClick={() => openRoleConfirmation(account, role, 'grant')} className="rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-950 dark:text-rose-300">
                              Grant {role}
                            </button>
                          )}
                        </span>
                      ))}
                      <button type="button" disabled={busyId === account.id} onClick={() => toggleSuspension(account)} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-50">
                        {account.suspended ? 'Unsuspend' : 'Suspend'}
                      </button>
                      <button type="button" disabled={busyId === account.id || !account.email} onClick={() => openPasswordResetConfirmation(account)} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-50">
                        Password reset
                      </button>
                      <button type="button" disabled={busyId === account.id} onClick={() => openIdCardConfirmation(account)} className="rounded-lg border border-amber-300 px-2 py-1 text-xs text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950">
                        View ID card
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
        <h2 className="text-lg font-semibold">Recent owner actions</h2>
        <div className="mt-3 space-y-2">
          {(dashboard?.recentAudit || []).map((entry) => (
            <article key={entry.id} className="rounded-xl bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
              <p className="font-medium">{entry.action}</p>
              {entry.reason && <p className="mt-1 text-zinc-500">{entry.reason}</p>}
              <p className="mt-1 text-xs text-zinc-500">{new Date(entry.created_at).toLocaleString()}</p>
            </article>
          ))}
          {(dashboard?.recentAudit || []).length === 0 && (
            <p className="text-sm text-zinc-500">No owner actions recorded yet.</p>
          )}
        </div>
      </section>

      {roleConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-confirmation-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busyId) setRoleConfirmation(null)
          }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-950">
            <p className="text-sm font-medium text-rose-600">
              {roleConfirmation.action === 'grant' ? 'Grant access' : 'Remove access'}
            </p>
            <h2 id="role-confirmation-title" className="mt-1 text-xl font-bold">
              Confirm role change
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              Account: {roleConfirmation.account.email || roleConfirmation.account.displayName || roleConfirmation.account.id}
            </p>

            <div className="mt-5 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">
                  Type: {getRoleConfirmationText(roleConfirmation.account, roleConfirmation.role, roleConfirmation.action)}
                </span>
                <input
                  value={confirmationText}
                  onChange={(event) => setConfirmationText(event.target.value)}
                  autoComplete="off"
                  placeholder={getRoleConfirmationText(roleConfirmation.account, roleConfirmation.role, roleConfirmation.action)}
                  className="w-full rounded-xl bg-zinc-100 px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Reason</span>
                <textarea
                  value={confirmationReason}
                  onChange={(event) => setConfirmationReason(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Explain why this access is being changed"
                  className="w-full resize-y rounded-xl bg-zinc-100 px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                />
                <span className="text-xs text-zinc-500">{confirmationReason.length}/500</span>
              </label>

              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRoleConfirmation(null)}
                  disabled={busyId === roleConfirmation.account.id}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={changeRole}
                  disabled={busyId === roleConfirmation.account.id}
                  className="rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
                >
                  {busyId === roleConfirmation.account.id ? 'Saving…' : 'Confirm change'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {resetConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-confirmation-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busyId) setResetConfirmation(null)
          }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-950">
            <p className="text-sm font-medium text-rose-600">Send recovery email</p>
            <h2 id="reset-confirmation-title" className="mt-1 text-xl font-bold">
              Confirm password reset
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              Account: {resetConfirmation.email || resetConfirmation.displayName || resetConfirmation.id}
            </p>

            <div className="mt-5 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Type: Reset Password</span>
                <input
                  value={confirmationText}
                  onChange={(event) => setConfirmationText(event.target.value)}
                  autoComplete="off"
                  placeholder="Reset Password"
                  className="w-full rounded-xl bg-zinc-100 px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                />
              </label>

              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetConfirmation(null)
                    setConfirmationText('')
                    setError('')
                  }}
                  disabled={busyId === resetConfirmation.id}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={sendPasswordReset}
                  disabled={busyId === resetConfirmation.id}
                  className="rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
                >
                  {busyId === resetConfirmation.id ? 'Sending…' : 'Send reset email'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {idCardConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="id-card-confirmation-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busyId) setIdCardConfirmation(null)
          }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-950">
            <p className="text-sm font-medium text-amber-700 dark:text-amber-300">Sensitive legal/owner access</p>
            <h2 id="id-card-confirmation-title" className="mt-1 text-xl font-bold">
              Confirm student ID view
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              Account: {idCardConfirmation.email || idCardConfirmation.displayName || idCardConfirmation.id}
            </p>

            <div className="mt-5 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Type: View ID Card</span>
                <input
                  value={confirmationText}
                  onChange={(event) => setConfirmationText(event.target.value)}
                  autoComplete="off"
                  placeholder="View ID Card"
                  className="w-full rounded-xl bg-zinc-100 px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 dark:bg-zinc-900"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Reason for viewing</span>
                <textarea
                  value={confirmationReason}
                  onChange={(event) => setConfirmationReason(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Legal request, incident, appeal, or other documented reason"
                  className="w-full resize-y rounded-xl bg-zinc-100 px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 dark:bg-zinc-900"
                />
                <span className="text-xs text-zinc-500">{confirmationReason.length}/500</span>
              </label>

              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIdCardConfirmation(null)
                    setConfirmationText('')
                    setConfirmationReason('')
                    setError('')
                  }}
                  disabled={busyId === idCardConfirmation.id}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={openIdCard}
                  disabled={busyId === idCardConfirmation.id}
                  className="rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {busyId === idCardConfirmation.id ? 'Opening…' : 'Open student ID'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {idCardPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="id-card-preview-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIdCardPreview(null)
          }}
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-auto rounded-2xl bg-white p-4 shadow-xl dark:bg-zinc-950">
            <div className="mb-3 flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-amber-700 dark:text-amber-300">Sensitive document</p>
                <h2 id="id-card-preview-title" className="text-lg font-bold">
                  {idCardPreview.account.email || idCardPreview.account.displayName || 'Student ID'}
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Status: {idCardPreview.submissionStatus || 'unknown'} · Access URL expires in 60 seconds
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIdCardPreview(null)}
                className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Close
              </button>
            </div>
            <div className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-900">
              <img
                src={idCardPreview.previewUrl}
                alt="Student ID card"
                referrerPolicy="no-referrer"
                className="mx-auto max-h-[70vh] max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

export default SuperAdminPage
