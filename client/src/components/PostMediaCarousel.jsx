import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Heart } from 'lucide-react'

const PostMediaCarousel = ({ items, author, onDoubleLike }) => {
  const [currentSlide, setCurrentSlide] = useState(0)
  const [showHeart, setShowHeart] = useState(false)
  const touchStartX = useRef(null)
  const heartTimeout = useRef(null)
  const mediaItems = items || []
  useEffect(() => () => {
    if (heartTimeout.current) window.clearTimeout(heartTimeout.current)
  }, [])
  if (!mediaItems.length) return null

  const moveSlide = (direction) => {
    setCurrentSlide((current) => Math.max(
      0,
      Math.min(mediaItems.length - 1, current + direction)
    ))
  }

  const handleTouchEnd = (event) => {
    if (touchStartX.current === null || mediaItems.length < 2) return
    const distance = touchStartX.current - event.changedTouches[0].clientX
    if (distance > 40) moveSlide(1)
    else if (distance < -40) moveSlide(-1)
    touchStartX.current = null
  }

  const handleDoubleClick = () => {
    onDoubleLike?.()
    setShowHeart(true)
    if (heartTimeout.current) window.clearTimeout(heartTimeout.current)
    heartTimeout.current = window.setTimeout(() => setShowHeart(false), 700)
  }

  return (
    <div
      className="group relative aspect-square w-full select-none overflow-hidden bg-zinc-100 dark:bg-zinc-900"
      onDoubleClick={handleDoubleClick}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0].clientX
      }}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className="flex h-full w-full transition-transform duration-300 ease-out"
        style={{ transform: `translateX(-${currentSlide * 100}%)` }}
      >
        {mediaItems.map((item, index) => (
          <div
            key={item.id || `${item.mediaUrl}-${index}`}
            className="h-full w-full shrink-0"
          >
            {item.mediaType?.startsWith('video/') ? (
              <video
                src={item.mediaUrl}
                controls
                playsInline
                preload="metadata"
                aria-label={`Video ${index + 1} shared by ${author}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <img
                src={item.mediaUrl}
                alt={`Photo ${index + 1} shared by ${author}`}
                draggable={false}
                className="h-full w-full object-contain"
              />
            )}
          </div>
        ))}
      </div>

      {mediaItems.length > 1 && (
        <>
          <span
            aria-live="polite"
            className="absolute right-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white"
          >
            {currentSlide + 1}/{mediaItems.length}
          </span>
          {currentSlide > 0 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => moveSlide(-1)}
              className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {currentSlide < mediaItems.length - 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => moveSlide(1)}
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
            {mediaItems.map((item, index) => (
              <button
                key={item.id || index}
                type="button"
                onClick={() => setCurrentSlide(index)}
                aria-label={`Show media ${index + 1}`}
                aria-current={currentSlide === index ? 'true' : undefined}
                className={`h-1.5 rounded-full transition-all ${
                  currentSlide === index ? 'w-3 bg-rose-500' : 'w-1.5 bg-white/70'
                }`}
              />
            ))}
          </div>
        </>
      )}

      {showHeart && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/10">
          <Heart className="h-24 w-24 animate-ping fill-white text-white drop-shadow-2xl" />
        </div>
      )}
    </div>
  )
}

export default PostMediaCarousel
