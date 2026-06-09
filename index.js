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

const SPORTYBET_HEADERS = {
  'Content-Type': 'application/json',
  'Accept': '*/*',
  'Accept-Language': 'en',
  'Origin': 'https://www.sportybet.com',
  'Referer': 'https://www.sportybet.com/ng/',
  'Clientid': 'web',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
}

async function fetchOutcomes(payload) {
  const response = await fetch('https://www.sportybet.com/api/ng/factsCenter/Outcomes', {
    method: 'POST',
    headers: SPORTYBET_HEADERS,
    body: JSON.stringify(payload),
  })
  return response.json()
}

// Original single proxy endpoint
app.post('/outcomes', async (req, res) => {
  const proxyKey = req.headers['x-proxy-key']
  if (proxyKey !== 'grooveslip_proxy_2026') {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  try {
    const data = await fetchOutcomes(req.body)
    return res.json(data)
  } catch (err) {
    return res.status(500).json({ error: 'Proxy error', detail: String(err) })
  }
})

// New endpoint — fetches ALL markets for a single event
// Makes separate calls per marketId and merges results
app.post('/markets/:eventId', async (req, res) => {
  const proxyKey = req.headers['x-proxy-key']
  if (proxyKey !== 'grooveslip_proxy_2026') {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const { eventId } = req.params
  const marketIds = ['1', '2', '3', '4', '5', '18', '21', '29', '45']

  try {
    // Call SportyBet once per marketId — each call returns that market's data
    const results = await Promise.all(
      marketIds.map(marketId =>
        fetchOutcomes([{ eventId, marketId, outcomeId: '1', specifier: null }])
          .catch(() => null)
      )
    )

    // Collect all unique markets from all responses
    const marketsMap = new Map()

    for (const result of results) {
      if (!result || result.bizCode !== 10000) continue
      const eventData = result.data?.[0]
      if (!eventData) continue

      for (const market of (eventData.markets || [])) {
        if (!marketsMap.has(market.id)) {
          // Filter to only active outcomes with valid odds
          const activeOutcomes = (market.outcomes || []).filter(
            o => (o.isActive === 1 || o.isActive === true) && parseFloat(o.odds) > 1.02
          )
          if (activeOutcomes.length > 0) {
            marketsMap.set(market.id, {
              id: market.id,
              desc: market.desc || market.name || '',
              outcomes: activeOutcomes.map(o => ({
                id: o.id,
                desc: o.desc || '',
                odds: parseFloat(o.odds),
              }))
            })
          }
        }
      }
    }

    const markets = Array.from(marketsMap.values())

    return res.json({
      success: true,
      eventId,
      marketsCount: markets.length,
      markets,
    })
  } catch (err) {
    return res.status(500).json({ error: 'Proxy error', detail: String(err) })
  }
})

// Batch endpoint — fetch markets for multiple events at once
app.post('/markets-batch', async (req, res) => {
  const proxyKey = req.headers['x-proxy-key']
  if (proxyKey !== 'grooveslip_proxy_2026') {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const { eventIds } = req.body
  if (!eventIds || !Array.isArray(eventIds)) {
    return res.status(400).json({ error: 'eventIds array required' })
  }

  const marketIds = ['1', '2', '3', '4', '5', '18', '21', '29', '45']

  try {
    const allEventMarkets = {}

    // Process each event — fetch all markets
    await Promise.all(
      eventIds.map(async (eventId) => {
        const results = await Promise.all(
          marketIds.map(marketId =>
            fetchOutcomes([{ eventId, marketId, outcomeId: '1', specifier: null }])
              .catch(() => null)
          )
        )

        const marketsMap = new Map()

        for (const result of results) {
          if (!result || result.bizCode !== 10000) continue
          const eventData = result.data?.[0]
          if (!eventData) continue

          for (const market of (eventData.markets || [])) {
            if (!marketsMap.has(market.id)) {
              const activeOutcomes = (market.outcomes || []).filter(
                o => (o.isActive === 1 || o.isActive === true) && parseFloat(o.odds) > 1.02
              )
              if (activeOutcomes.length > 0) {
                marketsMap.set(market.id, {
                  id: market.id,
                  desc: market.desc || market.name || '',
                  outcomes: activeOutcomes.map(o => ({
                    id: o.id,
                    desc: o.desc || '',
                    odds: parseFloat(o.odds),
                  }))
                })
              }
            }
          }
        }

        allEventMarkets[eventId] = Array.from(marketsMap.values())
      })
    )

    return res.json({
      success: true,
      markets: allEventMarkets,
    })
  } catch (err) {
    return res.status(500).json({ error: 'Proxy error', detail: String(err) })
  }
})
// Proxy for creating booking codes
app.post('/share', async (req, res) => {
  const proxyKey = req.headers['x-proxy-key']
  if (proxyKey !== 'grooveslip_proxy_2026') {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  try {
    const response = await fetch('https://www.sportybet.com/api/ng/orders/share', {
      method: 'POST',
      headers: SPORTYBET_HEADERS,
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
// Keep alive ping every 14 minutes
const PROXY_URL = process.env.RENDER_EXTERNAL_URL || 'http://localhost:3001'
setInterval(async () => {
  try {
    await fetch(`${PROXY_URL}/health`)
    console.log('Keep-alive ping sent')
  } catch { /* silent */ }
}, 14 * 60 * 1000)
app.listen(PORT, () => console.log(`Proxy running on port ${PORT}`))