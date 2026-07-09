// supabase-js は `${SUPABASE_URL}/auth/v1/...` にリクエストする。
// 本来はKongゲートウェイがこのプレフィックスを剥がしてGoTrueへ転送するが、
// このローカル検証環境ではKongの代わりに最小限のプレフィックス除去プロキシを立てる。
const http = require('http')

const TARGET_PORT = 9999
const LISTEN_PORT = 54321

function withCors(res, origin) {
  res.setHeader('Access-Control-Allow-Origin', origin || '*')
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'authorization,apikey,content-type,x-client-info,x-supabase-api-version',
  )
}

http
  .createServer((req, res) => {
    const origin = req.headers.origin
    if (req.method === 'OPTIONS') {
      withCors(res, origin)
      res.writeHead(204)
      res.end()
      return
    }

    const path = req.url.startsWith('/auth/v1') ? req.url.slice('/auth/v1'.length) || '/' : req.url
    const proxyReq = http.request(
      { host: '127.0.0.1', port: TARGET_PORT, path, method: req.method, headers: req.headers },
      (proxyRes) => {
        withCors(res, origin)
        const headers = { ...proxyRes.headers }
        delete headers['access-control-allow-origin']
        res.writeHead(proxyRes.statusCode, headers)
        proxyRes.pipe(res)
      },
    )
    proxyReq.on('error', (err) => {
      withCors(res, origin)
      res.writeHead(502)
      res.end(JSON.stringify({ error: String(err) }))
    })
    req.pipe(proxyReq)
  })
  .listen(LISTEN_PORT, () => console.log(`auth proxy on :${LISTEN_PORT} -> :${TARGET_PORT}`))
