import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

const RouteProgressBar = () => {
  const { pathname, search } = useLocation()
  const previousLocation = useRef(`${pathname}${search}`)
  const [visible, setVisible] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const currentLocation = `${pathname}${search}`
    if (previousLocation.current === currentLocation) return undefined

    previousLocation.current = currentLocation
    setVisible(true)
    setProgress(12)
    const progressTimer = window.setInterval(() => {
      setProgress((current) => Math.min(current + 10, 88))
    }, 70)
    let hideTimer
    const finishTimer = window.setTimeout(() => {
      window.clearInterval(progressTimer)
      setProgress(100)
      hideTimer = window.setTimeout(() => setVisible(false), 100)
    }, 180)

    return () => {
      window.clearInterval(progressTimer)
      window.clearTimeout(finishTimer)
      if (hideTimer) window.clearTimeout(hideTimer)
    }
  }, [pathname, search])

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-x-0 top-0 z-[120] h-0.5 overflow-hidden transition-opacity duration-150 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <span
        className="block h-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)] transition-[width] duration-150 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  )
}

export default RouteProgressBar
