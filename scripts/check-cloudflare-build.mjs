import { spawnSync } from 'node:child_process'

// Workers Builds sets WORKERS_CI. GitHub and local builds have their own checks.
if (process.env.WORKERS_CI) {
  console.log('Cloudflare build checks: lint and unit tests')
  for (const args of [['run', 'lint'], ['test']]) {
    const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
}
