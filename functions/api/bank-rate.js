import { bankRateResponse } from '../../cloudflare/bank-rate.mjs'

export const onRequest = ({ request }) => bankRateResponse(request)
