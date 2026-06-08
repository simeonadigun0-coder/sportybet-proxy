const express = require('express')
const app = express()

app.use(express.json())

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*')
  res.header('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.header('Access-Control-Allow-Headers', 'Content-Type, X-Proxy-Key')
  if (req.method === 'OPTIONS') return res.sendStatus(200)
  next()
})

app.post('/outcomes', async (req, res) => {
  const proxyKey = req.headers['x-proxy-key']
  if (proxyKey !== 'grooveslip_proxy_2026') {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  try {
    const response = await fetch('https://www.sportybet.com/api/ng/factsCenter/Outcomes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': '*/*',
        'Accept-Language': 'en',
        'Origin': 'https://www.sportybet.com',
        'Referer': 'https://www.sportybet.com/ng/',
        'Clientid': 'web',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
      },
      body: JSON.stringify(req.body),
    })

    const data = await response.json()
    return res.json(data)
  } catch (err) {
    return res.status(500).json({ error: 'Proxy error', detail: String(err) })
  }
})

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'sportybet-proxy' }))

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`Proxy running on port ${PORT}`))