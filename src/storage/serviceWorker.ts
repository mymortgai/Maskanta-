// Registers the offline service worker of the installed web app and reports when a newer version is ready.
export function registerServiceWorker(onUpdate: (apply: () => void) => void) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(registration => {
      const offer = (worker: ServiceWorker | null) => {
        if (worker && navigator.serviceWorker.controller) onUpdate(() => worker.postMessage('update'))
      }
      offer(registration.waiting)
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => { if (worker.state === 'installed') offer(worker) })
      })
      // Reload only when a new version replaces a running one, not when the first install takes control.
      let controlled = Boolean(navigator.serviceWorker.controller)
      let reloading = false
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!controlled) controlled = true
        else if (!reloading) { reloading = true; window.location.reload() }
      })
      const checkForUpdate = () => { void registration.update().catch(() => undefined) }
      if (navigator.serviceWorker.controller) checkForUpdate()
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate()
      })
    }, () => undefined)
  })
}
