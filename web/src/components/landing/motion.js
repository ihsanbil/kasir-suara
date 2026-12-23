import { useEffect, useState } from 'react'

export const prefersReduced = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

/** True sejak elemen pertama kali terlihat. Tanpa IntersectionObserver langsung dianggap terlihat. */
export function useSeen(ref, threshold = 0.35) {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (seen) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setSeen(true)
      },
      { threshold },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref, seen, threshold])
  return seen
}

/** Angka yang berjalan naik dari 0 setiap kali `active` menyala. */
export function useCountUp(target, active, duration = 1100) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!active) return undefined
    const jump = prefersReduced()
    let frame = 0
    let start = null
    const tick = (now) => {
      start ??= now
      const t = jump ? 1 : Math.min(1, (now - start) / duration)
      setValue(Math.round((target * (1 - (1 - t) ** 3)) / 500) * 500)
      if (t < 1) frame = requestAnimationFrame(tick)
      else setValue(target)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, active, duration])
  return value
}
