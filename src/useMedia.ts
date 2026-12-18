import { useSyncExternalStore } from 'react'

/** Whether a CSS media query matches now, kept up to date as the window changes. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    notify => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Wide screens get the side menu and the desktop layouts. */
export const desktopQuery = '(min-width: 900px)'
