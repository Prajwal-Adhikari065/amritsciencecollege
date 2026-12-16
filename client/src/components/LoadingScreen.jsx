import { useState } from 'react'

let startupSplashShown = false

const LoadingScreen = ({ deferStartup = false }) => {
  const [isStartup] = useState(() => {
    if (deferStartup || startupSplashShown) return false
    startupSplashShown = true
    return true
  })

  if (!isStartup) {
    return (
      <div className="w-full py-3" role="status" aria-label="Loading">
        <div className="campus-loading-track">
          <span className="campus-loading-indicator" />
        </div>
        <span className="sr-only">Loading…</span>
      </div>
    )
  }

  return (
    <main
      role="status"
      aria-label="Loading Amrit Science Campus"
      className="fixed inset-0 z-[100] flex min-h-screen items-center justify-center bg-black"
    >
      <div className="flex flex-col items-center gap-8">
        <img
          src="/amrit-science-campus-logo.svg"
          alt="Amrit Science Campus"
          width="238"
          height="146"
          fetchPriority="high"
          className="h-auto w-40 animate-pulse object-contain sm:w-48"
        />
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-rose-500 motion-reduce:animate-none"
        />
      </div>
    </main>
  )
}

export default LoadingScreen
