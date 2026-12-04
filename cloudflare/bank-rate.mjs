import { rateSelector, readRateText } from '../src/storage/bankParse.ts'

const source = 'https://www.boi.org.il/'

export async function bankRateResponse(request) {
  if (request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { Allow: 'GET' } })
  }
  try {
    const upstream = await fetch(source, {
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'text/html' },
    })
    if (!upstream.ok || !upstream.headers.get('content-type')?.includes('text/html')) {
      throw new Error('Bank of Israel returned an unexpected response')
    }
    const rates = []
    let current = -1
    const parsed = new HTMLRewriter().on(rateSelector, {
      element(element) {
        current = rates.push('') - 1
        element.onEndTag(() => { current = -1 })
      },
      text(text) {
        if (current !== -1) rates[current] += text.text
      },
    }).transform(upstream)
    // The rewriter only runs while its response stream is consumed.
    for await (const chunk of parsed.body) void chunk
    return Response.json({ value: readRateText(rates), checkedAt: new Date().toISOString() },
      { headers: { 'Cache-Control': 'public, max-age=300' } })
  } catch {
    return Response.json({ error: 'Official rate unavailable' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
