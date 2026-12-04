import { bankRateResponse } from './bank-rate.mjs'

export default {
  fetch(request, env) {
    return new URL(request.url).pathname === '/api/bank-rate'
      ? bankRateResponse(request)
      : env.ASSETS.fetch(request)
  },
}
