'use client'

import { useEffect, useState } from 'react'

// Returns the current time, but only AFTER the page has loaded in the browser.
// (Next.js 16 does not allow reading the clock while it is building the page,
// which is what caused the "startOfDay()" error.)
export function useNow() {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
  }, [])
  return now
}
