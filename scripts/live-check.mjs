// Checks the published site the way an installed phone app sees it: the page, the service worker,
// every file the service worker caches, and the version shown in the app. Run: node scripts/live-check.mjs <url> [version]
const base = (process.argv[2] ?? 'https://maskanta.benny-ambaw1955.workers.dev').replace(/\/$/, '') + '/'
const expected = process.argv[3]
const report = (...line) => console.log(...line)
let problems = 0

async function get(path, init) {
  const response = await fetch(new URL(path, base), { redirect: 'manual', ...init })
  return { response, body: Buffer.from(await response.arrayBuffer()) }
}

for (let attempt = 1; ; attempt++) {
  const { body } = await get('sw.js', { cache: 'no-store' })
  const index = (await get('./')).body.toString()
  const script = index.match(/assets\/index-[\w-]+\.js/g) ?? []
  let version
  for (const file of script) {
    const text = (await get(file)).body.toString()
    version ??= text.match(/["'`](0\.\d{2}\.\d+)["'`]/)?.[1]
  }
  report(`attempt ${attempt}: sw cache ${body.toString().match(/const cache = "([^"]+)"/)?.[1]}, app version ${version}`)
  if (!expected || version === expected || attempt >= 40) break
  await new Promise(resolve => setTimeout(resolve, 15000))
}

for (const path of ['./', 'sw.js', 'manifest.webmanifest', 'api/bank-rate']) {
  const { response, body } = await get(path)
  report(`\n${path} -> ${response.status} ${response.headers.get('content-type')} (${body.length} bytes)`)
  for (const header of ['cache-control', 'location', 'content-security-policy', 'cf-cache-status', 'age']) {
    if (response.headers.get(header)) report(`  ${header}: ${response.headers.get(header)}`)
  }
  if (path === 'api/bank-rate') report(`  body: ${body.toString().slice(0, 200)}`)
}

const sw = (await get('sw.js')).body.toString()
const files = JSON.parse(sw.match(/const files = (.*)/)?.[1] ?? '[]')
report(`\nservice worker caches ${files.length} files:`)
for (const file of files) {
  const { response, body } = await get(file, { cache: 'no-store' })
  const ok = response.status === 200
  if (!ok) problems++
  report(`  ${ok ? 'ok ' : 'BAD'} ${response.status} ${file} ${response.headers.get('content-type')} ${body.length}`)
}
process.exitCode = problems ? 1 : 0
