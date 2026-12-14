import React, { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  Search,
  ArrowUpRight,
  ArrowDownLeft,
  Coins,
  Image as ImageIcon,
  History,
  Copy,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Layers,
  ArrowRightLeft,
  CreditCard,
  ShieldAlert,
  Radio,
  FileQuestion
} from 'lucide-react';

interface NetworkOption {
  id: string;
  name: string;
  rpcChain: string;
  nativeCurrency: string;
}

const NETWORKS: NetworkOption[] = [
  { id: 'ethereum-mainnet', name: 'Ethereum', rpcChain: 'ethereum', nativeCurrency: 'ETH' },
  { id: 'polygon-mainnet', name: 'Polygon', rpcChain: 'polygon', nativeCurrency: 'POL' },
  { id: 'arb-one-mainnet', name: 'Arbitrum One', rpcChain: 'arbitrum', nativeCurrency: 'ETH' },
  { id: 'optimism-mainnet', name: 'Optimism', rpcChain: 'optimism', nativeCurrency: 'ETH' },
  { id: 'base-mainnet', name: 'Base', rpcChain: 'base', nativeCurrency: 'ETH' },
];

interface FungibleToken {
  tokenAddress: string;
  balance: string;
  decimals: number;
  denominatedBalance?: string;
  name?: string;
  symbol?: string;
  logo?: string;
}

interface NftItem {
  tokenAddress: string;
  tokenId?: string;
  balance: string;
  name?: string;
  description?: string;
  imageUrl?: string;
  type?: string;
}

interface TransactionItem {
  hash: string;
  blockNumber?: number;
  timestamp?: number;
  amount: string;
  counterAddress?: string;
  tokenAddress?: string;
  transactionSubtype: string;
  transactionType: string;
}

export default function App() {
  const [address, setAddress] = useState('');
  const [searchedAddress, setSearchedAddress] = useState('');
  const [selectedNetwork, setSelectedNetwork] = useState<NetworkOption>(NETWORKS[0]);
  const [activeTab, setActiveTab] = useState<'tokens' | 'transactions' | 'nfts'>('tokens');
  const [copied, setCopied] = useState(false);

  // Status & live chain data
  const [apiStatus, setApiStatus] = useState<'connected' | 'no-api-key' | 'egress-failed' | 'checking'>('checking');
  const [blockHeight, setBlockHeight] = useState<number | null>(null);

  // Wallet data states
  const [isLoading, setIsLoading] = useState(false);
  const [nativeBalance, setNativeBalance] = useState<string | null>(null);
  const [txCount, setTxCount] = useState<number | null>(null);
  const [tokens, setTokens] = useState<FungibleToken[]>([]);
  const [nfts, setNfts] = useState<NftItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasQueried, setHasQueried] = useState(false);

  // Check Tatum API Status on mount
  useEffect(() => {
    async function checkStatus() {
      try {
        const res = await fetch('/api/tatum/status');
        const data: unknown = await res.json();
        if (data && typeof data === 'object' && 'status' in data) {
          const statusVal = (data as { status: unknown }).status;
          if (typeof statusVal === 'string') {
            if (statusVal === 'connected' || statusVal === 'no-api-key' || statusVal === 'egress-failed') {
              setApiStatus(statusVal);
            } else {
              setApiStatus('connected');
            }
          }
        }
      } catch {
        setApiStatus('egress-failed');
      }
    }
    checkStatus();
  }, []);

  // Fetch block height when network changes
  const fetchBlockHeight = useCallback(async (rpcChain: string) => {
    try {
      const res = await fetch(`/api/tatum/chain/block?rpcChain=${encodeURIComponent(rpcChain)}`);
      if (res.ok) {
        const data: unknown = await res.json();
        if (data && typeof data === 'object' && 'blockNumber' in data) {
          const bn = (data as { blockNumber: unknown }).blockNumber;
          if (typeof bn === 'number') {
            setBlockHeight(bn);
            return;
          }
        }
      }
      setBlockHeight(null);
    } catch {
      setBlockHeight(null);
    }
  }, []);

  useEffect(() => {
    fetchBlockHeight(selectedNetwork.rpcChain);
  }, [selectedNetwork, fetchBlockHeight]);

  const loadWalletData = useCallback(async (targetAddress: string, network: NetworkOption) => {
    const cleanAddr = targetAddress.trim();
    if (!cleanAddr) return;

    setIsLoading(true);
    setErrorMessage(null);
    setHasQueried(true);
    setSearchedAddress(cleanAddr);

    try {
      // 1. Fetch wallet summary (native balance + outgoing tx count)
      const summaryPromise = fetch(
        `/api/tatum/wallet/summary?chain=${encodeURIComponent(network.id)}&address=${encodeURIComponent(cleanAddr)}`
      ).then(async (res) => {
        if (!res.ok) {
          const errData: unknown = await res.json().catch(() => null);
          const msg = errData && typeof errData === 'object' && 'error' in errData && typeof (errData as { error: unknown }).error === 'string'
            ? (errData as { error: string }).error
            : 'Failed to fetch balance';
          throw new Error(msg);
        }
        return res.json() as Promise<unknown>;
      });

      // 2. Fetch fungible tokens
      const tokensPromise = fetch(
        `/api/tatum/wallet/portfolio?chain=${encodeURIComponent(network.id)}&address=${encodeURIComponent(cleanAddr)}&tokenTypes=fungible&pageSize=50`
      ).then(async (res) => {
        if (!res.ok) return null;
        return res.json() as Promise<unknown>;
      }).catch(() => null);

      // 3. Fetch NFTs
      const nftsPromise = fetch(
        `/api/tatum/wallet/portfolio?chain=${encodeURIComponent(network.id)}&address=${encodeURIComponent(cleanAddr)}&tokenTypes=nft,multitoken&pageSize=50`
      ).then(async (res) => {
        if (!res.ok) return null;
        return res.json() as Promise<unknown>;
      }).catch(() => null);

      // 4. Fetch Transactions
      const txsPromise = fetch(
        `/api/tatum/wallet/transactions?chain=${encodeURIComponent(network.id)}&address=${encodeURIComponent(cleanAddr)}&pageSize=25`
      ).then(async (res) => {
        if (!res.ok) return null;
        return res.json() as Promise<unknown>;
      }).catch(() => null);

      const [summaryRes, tokensRes, nftsRes, txsRes] = await Promise.all([
        summaryPromise,
        tokensPromise,
        nftsPromise,
        txsPromise,
      ]);

      // Parse summary safely
      if (summaryRes && typeof summaryRes === 'object') {
        const s = summaryRes as Record<string, unknown>;
        if (typeof s.nativeBalance === 'string') {
          setNativeBalance(s.nativeBalance);
        } else if (typeof s.nativeBalance === 'number') {
          setNativeBalance(String(s.nativeBalance));
        } else {
          setNativeBalance('0');
        }

        if (typeof s.txCount === 'number') {
          setTxCount(s.txCount);
        } else {
          setTxCount(0);
        }
      }

      // Parse tokens safely
      if (tokensRes && typeof tokensRes === 'object' && 'result' in tokensRes) {
        const rawList = (tokensRes as { result: unknown }).result;
        if (Array.isArray(rawList)) {
          const parsedTokens: FungibleToken[] = [];
          for (const item of rawList) {
            if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              const tokenAddress = typeof obj.tokenAddress === 'string' ? obj.tokenAddress : '';
              const balance = typeof obj.balance === 'string' ? obj.balance : (typeof obj.balance === 'number' ? String(obj.balance) : '0');
              const decimals = typeof obj.decimals === 'number' ? obj.decimals : 18;
              const denominatedBalance = typeof obj.denominatedBalance === 'string' ? obj.denominatedBalance : undefined;
              const name = typeof obj.name === 'string' ? obj.name : undefined;
              const symbol = typeof obj.symbol === 'string' ? obj.symbol : undefined;
              const logo = typeof obj.logo === 'string' ? obj.logo : undefined;
              if (tokenAddress) {
                parsedTokens.push({ tokenAddress, balance, decimals, denominatedBalance, name, symbol, logo });
              }
            }
          }
          setTokens(parsedTokens);
        } else {
          setTokens([]);
        }
      } else {
        setTokens([]);
      }

      // Parse NFTs safely
      if (nftsRes && typeof nftsRes === 'object' && 'result' in nftsRes) {
        const rawList = (nftsRes as { result: unknown }).result;
        if (Array.isArray(rawList)) {
          const parsedNfts: NftItem[] = [];
          for (const item of rawList) {
            if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              const tokenAddress = typeof obj.tokenAddress === 'string' ? obj.tokenAddress : '';
              const balance = typeof obj.balance === 'string' ? obj.balance : '1';
              const tokenId = typeof obj.tokenId === 'string' ? obj.tokenId : (typeof obj.tokenId === 'number' ? String(obj.tokenId) : undefined);
              const type = typeof obj.type === 'string' ? obj.type : 'nft';

              let name: string | undefined;
              let description: string | undefined;
              let imageUrl: string | undefined;

              if (obj.metadata && typeof obj.metadata === 'object') {
                const meta = obj.metadata as Record<string, unknown>;
                if (typeof meta.name === 'string') name = meta.name;
                if (typeof meta.description === 'string') description = meta.description;
                if (typeof meta.image === 'string') imageUrl = meta.image;
                else if (typeof meta.image_url === 'string') imageUrl = meta.image_url;
              }

              if (tokenAddress) {
                parsedNfts.push({ tokenAddress, tokenId, balance, name, description, imageUrl, type });
              }
            }
          }
          setNfts(parsedNfts);
        } else {
          setNfts([]);
        }
      } else {
        setNfts([]);
      }

      // Parse transactions safely
      if (txsRes && typeof txsRes === 'object' && 'result' in txsRes) {
        const rawList = (txsRes as { result: unknown }).result;
        if (Array.isArray(rawList)) {
          const parsedTxs: TransactionItem[] = [];
          for (const item of rawList) {
            if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              const hash = typeof obj.hash === 'string' ? obj.hash : '';
              const blockNumber = typeof obj.blockNumber === 'number' ? obj.blockNumber : undefined;
              const timestamp = typeof obj.timestamp === 'number' ? obj.timestamp : undefined;
              const amount = typeof obj.amount === 'string' ? obj.amount : (typeof obj.amount === 'number' ? String(obj.amount) : '0');
              const counterAddress = typeof obj.counterAddress === 'string' ? obj.counterAddress : undefined;
              const tokenAddress = typeof obj.tokenAddress === 'string' ? obj.tokenAddress : undefined;
              const transactionSubtype = typeof obj.transactionSubtype === 'string' ? obj.transactionSubtype : 'transfer';
              const transactionType = typeof obj.transactionType === 'string' ? obj.transactionType : 'native';

              if (hash) {
                parsedTxs.push({
                  hash,
                  blockNumber,
                  timestamp,
                  amount,
                  counterAddress,
                  tokenAddress,
                  transactionSubtype,
                  transactionType,
                });
              }
            }
          }
          setTransactions(parsedTxs);
        } else {
          setTransactions([]);
        }
      } else {
        setTransactions([]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error fetching blockchain data from Tatum';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim()) return;
    loadWalletData(address, selectedNetwork);
  };

  const handleSelectNetwork = (netId: string) => {
    const net = NETWORKS.find((n) => n.id === netId) || NETWORKS[0];
    setSelectedNetwork(net);
    if (searchedAddress) {
      loadWalletData(searchedAddress, net);
    }
  };

  const handleCopy = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const setPresetAddress = (addr: string) => {
    setAddress(addr);
    loadWalletData(addr, selectedNetwork);
  };

  const formatShortAddress = (addr: string) => {
    if (!addr || addr.length < 12) return addr;
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  const formatAmount = (numStr: string, maxDecimals = 6) => {
    const n = parseFloat(numStr);
    if (isNaN(n)) return numStr;
    if (n === 0) return '0';
    if (n < 0.000001 && n > 0) return '< 0.000001';
    return n.toLocaleString(undefined, { maximumFractionDigits: maxDecimals });
  };

  const formatTimestamp = (ts?: number) => {
    if (!ts) return '—';
    try {
      const date = new Date(ts);
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '—';
    }
  };

  const sanitizeImageUrl = (url?: string) => {
    if (!url) return null;
    if (url.startsWith('ipfs://')) {
      return `https://ipfs.io/ipfs/${url.replace('ipfs://', '')}`;
    }
    return url;
  };

  return (
    <div className="min-h-screen bg-secondary text-primary font-sans flex flex-col">
      {/* Top Navbar */}
      <header className="bg-primary border-b border-secondary sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-xl py-md flex flex-wrap items-center justify-between gap-md">
          {/* Logo & Product Brand */}
          <div className="flex items-center gap-md">
            <div className="w-9 h-9 rounded-lg bg-brand-solid flex items-center justify-center text-primary-on-brand shadow-xs">
              <Wallet className="w-5 h-5 text-fg-white shrink-0" />
            </div>
            <div>
              <div className="flex items-center gap-xs">
                <span className="text-md font-semibold text-primary">Tatum Wallet Dashboard</span>
                <span className="inline-flex items-center gap-xs rounded-full border border-utility-brand-200 bg-utility-brand-50 px-md py-xxs text-xs font-medium text-utility-brand-700">
                  Data API v4
                </span>
              </div>
              <p className="text-xs text-tertiary">Multi-chain portfolio balances, tokens, NFTs & activity</p>
            </div>
          </div>

          {/* Network Selector & Live Status */}
          <div className="flex items-center gap-md flex-wrap">
            {/* API Status Pill */}
            {apiStatus === 'connected' && (
              <span className="inline-flex items-center gap-xs rounded-full border border-utility-success-200 bg-utility-success-50 px-md py-xxs text-xs font-medium text-utility-success-700">
                <span className="w-2 h-2 rounded-full bg-utility-success-600 animate-pulse" />
                API Connected
              </span>
            )}
            {apiStatus === 'no-api-key' && (
              <span className="inline-flex items-center gap-xs rounded-full border border-utility-warning-200 bg-utility-warning-50 px-md py-xxs text-xs font-medium text-utility-warning-700">
                <AlertCircle className="w-3.5 h-3.5 text-fg-warning-primary" />
                Missing API Key
              </span>
            )}
            {apiStatus === 'egress-failed' && (
              <span className="inline-flex items-center gap-xs rounded-full border border-error-subtle bg-utility-error-50 px-md py-xxs text-xs font-medium text-utility-error-700">
                <ShieldAlert className="w-3.5 h-3.5 text-fg-error-primary" />
                API Unreachable
              </span>
            )}

            {/* Block Height Monitor */}
            {blockHeight && (
              <div className="hidden sm:flex items-center gap-xs px-sm py-xxs rounded-md bg-secondary text-tertiary text-xs border border-secondary">
                <Radio className="w-3 h-3 text-fg-brand-primary animate-pulse shrink-0" />
                <span>Block #{blockHeight.toLocaleString()}</span>
              </div>
            )}

            {/* Chain Selector */}
            <div className="flex items-center gap-xs">
              <label htmlFor="chain-select" className="text-xs text-secondary font-medium">Chain:</label>
              <select
                id="chain-select"
                value={selectedNetwork.id}
                onChange={(e) => handleSelectNetwork(e.target.value)}
                className="bg-primary border border-secondary text-primary rounded-md px-sm py-xs text-xs font-medium focus:outline-none focus:ring-2 focus:ring-focus-ring cursor-pointer"
              >
                {NETWORKS.map((net) => (
                  <option key={net.id} value={net.id}>
                    {net.name} ({net.nativeCurrency})
                  </option>
                ))}
              </select>
            </div>

            {/* Refresh Button */}
            <button
              onClick={() => {
                if (searchedAddress) loadWalletData(searchedAddress, selectedNetwork);
                fetchBlockHeight(selectedNetwork.rpcChain);
              }}
              disabled={isLoading || !searchedAddress}
              className="inline-flex items-center gap-xs px-sm py-xs text-xs font-semibold rounded-lg bg-primary border border-primary text-secondary shadow-xs hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
              title="Refresh wallet balances"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-fg-secondary shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-xl py-xl flex-1 w-full space-y-xl">
        {/* Address Search & Quick Presets */}
        <section className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-md">
          <form onSubmit={handleSearch} className="flex flex-col md:flex-row items-stretch gap-md">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-md flex items-center pointer-events-none">
                <Search className="w-4 h-4 text-fg-quaternary shrink-0" />
              </div>
              <input
                type="text"
                placeholder="Enter wallet address (0x...) to explore balance, tokens, and history"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-md bg-primary pl-10 pr-md py-sm text-sm text-primary placeholder:text-placeholder border border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || !address.trim()}
              className="inline-flex items-center justify-center gap-sm rounded-lg border border-transparent bg-brand-solid px-xl py-sm text-sm font-semibold text-primary-on-brand shadow-xs hover:bg-brand-solid-hover focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50 transition-colors"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 text-fg-white animate-spin shrink-0" />
              ) : (
                <Search className="w-4 h-4 text-fg-white shrink-0" />
              )}
              <span>Explore Wallet</span>
            </button>
          </form>

          {/* Quick Examples */}
          <div className="flex flex-wrap items-center gap-xs text-xs">
            <span className="text-tertiary">Quick Lookup Samples:</span>
            <button
              type="button"
              onClick={() => setPresetAddress('0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045')}
              className="inline-flex items-center gap-xxs px-sm py-xxs rounded-md bg-secondary hover:bg-secondary-hover text-secondary border border-secondary font-mono transition-colors"
            >
              Vitalik (0xd8dA...6045)
            </button>
            <button
              type="button"
              onClick={() => setPresetAddress('0xae680ed83baf08a8028118bd19859f8a0e744cc6')}
              className="inline-flex items-center gap-xxs px-sm py-xxs rounded-md bg-secondary hover:bg-secondary-hover text-secondary border border-secondary font-mono transition-colors"
            >
              Portfolio Demo (0xae68...4cc6)
            </button>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="flex gap-lg rounded-xl bg-utility-error-50 p-xl border border-error-subtle">
              <AlertCircle className="mt-xxs size-5 shrink-0 text-utility-error-600" />
              <div>
                <p className="text-sm font-semibold text-utility-error-600">Failed to fetch wallet data</p>
                <p className="mt-xxs text-sm text-tertiary">{errorMessage}</p>
              </div>
            </div>
          )}
        </section>

        {/* Selected Wallet Banner */}
        {searchedAddress && (
          <section className="rounded-xl border border-secondary bg-primary p-lg flex flex-wrap items-center justify-between gap-md shadow-xs">
            <div className="flex items-center gap-sm flex-wrap">
              <div className="w-2.5 h-2.5 rounded-full bg-utility-success-600" />
              <span className="text-xs text-secondary font-medium">Target Address:</span>
              <code className="text-xs font-mono text-primary px-sm py-xxs bg-secondary rounded border border-secondary">
                {searchedAddress}
              </code>
              <button
                onClick={() => handleCopy(searchedAddress)}
                className="p-xxs hover:bg-secondary rounded text-tertiary hover:text-primary transition-colors"
                title="Copy address"
              >
                {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-fg-success-primary" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex items-center gap-md text-xs">
              <div className="flex items-center gap-xs">
                <span className="text-tertiary">Chain:</span>
                <span className="font-semibold text-primary">{selectedNetwork.name}</span>
              </div>
              <div className="flex items-center gap-xs">
                <span className="text-tertiary">Currency:</span>
                <span className="font-semibold text-primary">{selectedNetwork.nativeCurrency}</span>
              </div>
            </div>
          </section>
        )}

        {/* Portfolio Stats 4-Card Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-md">
          {/* Card 1: Native Balance */}
          <div className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-sm">
            <div className="flex items-center justify-between text-secondary">
              <span className="text-sm text-tertiary">Native Balance</span>
              <div className="w-8 h-8 rounded-lg bg-utility-brand-50 flex items-center justify-center">
                <CreditCard className="w-4 h-4 text-fg-brand-primary shrink-0" />
              </div>
            </div>
            {isLoading ? (
              <div className="h-7 w-28 animate-pulse rounded-xs bg-tertiary" />
            ) : (
              <div className="text-heading-xs font-semibold text-primary truncate" title={nativeBalance || '—'}>
                {nativeBalance !== null ? `${formatAmount(nativeBalance)} ${selectedNetwork.nativeCurrency}` : '—'}
              </div>
            )}
            <p className="text-xs text-tertiary">
              {hasQueried ? `${selectedNetwork.nativeCurrency} on ${selectedNetwork.name}` : 'Awaiting address lookup'}
            </p>
          </div>

          {/* Card 2: Fungible Tokens */}
          <div className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-sm">
            <div className="flex items-center justify-between text-secondary">
              <span className="text-sm text-tertiary">Fungible Assets</span>
              <div className="w-8 h-8 rounded-lg bg-utility-brand-50 flex items-center justify-center">
                <Coins className="w-4 h-4 text-fg-brand-primary shrink-0" />
              </div>
            </div>
            {isLoading ? (
              <div className="h-7 w-20 animate-pulse rounded-xs bg-tertiary" />
            ) : (
              <div className="text-heading-xs font-semibold text-primary">
                {hasQueried ? tokens.length : '—'}
              </div>
            )}
            <p className="text-xs text-tertiary">
              {hasQueried ? `${tokens.length} ERC-20 token holdings` : 'Awaiting address lookup'}
            </p>
          </div>

          {/* Card 3: NFTs */}
          <div className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-sm">
            <div className="flex items-center justify-between text-secondary">
              <span className="text-sm text-tertiary">NFT Collectibles</span>
              <div className="w-8 h-8 rounded-lg bg-utility-brand-50 flex items-center justify-center">
                <ImageIcon className="w-4 h-4 text-fg-brand-primary shrink-0" />
              </div>
            </div>
            {isLoading ? (
              <div className="h-7 w-20 animate-pulse rounded-xs bg-tertiary" />
            ) : (
              <div className="text-heading-xs font-semibold text-primary">
                {hasQueried ? nfts.length : '—'}
              </div>
            )}
            <p className="text-xs text-tertiary">
              {hasQueried ? `${nfts.length} ERC-721/1155 items` : 'Awaiting address lookup'}
            </p>
          </div>

          {/* Card 4: Outgoing Tx Count */}
          <div className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-sm">
            <div className="flex items-center justify-between text-secondary">
              <span className="text-sm text-tertiary">Outgoing Nonce / Txs</span>
              <div className="w-8 h-8 rounded-lg bg-utility-brand-50 flex items-center justify-center">
                <History className="w-4 h-4 text-fg-brand-primary shrink-0" />
              </div>
            </div>
            {isLoading ? (
              <div className="h-7 w-20 animate-pulse rounded-xs bg-tertiary" />
            ) : (
              <div className="text-heading-xs font-semibold text-primary">
                {txCount !== null ? txCount.toLocaleString() : '—'}
              </div>
            )}
            <p className="text-xs text-tertiary">
              {hasQueried ? 'Total outgoing on-chain nonces' : 'Awaiting address lookup'}
            </p>
          </div>
        </section>

        {/* Tab Strip */}
        <section className="rounded-xl border border-secondary bg-primary shadow-xs overflow-hidden">
          <div className="flex gap-lg border-b border-secondary px-xl bg-primary">
            <button
              onClick={() => setActiveTab('tokens')}
              className={`flex items-center gap-xs py-md px-md text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'tokens'
                  ? 'border-brand text-brand-primary'
                  : 'border-transparent text-tertiary hover:text-secondary'
              }`}
            >
              <Coins className="w-4 h-4 text-fg-secondary shrink-0" />
              <span>Tokens & Assets</span>
              {hasQueried && (
                <span className="ml-xs px-xs py-xxs text-xs rounded-full bg-secondary text-secondary">
                  {tokens.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('transactions')}
              className={`flex items-center gap-xs py-md px-md text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'transactions'
                  ? 'border-brand text-brand-primary'
                  : 'border-transparent text-tertiary hover:text-secondary'
              }`}
            >
              <History className="w-4 h-4 text-fg-secondary shrink-0" />
              <span>Transaction History</span>
              {hasQueried && (
                <span className="ml-xs px-xs py-xxs text-xs rounded-full bg-secondary text-secondary">
                  {transactions.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('nfts')}
              className={`flex items-center gap-xs py-md px-md text-sm font-semibold border-b-2 transition-colors ${
                activeTab === 'nfts'
                  ? 'border-brand text-brand-primary'
                  : 'border-transparent text-tertiary hover:text-secondary'
              }`}
            >
              <ImageIcon className="w-4 h-4 text-fg-secondary shrink-0" />
              <span>NFT Collectibles</span>
              {hasQueried && (
                <span className="ml-xs px-xs py-xxs text-xs rounded-full bg-secondary text-secondary">
                  {nfts.length}
                </span>
              )}
            </button>
          </div>

          {/* Tab Panes */}
          <div className="p-xl">
            {/* 1. Tokens Tab */}
            {activeTab === 'tokens' && (
              <div>
                {!hasQueried ? (
                  <div className="py-12 text-center space-y-sm">
                    <div className="w-12 h-12 mx-auto rounded-full bg-secondary flex items-center justify-center text-tertiary">
                      <Coins className="w-6 h-6 text-fg-quaternary" />
                    </div>
                    <p className="text-sm font-medium text-secondary">No address searched yet</p>
                    <p className="text-xs text-tertiary">
                      Enter a wallet address above or click a quick sample to inspect token portfolio.
                    </p>
                  </div>
                ) : isLoading ? (
                  <div className="space-y-md">
                    <div className="h-8 w-full animate-pulse rounded-xs bg-tertiary" />
                    <div className="h-12 w-full animate-pulse rounded-xs bg-tertiary" />
                    <div className="h-12 w-full animate-pulse rounded-xs bg-tertiary" />
                    <div className="h-12 w-full animate-pulse rounded-xs bg-tertiary" />
                  </div>
                ) : tokens.length === 0 ? (
                  <div className="py-12 text-center space-y-sm">
                    <div className="w-12 h-12 mx-auto rounded-full bg-secondary flex items-center justify-center text-tertiary">
                      <FileQuestion className="w-6 h-6 text-fg-quaternary" />
                    </div>
                    <p className="text-sm font-medium text-secondary">No token balances found</p>
                    <p className="text-xs text-tertiary">
                      This address holds no indexed ERC-20 tokens on {selectedNetwork.name}.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-secondary bg-primary">
                    <table className="w-full border-collapse text-sm">
                      <thead className="sticky top-0 z-10 bg-secondary">
                        <tr className="border-b border-secondary text-left">
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary">Asset</th>
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary">Contract Address</th>
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary text-right">Balance</th>
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary text-right">Decimals</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-secondary">
                        {tokens.map((token, idx) => (
                          <tr
                            key={`${token.tokenAddress}-${idx}`}
                            className="hover:bg-secondary-hover transition-colors"
                          >
                            <td className="px-3xl py-xl text-md text-primary font-medium">
                              <div className="flex items-center gap-sm">
                                {token.logo ? (
                                  <img
                                    src={token.logo}
                                    alt={token.symbol || 'token'}
                                    className="w-7 h-7 rounded-full object-contain bg-secondary shrink-0"
                                    onError={(e) => {
                                      // Fallback on image error
                                      (e.target as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div className="w-7 h-7 rounded-full bg-utility-brand-50 flex items-center justify-center text-fg-brand-primary text-xs font-semibold shrink-0">
                                    {(token.symbol || 'T').slice(0, 3)}
                                  </div>
                                )}
                                <div>
                                  <div className="font-semibold text-primary">
                                    {token.name || token.symbol || 'Unknown Token'}
                                  </div>
                                  <div className="text-xs text-tertiary">
                                    {token.symbol || 'ERC-20'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3xl py-xl text-md text-tertiary font-mono text-xs">
                              <div className="flex items-center gap-xs">
                                <span>{formatShortAddress(token.tokenAddress)}</span>
                                <button
                                  onClick={() => handleCopy(token.tokenAddress)}
                                  className="text-quaternary hover:text-primary transition-colors p-xxs"
                                  title="Copy contract address"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="px-3xl py-xl text-md text-primary font-semibold text-right">
                              {formatAmount(token.balance)}
                            </td>
                            <td className="px-3xl py-xl text-md text-tertiary text-right">
                              {token.decimals}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 2. Transactions Tab */}
            {activeTab === 'transactions' && (
              <div>
                {!hasQueried ? (
                  <div className="py-12 text-center space-y-sm">
                    <div className="w-12 h-12 mx-auto rounded-full bg-secondary flex items-center justify-center text-tertiary">
                      <History className="w-6 h-6 text-fg-quaternary" />
                    </div>
                    <p className="text-sm font-medium text-secondary">No address searched yet</p>
                    <p className="text-xs text-tertiary">
                      Enter a wallet address above to load historical transfer events.
                    </p>
                  </div>
                ) : isLoading ? (
                  <div className="space-y-md">
                    <div className="h-8 w-full animate-pulse rounded-xs bg-tertiary" />
                    <div className="h-12 w-full animate-pulse rounded-xs bg-tertiary" />
                    <div className="h-12 w-full animate-pulse rounded-xs bg-tertiary" />
                    <div className="h-12 w-full animate-pulse rounded-xs bg-tertiary" />
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="py-12 text-center space-y-sm">
                    <div className="w-12 h-12 mx-auto rounded-full bg-secondary flex items-center justify-center text-tertiary">
                      <FileQuestion className="w-6 h-6 text-fg-quaternary" />
                    </div>
                    <p className="text-sm font-medium text-secondary">No transactions found</p>
                    <p className="text-xs text-tertiary">
                      No recent transaction history recorded for this address on {selectedNetwork.name}.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-secondary bg-primary">
                    <table className="w-full border-collapse text-sm">
                      <thead className="sticky top-0 z-10 bg-secondary">
                        <tr className="border-b border-secondary text-left">
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary">Tx Hash</th>
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary">Type & Direction</th>
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary">Counterparty</th>
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary">Value</th>
                          <th className="px-3xl py-md text-sm font-semibold text-quaternary text-right">Block / Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-secondary">
                        {transactions.map((tx) => (
                          <tr
                            key={tx.hash}
                            className="hover:bg-secondary-hover transition-colors"
                          >
                            <td className="px-3xl py-xl text-md text-primary font-medium font-mono text-xs">
                              <div className="flex items-center gap-xs">
                                <span>{formatShortAddress(tx.hash)}</span>
                                <button
                                  onClick={() => handleCopy(tx.hash)}
                                  className="text-quaternary hover:text-primary transition-colors p-xxs"
                                  title="Copy transaction hash"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="px-3xl py-xl text-md text-tertiary">
                              <div className="flex items-center gap-xs">
                                {tx.transactionSubtype === 'incoming' ? (
                                  <span className="inline-flex items-center gap-xxs rounded-full border border-utility-success-200 bg-utility-success-50 px-sm py-xxs text-xs font-medium text-utility-success-700">
                                    <ArrowDownLeft className="w-3 h-3 text-fg-success-primary shrink-0" />
                                    Incoming
                                  </span>
                                ) : tx.transactionSubtype === 'outgoing' ? (
                                  <span className="inline-flex items-center gap-xxs rounded-full border border-utility-brand-200 bg-utility-brand-50 px-sm py-xxs text-xs font-medium text-utility-brand-700">
                                    <ArrowUpRight className="w-3 h-3 text-fg-brand-primary shrink-0" />
                                    Outgoing
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-xxs rounded-full border border-secondary bg-secondary px-sm py-xxs text-xs font-medium text-secondary">
                                    <ArrowRightLeft className="w-3 h-3 text-fg-secondary shrink-0" />
                                    {tx.transactionSubtype || 'Transfer'}
                                  </span>
                                )}
                                <span className="text-xs text-quaternary uppercase">
                                  ({tx.transactionType})
                                </span>
                              </div>
                            </td>
                            <td className="px-3xl py-xl text-md text-tertiary font-mono text-xs">
                              {tx.counterAddress ? (
                                <div className="flex items-center gap-xs">
                                  <span>{formatShortAddress(tx.counterAddress)}</span>
                                  <button
                                    onClick={() => handleCopy(tx.counterAddress!)}
                                    className="text-quaternary hover:text-primary transition-colors p-xxs"
                                    title="Copy address"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-3xl py-xl text-md text-primary font-semibold">
                              {formatAmount(tx.amount)}{' '}
                              <span className="text-xs font-normal text-tertiary">
                                {tx.transactionType === 'native' ? selectedNetwork.nativeCurrency : ''}
                              </span>
                            </td>
                            <td className="px-3xl py-xl text-md text-tertiary text-right">
                              <div className="text-xs font-medium text-secondary">
                                {formatTimestamp(tx.timestamp)}
                              </div>
                              <div className="text-xs text-quaternary font-mono">
                                {tx.blockNumber ? `Block #${tx.blockNumber.toLocaleString()}` : '—'}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 3. NFTs Tab */}
            {activeTab === 'nfts' && (
              <div>
                {!hasQueried ? (
                  <div className="py-12 text-center space-y-sm">
                    <div className="w-12 h-12 mx-auto rounded-full bg-secondary flex items-center justify-center text-tertiary">
                      <ImageIcon className="w-6 h-6 text-fg-quaternary" />
                    </div>
                    <p className="text-sm font-medium text-secondary">No address searched yet</p>
                    <p className="text-xs text-tertiary">
                      Enter a wallet address above to explore NFT collectibles.
                    </p>
                  </div>
                ) : isLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-md">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-64 rounded-xl border border-secondary bg-primary animate-pulse" />
                    ))}
                  </div>
                ) : nfts.length === 0 ? (
                  <div className="py-12 text-center space-y-sm">
                    <div className="w-12 h-12 mx-auto rounded-full bg-secondary flex items-center justify-center text-tertiary">
                      <FileQuestion className="w-6 h-6 text-fg-quaternary" />
                    </div>
                    <p className="text-sm font-medium text-secondary">No NFTs found</p>
                    <p className="text-xs text-tertiary">
                      This address holds no indexed ERC-721 or ERC-1155 tokens on {selectedNetwork.name}.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-md">
                    {nfts.map((nft, idx) => {
                      const img = sanitizeImageUrl(nft.imageUrl);
                      return (
                        <div
                          key={`${nft.tokenAddress}-${nft.tokenId || idx}`}
                          className="rounded-xl border border-secondary bg-primary overflow-hidden shadow-xs flex flex-col hover:border-brand transition-colors"
                        >
                          <div className="aspect-square bg-secondary flex items-center justify-center relative overflow-hidden">
                            {img ? (
                              <img
                                src={img}
                                alt={nft.name || 'NFT'}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <ImageIcon className="w-12 h-12 text-fg-quaternary" />
                            )}
                            <div className="absolute top-sm right-sm">
                              <span className="inline-flex items-center rounded-full border border-secondary bg-primary px-sm py-xxs text-xs font-medium text-secondary shadow-xs">
                                {nft.type === 'multitoken' ? 'ERC-1155' : 'ERC-721'}
                              </span>
                            </div>
                          </div>
                          <div className="p-lg flex-1 flex flex-col justify-between space-y-sm">
                            <div>
                              <h4 className="text-sm font-semibold text-primary truncate" title={nft.name || 'NFT Item'}>
                                {nft.name || `Token #${nft.tokenId || idx + 1}`}
                              </h4>
                              {nft.description && (
                                <p className="text-xs text-tertiary line-clamp-2 mt-xxs" title={nft.description}>
                                  {nft.description}
                                </p>
                              )}
                            </div>
                            <div className="pt-sm border-t border-secondary flex items-center justify-between text-xs">
                              <span className="text-tertiary font-mono">
                                ID: {nft.tokenId ? (nft.tokenId.length > 8 ? `${nft.tokenId.slice(0, 6)}...` : nft.tokenId) : '—'}
                              </span>
                              <span className="text-quaternary font-mono">
                                {formatShortAddress(nft.tokenAddress)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-secondary bg-primary py-lg px-xl text-xs text-tertiary">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-sm">
          <span>Tatum Blockchain Data & Gateway Integration</span>
          <div className="flex items-center gap-md">
            <span>Powered by Tatum Data API v4</span>
            <span>•</span>
            <span>EVM Multi-Chain</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
