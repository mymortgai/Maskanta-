import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

// Writes dist/sw.js with app assets precached, so the installed app opens offline.
// The cache name follows the content of the app's files, so only a real change offers a new version
// (a rebuild that only refreshes data such as the bank rate does not).
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'mashkanta-service-worker',
    apply: 'build',
    transformIndexHtml() {
      const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
      // GitHub Pages sends no security headers, so the built page carries its own policy.
      // frame-ancestors cannot be set from a meta tag; Cloudflare still sends it as a header.
      const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
        "font-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
      return [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'maskanta-version', content: version }, injectTo: 'head' },
      ]
    },
    configResolved(config) { outDir = config.build.outDir },
    closeBundle() {
      const files: string[] = []
      const walk = (folder: string) => readdirSync(folder).forEach(name => {
        const path = join(folder, name)
        if (statSync(path).isDirectory()) walk(path)
        else if (!/^(?:worker\.min-|tesseract-core-lstm\.wasm-|heb\.traineddata\.gz$)/.test(name) && !/\.(map|html)$/.test(name) && name !== 'sw.js' && name !== 'LICENSE' && !name.startsWith('_')) files.push(relative(outDir, path).replaceAll('\\', '/'))
      })
      walk(outDir)
      const hash = createHash('sha256')
      for (const file of ['index.html', ...files.sort()]) hash.update(file).update(readFileSync(join(outDir, file)))
      const version = `mashkanta-${hash.digest('hex').slice(0, 16)}`
      writeFileSync(join(outDir, 'sw.js'), `const cache = ${JSON.stringify(version)}
const files = ${JSON.stringify(['./', ...files.map(file => './' + file)])}
// Each file is cached on its own: one failed download must not block the whole update.
self.addEventListener('install', event => event.waitUntil(caches.open(cache).then(store =>
  Promise.allSettled(files.map(file => fetch(file, { cache: 'no-store' }).then(response => {
    if (!response.ok) throw new Error(file)
    return store.put(file, response)
  }))))))
self.addEventListener('activate', event => event.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(key => key !== cache).map(key => caches.delete(key)))).then(() => self.clients.claim())))
self.addEventListener('message', event => { if (event.data === 'update') self.skipWaiting() })
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(navigate(request))
    return
  }
  event.respondWith(caches.open(cache).then(store => store.match(request, { ignoreVary: true }))
    .then(found => found ?? fetch(request)))
})

async function navigate(request) {
  let response
  try {
    response = await fetch(request, { cache: 'no-store' })
    if (response.status < 500) return response
  } catch {
    // Offline navigations use the app shell saved with this worker's assets.
  }
  const store = await caches.open(cache)
  return await store.match('./') ?? response ?? Response.error()
}
`)
    },
  }
}

export default defineConfig({ base: './', build: {
  target: ['chrome83', 'safari15'],
  rollupOptions: { output: { assetFileNames: asset =>
    asset.names.includes('heb.traineddata.gz') ? 'assets/ocr-[hash]/[name][extname]' : 'assets/[name]-[hash][extname]' } },
}, plugins: [serviceWorker()] })
