import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { IdCard, KeyRound, LogOut, Moon, Sun, UserRound } from 'lucide-react'
import { updateProfile } from '../services/campusApi'
import useProfileData from '../hooks/useProfileData'
import LoadingScreen from '../components/LoadingScreen'
import { supabase } from '../lib/supabase'

const SettingsPage = () => {
  const navigate = useNavigate()
  const {
    profile,
    setProfile,
    verificationStatus,
    accountEmail,
    avatarUrl,
    loading,
    error,
    setError,
  } = useProfileData({ includeAccountEmail: true })
  const [activeSection, setActiveSection] = useState('edit-profile')
  const [isDark, setIsDark] = useState(
    () => document.documentElement.classList.contains('dark')
  )
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [securityMessage, setSecurityMessage] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState('')
  const avatarPreviewUrl = useRef('')

  useEffect(() => () => {
    if (avatarPreviewUrl.current) URL.revokeObjectURL(avatarPreviewUrl.current)
  }, [])

  const sections = [
    {
      title: 'Your account',
      items: [
        { id: 'edit-profile', label: 'Edit profile', icon: UserRound },
        { id: 'personal-details', label: 'Personal details', icon: IdCard },
      ],
    },
    {
      title: 'How you use the app',
      items: [{ id: 'appearance', label: 'Appearance', icon: isDark ? Moon : Sun }],
    },
    {
      title: 'Login and security',
      items: [{ id: 'login-security', label: 'Login and security', icon: KeyRound }],
    },
    ...(verificationStatus !== 'verified'
      ? [{
          title: 'Account status',
          items: [{ id: 'verification', label: 'Student ID verification', icon: IdCard }],
        }]
      : []),
  ]

  const activeItem = sections.flatMap((section) => section.items)
    .find((item) => item.id === activeSection) || sections[0].items[0]

  const handleThemeChange = () => {
    const nextIsDark = !isDark
    setIsDark(nextIsDark)
    document.documentElement.classList.toggle('dark', nextIsDark)
    localStorage.setItem('theme', nextIsDark ? 'dark' : 'light')
  }

  const handleAvatarChange = (event) => {
    const file = event.currentTarget.files?.[0]
    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WebP profile picture.')
      event.currentTarget.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile pictures must be 5 MB or smaller.')
      event.currentTarget.value = ''
      return
    }

    if (avatarPreviewUrl.current) URL.revokeObjectURL(avatarPreviewUrl.current)
    avatarPreviewUrl.current = URL.createObjectURL(file)
    setAvatarPreview(avatarPreviewUrl.current)
    setAvatarFile(file)
    setError('')
  }

  const handleEditProfileSubmit = async (event) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const updates = { bio: String(formData.get('bio') || '').trim() }

    setSaving(true)
    setError('')
    setMessage('')
    try {
      setProfile(await updateProfile({ ...updates, ...(avatarFile ? { avatar: avatarFile } : {}) }))
      setAvatarFile(null)
      setAvatarPreview('')
      if (avatarPreviewUrl.current) URL.revokeObjectURL(avatarPreviewUrl.current)
      avatarPreviewUrl.current = ''
      setMessage('Profile saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const handlePersonalDetailsSubmit = async (event) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const updates = Object.fromEntries(
      ['name', 'username', 'program', 'college'].map((field) => [
        field,
        String(formData.get(field) || '').trim(),
      ])
    )

    setSaving(true)
    setError('')
    setMessage('')
    try {
      setProfile(await updateProfile(updates))
      setMessage('Personal details saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const handleSecurityPreview = (event) => {
    event.preventDefault()
    setSecurityMessage('This is a frontend preview. Account security changes are not connected yet.')
    event.currentTarget.reset()
  }

  const handlePasswordPreview = (event) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const currentPassword = String(formData.get('currentPassword') || '')
    const newPassword = String(formData.get('newPassword') || '')
    const confirmPassword = String(formData.get('confirmPassword') || '')

    if (!currentPassword) {
      setSecurityMessage('Enter your current password to continue.')
      return
    }
    if (newPassword.length < 8) {
      setSecurityMessage('New passwords must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setSecurityMessage('The new passwords do not match.')
      return
    }

    setSecurityMessage('This is a frontend preview. Your password has not been changed.')
    event.currentTarget.reset()
  }

  const handleSignOut = async () => {
    if (!supabase || signingOut) return
    setSigningOut(true)
    const { error } = await supabase.auth.signOut()
    setSigningOut(false)
    if (error) {
      setSecurityMessage(error.message || 'Unable to log out. Please try again.')
      return
    }
    navigate('/login', { replace: true })
  }

  if (loading) return <LoadingScreen />

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Settings</h1>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="grid gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <aside aria-label="Settings sections" className="space-y-5">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="mb-2 px-3 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {section.title}
              </h2>
              <nav className="flex gap-2 overflow-x-auto md:flex-col">
                {section.items.map((item) => {
                  const Icon = item.icon
                  const isActive = item.id === activeSection
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        setActiveSection(item.id)
                        setMessage('')
                        setSecurityMessage('')
                      }}
                      className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition md:w-full ${
                        isActive
                          ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                          : 'text-zinc-600 hover:bg-white dark:text-zinc-400 dark:hover:bg-zinc-950'
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {item.label}
                    </button>
                  )
                })}
              </nav>
            </section>
          ))}
        </aside>

        <main className="min-w-0">
          <h2 className="mb-4 text-lg font-semibold">{activeItem.label}</h2>

          {activeSection === 'edit-profile' && (
            <form onSubmit={handleEditProfileSubmit} className="space-y-5 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
              <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-zinc-100 p-4 dark:bg-zinc-900">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-rose-100 text-2xl font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                  {(avatarPreview || avatarUrl) ? (
                    <img src={avatarPreview || avatarUrl} alt="Profile preview" className="h-full w-full object-cover" />
                  ) : (
                    (profile?.name || 'C').trim().slice(0, 1).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{profile?.name || 'Campus member'}</p>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">JPG, PNG, or WebP. Maximum 5 MB.</p>
                  <input
                    id="profile-picture"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarChange}
                    className="sr-only"
                  />
                  <label
                    htmlFor="profile-picture"
                    className="mt-2 inline-flex cursor-pointer rounded-lg bg-white px-3 py-1.5 text-sm font-medium hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                  >
                    Choose photo
                  </label>
                </div>
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Bio</span>
                <textarea
                  name="bio"
                  defaultValue={profile?.bio || ''}
                  maxLength={150}
                  rows={4}
                  placeholder="Write a little about yourself"
                  className="w-full resize-y rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                />
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Up to 150 characters</span>
              </label>
              {message && <p role="status" className="text-sm text-green-700">{message}</p>}
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          )}

          {activeSection === 'personal-details' && (
            <form onSubmit={handlePersonalDetailsSubmit} className="space-y-5 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
              {[
                ['name', 'Name'],
                ['username', 'Username'],
                ['program', 'Program'],
                ['college', 'College'],
              ].map(([field, label]) => (
                <label key={field} className="block space-y-1.5">
                  <span className="text-sm font-medium">{label}</span>
                  <input
                    name={field}
                    defaultValue={profile?.[field] || ''}
                    maxLength={field === 'username' ? 30 : undefined}
                    autoCapitalize={field === 'username' ? 'none' : undefined}
                    spellCheck={field === 'username' ? false : undefined}
                    className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                  />
                  {field === 'username' && (
                    <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                      3–30 lowercase letters, numbers, underscores, or periods.
                    </span>
                  )}
                </label>
              ))}
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Email</span>
                <input
                  value={accountEmail}
                  readOnly
                  className="w-full rounded-xl bg-zinc-100 p-3 text-sm text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"
                />
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Manage your email under Login and security.</span>
              </label>
              {message && <p role="status" className="text-sm text-green-700">{message}</p>}
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save details'}
                </button>
              </div>
            </form>
          )}

          {activeSection === 'appearance' && (
            <section className="flex items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  {isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Dark mode</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {isDark ? 'On' : 'Off'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                aria-label="Toggle dark mode"
                onClick={handleThemeChange}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 dark:focus:ring-offset-zinc-950 ${
                  isDark ? 'bg-rose-500' : 'bg-zinc-300'
                }`}
              >
                <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${isDark ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </section>
          )}

          {activeSection === 'login-security' && (
            <div className="space-y-5">
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">
                    <LogOut className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Log out</h3>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                      Sign out of this device.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:opacity-50"
                >
                  {signingOut ? 'Logging out…' : 'Log out'}
                </button>
              </section>

              <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
                <div>
                  <h3 className="font-semibold">Change email</h3>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Enter your current password to preview this security step. This form does not save changes.
                  </p>
                </div>
                <form onSubmit={handleSecurityPreview} className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">New email</span>
                    <input
                      name="newEmail"
                      type="email"
                      required
                      autoComplete="email"
                      className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">Current password</span>
                    <input
                      name="currentPassword"
                      type="password"
                      required
                      autoComplete="current-password"
                      className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                    />
                  </label>
                  <button type="submit" className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">
                    Preview email change
                  </button>
                </form>
              </section>

              <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
                <div>
                  <h3 className="font-semibold">Change password</h3>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Password updates are not connected and will not be saved.
                  </p>
                </div>
                <form onSubmit={handlePasswordPreview} className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">Current password</span>
                    <input
                      name="currentPassword"
                      type="password"
                      required
                      autoComplete="current-password"
                      className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">New password</span>
                    <input
                      name="newPassword"
                      type="password"
                      required
                      autoComplete="new-password"
                      className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">Confirm new password</span>
                    <input
                      name="confirmPassword"
                      type="password"
                      required
                      autoComplete="new-password"
                      className="w-full rounded-xl bg-zinc-100 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-zinc-900"
                    />
                  </label>
                  <button type="submit" className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900">
                    Preview password change
                  </button>
                </form>
              </section>
              {securityMessage && <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">{securityMessage}</p>}
            </div>
          )}

          {activeSection === 'verification' && verificationStatus !== 'verified' && (
            <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-zinc-950">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Student ID status: <span className="font-semibold text-zinc-900 dark:text-zinc-100">{verificationStatus || 'Not submitted'}</span>
              </p>
              <Link to="/verify-student" className="inline-flex rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800">
                Open student verification
              </Link>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}

export default SettingsPage
