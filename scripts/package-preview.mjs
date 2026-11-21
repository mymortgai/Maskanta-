import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const destination = process.argv[2]
if (!destination) throw new Error('Usage: node scripts/package-preview.mjs <output.html>')

const dist = new URL('../dist/', import.meta.url)
const read = (path, encoding) => readFile(new URL(path, dist), encoding)
const dataUrl = async (path, type) => `data:${type};base64,${(await read(path)).toString('base64')}`

let html = await read('index.html', 'utf8')
const stylesheet = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)
const script = html.match(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/)
const icon = html.match(/<link rel="icon"[^>]*href="([^"]+)"[^>]*>/)
if (!stylesheet || !script || !icon) throw new Error('Unexpected Vite output structure')

let css = await read(stylesheet[1], 'utf8')
for (const [url, font] of [...css.matchAll(/url\(["']?(?:\.\.\/|\/)(fonts\/[^)"']+)["']?\)/g)]) {
  const inlineFont = await dataUrl(font, 'font/ttf')
  css = css.replaceAll(url, () => `url("${inlineFont}")`)
}
const js = (await read(script[1], 'utf8')).replace(/<\/script/gi, '<\\/script')
const iconData = await dataUrl(icon[1], 'image/png')
const license = (await read('fonts/LICENSE', 'utf8')).replaceAll('--', '- -')
html = html.replace(stylesheet[0], () => `<style>${css}</style>`)
  .replace(script[0], () => `<script type="module">${js}</script>`)
  .replace(icon[1], () => iconData)
  .replace('</html>', () => `<!-- Bundled font license\n${license}\n-->\n</html>`)
await writeFile(resolve(destination), html)
