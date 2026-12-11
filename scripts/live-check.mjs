// Run with node scripts/live-check.mjs <url> [version].
const base = new URL((process.argv[2] ?? 'https://maskanta.benny-ambaw1955.workers.dev').replace(/\/$/, '') + '/')
const expected = process.argv[3]

async function get(path, expectedType) {
  const url = new URL(path, base)
  if (url.origin !== base.origin) throw new Error(`Unexpected asset origin: ${url.origin}`)
  const response = await fetch(url, {
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  })
  const type = response.headers.get('content-type') ?? ''
  console.log(`${path} -> ${response.status} ${type}`)
  if (response.status !== 200) throw new Error(`${path} returned HTTP ${response.status}`)
  if (expectedType ? !expectedType.test(type) : type.includes('text/html')) {
    throw new Error(`${path} returned unexpected content type: ${type}`)
  }
  return response.text()
}

async function checkPublishedVersion() {
  const index = await get('./', /^text\/html\b/i)
  const file = index.match(/assets\/index-[\w-]+\.js/)?.[0]
  if (!file) throw new Error('The app entry script is missing from the page')
  const version = index.match(/<meta name="maskanta-version" content="([^"]+)"/)?.[1]
  if (!version || (expected && version !== expected)) {
    throw new Error(`Expected app version ${expected ?? 'in the published page'}, got ${version ?? 'none'}`)
  }
  await get(file, /javascript/i)

  const sw = await get('sw.js', /javascript/i)
  const files = JSON.parse(sw.match(/^const files = (.+)$/m)?.[1] ?? 'null')
  if (!Array.isArray(files) || !files.every(path => typeof path === 'string') ||
      !files.includes('./') || !files.some(path => new URL(path, base).href === new URL(file, base).href)) {
    throw new Error('The service worker cache list is missing or does not match the published page')
  }
  console.log(`Published app version: ${version}`)
  return files.filter(path => path !== './' && new URL(path, base).href !== new URL(file, base).href)
}

async function waitForPublication() {
  const maxAttempts = expected ? 40 : 1
  for (let attempt = 1; ; attempt++) {
    try {
      return await checkPublishedVersion()
    } catch (error) {
      if (attempt === maxAttempts) throw error
      console.log(`Attempt ${attempt}/${maxAttempts}: ${error.message}`)
      await new Promise(resolve => setTimeout(resolve, 15000))
    }
  }
}

try {
  const files = await waitForPublication()
  await get('manifest.webmanifest', /(?:manifest\+json|application\/json)/i)
  // GitHub Pages serves files only; the rate API exists on the Cloudflare Worker.
  if (!base.hostname.endsWith('github.io')) await get('api/bank-rate', /application\/json/i)
  for (const file of files) await get(file)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
