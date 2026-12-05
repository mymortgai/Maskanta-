import { bankRateResponse } from './bank-rate.mjs'

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/api/bank-rate') return bankRateResponse(request)
    const response = await env.ASSETS.fetch(request)
    if (!/^\/assets\/worker\.min-[\w-]+\.js$/.test(path) || !response.ok) return response
    // Only the OCR worker requires WebAssembly. The application page keeps its stricter CSP.
    const headers = new Headers(response.headers)
    headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'")
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  },
}
