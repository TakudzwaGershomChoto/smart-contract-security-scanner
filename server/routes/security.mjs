import { Router } from 'express'
import { tatumFetch, tatumRpc, MissingApiKeyError } from '../tatum-client.mjs'

const router = Router()

const RPC_CHAIN_MAP = {
  'ethereum-mainnet': 'ethereum',
  'base-mainnet': 'base',
  'polygon-mainnet': 'polygon',
  'arb-one-mainnet': 'arbitrum',
  'optimism-mainnet': 'optimism',
  'bsc-mainnet': 'bsc',
  'avax-mainnet': 'avalanche',
  'celo-mainnet': 'celo',
  'sonic-mainnet': 'sonic',
}

// Security Scanner Endpoint
router.get('/scan', async (req, res) => {
  const { chain = 'ethereum-mainnet', address } = req.query

  if (!address || typeof address !== 'string') {
    return res.status(400).json({ error: 'Contract address is required' })
  }

  const cleanAddress = address.trim()
  if (!/^0x[a-fA-F0-9]{40}$/.test(cleanAddress)) {
    return res.status(400).json({
      error: 'Invalid Ethereum/EVM contract address format. Must be a 42-character hex address starting with 0x.',
    })
  }

  const rpcChain = RPC_CHAIN_MAP[chain] || 'ethereum'

  try {
    // Run Security Risk check, Token Info, and Bytecode RPC in parallel
    const [riskPromise, tokenPromise, rpcPromise] = await Promise.allSettled([
      tatumFetch(
        `/v4/data/security/contract/risk?chain=${encodeURIComponent(chain)}&address=${encodeURIComponent(cleanAddress)}`
      ),
      tatumFetch(
        `/v4/data/tokens?chain=${encodeURIComponent(chain)}&tokenAddress=${encodeURIComponent(cleanAddress)}`
      ),
      tatumRpc(rpcChain, {
        jsonrpc: '2.0',
        method: 'eth_getCode',
        params: [cleanAddress, 'latest'],
        id: 1,
      }),
    ])

    // Process Risk Analysis
    let riskData = null
    let riskError = null

    if (riskPromise.status === 'fulfilled') {
      const riskRes = riskPromise.value
      if (riskRes.ok) {
        riskData = await riskRes.json()
      } else {
        const errTxt = await riskRes.text().catch(() => '')
        riskError = `Tatum Security API returned status ${riskRes.status}: ${errTxt}`
      }
    } else {
      riskError = riskPromise.reason?.message || 'Failed to call Tatum Security API'
    }

    // Process Token Info
    let tokenInfo = null
    if (tokenPromise.status === 'fulfilled') {
      const tokenRes = tokenPromise.value
      if (tokenRes.ok) {
        tokenInfo = await tokenRes.json().catch(() => null)
      }
    }

    // Process Bytecode
    let bytecodeLength = 0
    let isContract = false
    if (rpcPromise.status === 'fulfilled') {
      const rpcRes = rpcPromise.value
      if (rpcRes.ok) {
        const rpcJson = await rpcRes.json().catch(() => null)
        const code = rpcJson?.result
        if (typeof code === 'string' && code.length > 2 && code !== '0x' && code !== '0x0') {
          isContract = true
          bytecodeLength = Math.floor((code.length - 2) / 2)
        }
      }
    }

    if (riskError && !riskData) {
      return res.status(502).json({ error: riskError })
    }

    res.json({
      address: cleanAddress,
      chain,
      score: typeof riskData?.score === 'number' ? riskData.score : 0,
      info: riskData?.info || null,
      market_endorsed: Boolean(riskData?.market_endorsed),
      results: Array.isArray(riskData?.results) ? riskData.results : [],
      tokenInfo: tokenInfo || null,
      bytecodeLength,
      isContract,
    })
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return res.status(500).json({ error: 'TATUM_API_KEY is not set for this workspace' })
    }
    res.status(500).json({ error: err.message || 'Internal server error while scanning contract' })
  }
})

export default router
