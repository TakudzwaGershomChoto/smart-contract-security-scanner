# 🛡️ Smart Contract Security Scanner

![Ethereum](https://img.shields.io/badge/-Ethereum-3C3C3D?logo=ethereum&logoColor=fff)
![Tatum](https://img.shields.io/badge/-Tatum%20API-14B8A6?logo=tatum&logoColor=fff)
![Security](https://img.shields.io/badge/Security-Contract%20Analysis-B91C1C?logo=shield&logoColor=fff)
![Web3](https://img.shields.io/badge/Web3-Data%20API-1D4ED8?logo=web3.js&logoColor=fff)

> Automated on-chain security scanning for smart contracts — risk scores, honeypot detection, owner privileges, and more.

---

## Overview

A web application that performs **automated on-chain security scans** for smart contracts across multiple EVM chains. It uses **Tatum's Data API** (`GET /v4/data/security/contract/risk`) to analyze a contract and returns:

- An **aggregated risk score (0–100)** with color-coded risk levels
- A detailed **evaluation table** for individual risk checks
- **Contract bytecode metrics** and token metadata

---

## Features

- 🔍 **Multi-chain support** — Ethereum, Base, Polygon, Arbitrum, Optimism, BSC, Avalanche
- 📊 **Risk scoring** — 0–100 score with green/yellow/red badge
- 🧪 **Risk checks** — ERC-20 compliance, honeypot traits, owner privileges, transfer fee limits, blacklists
- 📄 **Contract metadata** — token name, symbol, bytecode presence
- ⚡ **Real-time scan** — loading states and error handling for invalid addresses

---

## Tech Stack

- **API:** Tatum Data API — `GET /v4/data/security/contract/risk`
  - Parameters: `chain`, `address`
  - Auth: `x-api-key` header (stored in environment variables — never hardcoded)
- **UI:** Clean dashboard layout built with Tatum design components (Button, Input, Select, Card, Badge, Table, Progress Bar, Alert, Skeleton, Featured Icon, Tabs)
- **Tooling:** Tatum AI Builder for initial scaffolding

---

## How It Works

1. Enter a **contract address**
2. Select a **chain** from the dropdown
3. Click **Scan Contract**
4. Review:
   - Overall risk score + visual indicator
   - Table of individual risk checks (name, detected: yes/no, description)
   - Contract metadata section
5. Loading and error states are handled automatically

---

## Setup

```bash
# 1. Clone the repo
git clone https://github.com/TakudzwaChoto/smart-contract-security-scanner.git
cd smart-contract-security-scanner

# 2. Install dependencies
npm install

# 3. Add your Tatum API key
echo "TATUM_API_KEY=your_api_key_here" > .env

# 4. Run locally
npm run dev
```

**Get a Tatum API key:** [dashboard.tatum.io](https://dashboard.tatum.io)

---

## API Endpoint

```bash
curl --request GET \
  --url 'https://api.tatum.io/v4/data/security/contract/risk?chain=ethereum-mainnet&address=0xYOUR_CONTRACT' \
  --header 'accept: application/json' \
  --header 'x-api-key: YOUR_API_KEY'
```

**Response includes:** `score` (0–100) and `results` array with individual risk checks.

---

## Risk Checks Explained

| Check | What it means |
|---|---|
| **ERC-20 compliance** | Whether the contract follows the ERC-20 standard correctly |
| **Honeypot traits** | Whether buyers can sell — common scam indicator |
| **Owner privileges** | Whether the owner can mint, pause, blacklist, or change fees |
| **Transfer fee limits** | Whether the contract charges abnormal transfer fees |
| **Blacklists** | Whether addresses can be blocked from trading |

---

## Roadmap

- [ ] Add bytecode verification (`eth_getCode`) to distinguish contracts from EOAs
- [ ] Cross-check malicious address endpoint (`/v3/security/address/{address}`)
- [ ] Add "Download JSON report" export
- [ ] Add LLM-based plain-language explanation of findings

---

## Author

**Takudzwa Choto** — Blockchain & AI Security R&D  
[![GitHub](https://img.shields.io/badge/-GitHub-181717?logo=github&logoColor=fff)](https://github.com/TakudzwaChoto)
