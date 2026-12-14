import { Router } from 'express'
import { tatumApiBase, tatumFetch, tatumRpc, MissingApiKeyError } from '../tatum-client.mjs'

const router = Router()

// Health check — a present key says nothing about egress, so make a real request.
router.get('/status', async (_req, res) => {
  if (!process.env.TATUM_API_KEY) return res.json({ status: 'no-api-key' })
  try {
    // Any HTTP response proves Tatum is reachable; the status code doesn't matter.
    await fetch(tatumApiBase(), { signal: AbortSignal.timeout(8000) })
    res.json({ status: 'connected' })
  } catch (error) {
    res.json({ status: 'egress-failed', error: error.message })
  }
})

// Chain block height via RPC gateway
router.get('/chain/block', async (req, res) => {
  const { rpcChain = 'ethereum' } = req.query
  try {
    const rpcRes = await tatumRpc(String(rpcChain), {
      jsonrpc: '2.0',
      method: 'eth_blockNumber',
      params: [],
      id: 1,
    })
    if (!rpcRes.ok) {
      return res.status(rpcRes.status).json({ error: 'Failed to fetch block height' })
    }
    const rpcData = await rpcRes.json()
    const blockHex = rpcData?.result
    const blockNumber = blockHex ? parseInt(blockHex, 16) : null
    res.json({ blockNumber, blockHex })
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return res.status(500).json({ error: 'TATUM_API_KEY is not set for this workspace' })
    }
    res.status(500).json({ error: err.message || 'RPC error' })
  }
})

// Native balance & transaction count summary
router.get('/wallet/summary', async (req, res) => {
  const { chain, address } = req.query
  if (!chain || !address) {
    return res.status(400).json({ error: 'chain and address query parameters are required' })
  }

  try {
    // Fetch native balance
    const balanceUrl = `/v4/data/blockchains/balance?chain=${encodeURIComponent(chain)}&address=${encodeURIComponent(address)}`
    const balanceRes = await tatumFetch(balanceUrl)
    
    let nativeBalance = '0'
    if (balanceRes.ok) {
      const balanceData = await balanceRes.json()
      nativeBalance = typeof balanceData?.balance === 'string' 
        ? balanceData.balance 
        : (typeof balanceData === 'string' ? balanceData : '0')
    } else {
      const errText = await balanceRes.text()
      console.warn('Native balance fetch failed:', balanceRes.status, errText)
    }

    // Fetch outgoing transaction count (nonce)
    let txCount = 0
    try {
      const txCountUrl = `/v4/data/blockchains/transaction/count?chain=${encodeURIComponent(chain)}&address=${encodeURIComponent(address)}`
      const txCountRes = await tatumFetch(txCountUrl)
      if (txCountRes.ok) {
        const countData = await txCountRes.json()
        txCount = typeof countData === 'number' ? countData : (Number(countData) || 0)
      }
    } catch (e) {
      console.warn('txCount fetch error:', e.message)
    }

    res.json({
      nativeBalance,
      txCount,
    })
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return res.status(500).json({ error: 'TATUM_API_KEY is not set for this workspace' })
    }
    res.status(500).json({ error: err.message || 'Failed to fetch wallet summary' })
  }
})

// Wallet Portfolio (fungible tokens, NFTs, or native)
router.get('/wallet/portfolio', async (req, res) => {
  const { chain, address, tokenTypes = 'fungible', pageSize = '50', offset = '0' } = req.query
  if (!chain || !address) {
    return res.status(400).json({ error: 'chain and address query parameters are required' })
  }

  try {
    const url = `/v4/data/wallet/portfolio?chain=${encodeURIComponent(chain)}&addresses=${encodeURIComponent(address)}&tokenTypes=${encodeURIComponent(tokenTypes)}&pageSize=${encodeURIComponent(pageSize)}&offset=${encodeURIComponent(offset)}`
    const response = await tatumFetch(url)
    
    if (!response.ok) {
      const errBody = await response.text()
      return res.status(response.status).json({ error: errBody })
    }

    const data = await response.json()

    // Enrich the first 12 fungible tokens with symbol and name
    if (tokenTypes === 'fungible' && Array.isArray(data?.result)) {
      const sliceCount = Math.min(data.result.length, 12)
      const topTokens = data.result.slice(0, sliceCount)
      const enriched = await Promise.allSettled(
        topTokens.map(async (tok) => {
          if (!tok.tokenAddress) return tok
          try {
            const infoRes = await tatumFetch(
              `/v4/data/tokens?chain=${encodeURIComponent(chain)}&tokenAddress=${encodeURIComponent(tok.tokenAddress)}`
            )
            if (infoRes.ok) {
              const info = await infoRes.json()
              return {
                ...tok,
                name: typeof info?.name === 'string' ? info.name : null,
                symbol: typeof info?.symbol === 'string' ? info.symbol : null,
                logo: typeof info?.logo === 'string' ? info.logo : null,
              }
            }
          } catch (e) {
            // Ignore enrichment failure and return token as is
          }
          return tok
        })
      )

      data.result = [
        ...enriched.map((res, idx) => (res.status === 'fulfilled' ? res.value : topTokens[idx])),
        ...data.result.slice(sliceCount),
      ]
    }

    res.json(data)
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return res.status(500).json({ error: 'TATUM_API_KEY is not set for this workspace' })
    }
    res.status(500).json({ error: err.message || 'Failed to fetch wallet portfolio' })
  }
})

// Transaction History
router.get('/wallet/transactions', async (req, res) => {
  const { chain, address, pageSize = '25', offset = '0', sort = 'DESC', transactionTypes } = req.query
  if (!chain || !address) {
    return res.status(400).json({ error: 'chain and address query parameters are required' })
  }

  try {
    let url = `/v4/data/transaction/history?chain=${encodeURIComponent(chain)}&addresses=${encodeURIComponent(address)}&pageSize=${encodeURIComponent(pageSize)}&offset=${encodeURIComponent(offset)}&sort=${encodeURIComponent(sort)}`
    if (transactionTypes) {
      url += `&transactionTypes=${encodeURIComponent(transactionTypes)}`
    }

    const response = await tatumFetch(url)
    if (!response.ok) {
      const errBody = await response.text()
      return res.status(response.status).json({ error: errBody })
    }

    const data = await response.json()
    res.json(data)
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return res.status(500).json({ error: 'TATUM_API_KEY is not set for this workspace' })
    }
    res.status(500).json({ error: err.message || 'Failed to fetch transaction history' })
  }
})

// Token info / metadata
router.get('/token/info', async (req, res) => {
  const { chain, tokenAddress } = req.query
  if (!chain || !tokenAddress) {
    return res.status(400).json({ error: 'chain and tokenAddress query parameters are required' })
  }

  try {
    const url = `/v4/data/tokens?chain=${encodeURIComponent(chain)}&tokenAddress=${encodeURIComponent(tokenAddress)}`
    const response = await tatumFetch(url)
    if (!response.ok) {
      return res.status(response.status).json({ error: await response.text() })
    }
    const data = await response.json()
    res.json(data)
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return res.status(500).json({ error: 'TATUM_API_KEY is not set for this workspace' })
    }
    res.status(500).json({ error: err.message || 'Failed to fetch token info' })
  }
})

export default router
