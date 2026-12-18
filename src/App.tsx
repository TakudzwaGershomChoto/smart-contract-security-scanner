import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Search,
  CheckCircle2,
  XCircle,
  Copy,
  Code2,
  AlertCircle,
  Check,
  ArrowRight,
  RefreshCw,
  ChevronDown
} from 'lucide-react';

interface ChainOption {
  id: string;
  name: string;
  rpcChain: string;
}

const SUPPORTED_CHAINS: ChainOption[] = [
  { id: 'ethereum-mainnet', name: 'Ethereum', rpcChain: 'ethereum' },
  { id: 'base-mainnet', name: 'Base', rpcChain: 'base' },
  { id: 'polygon-mainnet', name: 'Polygon', rpcChain: 'polygon' },
  { id: 'arb-one-mainnet', name: 'Arbitrum One', rpcChain: 'arbitrum' },
  { id: 'optimism-mainnet', name: 'Optimism', rpcChain: 'optimism' },
  { id: 'bsc-mainnet', name: 'BNB Smart Chain', rpcChain: 'bsc' },
  { id: 'avax-mainnet', name: 'Avalanche', rpcChain: 'avalanche' },
];

interface SampleContract {
  label: string;
  chain: string;
  address: string;
  description: string;
}

const PRESET_CONTRACTS: SampleContract[] = [
  {
    label: 'USDT (Tether)',
    chain: 'ethereum-mainnet',
    address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    description: 'Blacklistable & Pausable token',
  },
  {
    label: 'PEPE Token',
    chain: 'ethereum-mainnet',
    address: '0x6982508145454ce325ddbe47a25d4ec3d2311933',
    description: 'High risk traits detected',
  },
  {
    label: 'USDC (USD Coin)',
    chain: 'ethereum-mainnet',
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    description: 'Upgradeable FiatToken Proxy',
  },
  {
    label: 'Uniswap V3 Factory',
    chain: 'ethereum-mainnet',
    address: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
    description: 'Core protocol smart contract',
  },
];

interface RiskCheck {
  key: string;
  title: string;
  sub_title?: string;
  description?: string;
  value: boolean;
  severity?: 'info' | 'low' | 'medium' | 'high' | string;
}

interface ContractInfo {
  is_erc20?: boolean | null;
  is_verified?: boolean;
  is_proxy?: boolean;
  proxy_address?: string | null;
  implementation_address?: string | null;
}

interface TokenMetadata {
  name?: string;
  symbol?: string;
  supply?: string;
  decimals?: number;
  logo?: string;
  tokenType?: string;
}

interface ScanResult {
  address: string;
  chain: string;
  score: number;
  info?: ContractInfo | null;
  market_endorsed: boolean;
  results: RiskCheck[];
  tokenInfo?: TokenMetadata | null;
  bytecodeLength: number;
  isContract: boolean;
}

export default function App() {
  const [addressInput, setAddressInput] = useState('');
  const [selectedChainId, setSelectedChainId] = useState<string>(SUPPORTED_CHAINS[0].id);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'all' | 'detected' | 'safe'>('all');
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);

  // Check backend & Tatum API status on load
  useEffect(() => {
    async function checkApi() {
      try {
        const res = await fetch('/api/tatum/status');
        const data: unknown = await res.json();
        if (data && typeof data === 'object' && 'status' in data) {
          const s = (data as { status: unknown }).status;
          setApiConnected(s === 'connected');
        } else {
          setApiConnected(false);
        }
      } catch {
        setApiConnected(false);
      }
    }
    checkApi();
  }, []);

  const handleScan = async (targetAddr?: string, chainIdOverride?: string) => {
    const addressToScan = (targetAddr || addressInput).trim();
    const chainToUse = chainIdOverride || selectedChainId;

    if (!addressToScan) {
      setErrorMessage('Please enter a contract address to scan.');
      return;
    }

    if (!/^0x[a-fA-F0-9]{40}$/.test(addressToScan)) {
      setErrorMessage('Invalid contract address format. Must be a valid 42-character 0x EVM hex address.');
      return;
    }

    setStatus('loading');
    setErrorMessage(null);

    try {
      const res = await fetch(
        `/api/security/scan?chain=${encodeURIComponent(chainToUse)}&address=${encodeURIComponent(addressToScan)}`
      );

      const data: unknown = await res.json();

      if (!res.ok) {
        let msg = 'Security scan failed.';
        if (data && typeof data === 'object' && 'error' in data) {
          const errVal = (data as { error: unknown }).error;
          if (typeof errVal === 'string') msg = errVal;
        }
        throw new Error(msg);
      }

      if (!data || typeof data !== 'object') {
        throw new Error('Malformed response from security scanner API.');
      }

      const raw = data as Record<string, unknown>;
      const score = typeof raw.score === 'number' ? raw.score : 0;
      const address = typeof raw.address === 'string' ? raw.address : addressToScan;
      const chain = typeof raw.chain === 'string' ? raw.chain : chainToUse;
      const bytecodeLength = typeof raw.bytecodeLength === 'number' ? raw.bytecodeLength : 0;
      const isContract = Boolean(raw.isContract);
      const market_endorsed = Boolean(raw.market_endorsed);

      let info: ContractInfo | null = null;
      if (raw.info && typeof raw.info === 'object') {
        const iObj = raw.info as Record<string, unknown>;
        info = {
          is_erc20: typeof iObj.is_erc20 === 'boolean' ? iObj.is_erc20 : null,
          is_verified: typeof iObj.is_verified === 'boolean' ? iObj.is_verified : undefined,
          is_proxy: typeof iObj.is_proxy === 'boolean' ? iObj.is_proxy : undefined,
          proxy_address: typeof iObj.proxy_address === 'string' ? iObj.proxy_address : null,
          implementation_address: typeof iObj.implementation_address === 'string' ? iObj.implementation_address : null,
        };
      }

      let tokenInfo: TokenMetadata | null = null;
      if (raw.tokenInfo && typeof raw.tokenInfo === 'object') {
        const tObj = raw.tokenInfo as Record<string, unknown>;
        tokenInfo = {
          name: typeof tObj.name === 'string' ? tObj.name : undefined,
          symbol: typeof tObj.symbol === 'string' ? tObj.symbol : undefined,
          supply: typeof tObj.supply === 'string' ? tObj.supply : undefined,
          decimals: typeof tObj.decimals === 'number' ? tObj.decimals : undefined,
          logo: typeof tObj.logo === 'string' ? tObj.logo : undefined,
          tokenType: typeof tObj.tokenType === 'string' ? tObj.tokenType : undefined,
        };
      }

      const results: RiskCheck[] = [];
      if (Array.isArray(raw.results)) {
        for (const item of raw.results) {
          if (item && typeof item === 'object') {
            const rObj = item as Record<string, unknown>;
            const key = typeof rObj.key === 'string' ? rObj.key : 'unknown';
            const title = typeof rObj.title === 'string' ? rObj.title : key;
            const sub_title = typeof rObj.sub_title === 'string' ? rObj.sub_title : undefined;
            const description = typeof rObj.description === 'string' ? rObj.description : undefined;
            const value = Boolean(rObj.value);
            const severity = typeof rObj.severity === 'string' ? rObj.severity : 'medium';
            results.push({ key, title, sub_title, description, value, severity });
          }
        }
      }

      setScanResult({
        address,
        chain,
        score,
        info,
        market_endorsed,
        results,
        tokenInfo,
        bytecodeLength,
        isContract,
      });
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'An error occurred during security scanning.');
    }
  };

  const handlePresetSelect = (preset: SampleContract) => {
    setAddressInput(preset.address);
    setSelectedChainId(preset.chain);
    handleScan(preset.address, preset.chain);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  const getRiskLevel = (score: number) => {
    if (score >= 70) {
      return {
        label: 'High Risk',
        bg: 'bg-utility-error-50',
        text: 'text-utility-error-700',
        border: 'border-error-subtle',
      };
    }
    if (score >= 30) {
      return {
        label: 'Medium Risk',
        bg: 'bg-utility-warning-50',
        text: 'text-utility-warning-700',
        border: 'border-utility-warning-200',
      };
    }
    return {
      label: 'Low Risk',
      bg: 'bg-utility-success-50',
      text: 'text-utility-success-700',
      border: 'border-utility-success-200',
    };
  };

  const filteredChecks = scanResult?.results.filter((check) => {
    if (activeFilter === 'detected') return check.value === true;
    if (activeFilter === 'safe') return check.value === false;
    return true;
  }) || [];

  const detectedCount = scanResult?.results.filter((r) => r.value).length || 0;
  const safeCount = (scanResult?.results.length || 0) - detectedCount;

  return (
    <div className="min-h-screen bg-secondary text-primary font-sans flex flex-col">
      {/* App Shell Header */}
      <header className="flex flex-col gap-lg border-b border-secondary bg-primary p-xl lg:flex-row lg:items-center lg:justify-between shadow-xs sticky top-0 z-20">
        <div className="flex items-center gap-md">
          <span className="flex size-10 items-center justify-center rounded-full bg-utility-brand-50 shrink-0">
            <Shield className="size-5 shrink-0 text-fg-brand-primary" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-xs">
              <h1 className="text-heading-xs font-semibold text-primary">Smart Contract Security Scanner</h1>
              <span className="inline-flex items-center gap-xs rounded-full border border-utility-brand-200 bg-utility-brand-50 px-md py-xxs text-xs font-medium text-utility-brand-700">
                Tatum Data API v4
              </span>
            </div>
            <p className="mt-xxs text-sm text-tertiary">
              Automated on-chain vulnerability, honeypot, and centralized privilege scanner
            </p>
          </div>
        </div>

        <div className="flex items-center gap-md">
          {apiConnected === true && (
            <span className="inline-flex items-center gap-xs rounded-full border border-utility-success-200 bg-utility-success-50 px-md py-xxs text-xs font-medium text-utility-success-700">
              <span className="size-2 rounded-full bg-utility-success-600 animate-pulse" />
              Engine Live
            </span>
          )}
          {apiConnected === false && (
            <span className="inline-flex items-center gap-xs rounded-full border border-error-subtle bg-utility-error-50 px-md py-xxs text-xs font-medium text-utility-error-700">
              <ShieldAlert className="size-3.5 shrink-0 text-fg-error-primary" />
              API Key Not Configured
            </span>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-xl py-xl flex-1 w-full space-y-xl">
        {/* Search & Control Card */}
        <section className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-lg">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleScan();
            }}
            className="flex flex-col md:flex-row items-stretch gap-md"
          >
            {/* Select Dropdown Trigger */}
            <div className="md:w-56 shrink-0 relative">
              <label htmlFor="chain-selector" className="sr-only">
                Target Blockchain
              </label>
              <select
                id="chain-selector"
                value={selectedChainId}
                onChange={(e) => setSelectedChainId(e.target.value)}
                className="w-full appearance-none rounded-md bg-primary px-lg py-sm text-sm text-primary border border-primary focus-visible:ring-2 focus-visible:ring-focus-ring cursor-pointer"
              >
                {SUPPORTED_CHAINS.map((chain) => (
                  <option key={chain.id} value={chain.id}>
                    {chain.name}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-md">
                <ChevronDown className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
              </div>
            </div>

            {/* Address Input Field */}
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-md flex items-center pointer-events-none">
                <Search className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
              </div>
              <input
                type="text"
                placeholder="Enter contract or token address (0x...) to scan"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                className="w-full rounded-md bg-primary pl-10 pr-lg py-sm text-sm text-primary placeholder:text-placeholder border border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring font-mono"
              />
            </div>

            {/* Primary Action Button */}
            <button
              type="submit"
              disabled={status === 'loading'}
              className="inline-flex items-center justify-center gap-sm rounded-lg border border-transparent bg-brand-solid px-lg py-sm text-sm font-semibold text-primary-on-brand shadow-xs hover:bg-brand-solid-hover focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              {status === 'loading' ? (
                <>
                  <RefreshCw className="size-4 shrink-0 text-fg-white animate-spin" aria-hidden="true" />
                  <span>Scanning...</span>
                </>
              ) : (
                <>
                  <Shield className="size-4 shrink-0 text-fg-white" aria-hidden="true" />
                  <span>Scan Contract</span>
                </>
              )}
            </button>
          </form>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-xs text-xs">
            <span className="text-tertiary">Quick Test Contracts:</span>
            {PRESET_CONTRACTS.map((preset) => (
              <button
                key={preset.address}
                type="button"
                onClick={() => handlePresetSelect(preset)}
                className="inline-flex items-center gap-xs rounded-lg bg-primary px-sm py-xxs text-xs font-semibold text-secondary border border-primary shadow-xs hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-focus-ring font-mono"
                title={`${preset.description} on ${preset.chain}`}
              >
                <span>{preset.label}</span>
                <ArrowRight className="size-3 shrink-0 text-fg-quaternary" aria-hidden="true" />
              </button>
            ))}
          </div>

          {/* Alert Component on Error */}
          {errorMessage && (
            <div className="flex gap-lg rounded-xl bg-utility-error-50 p-xl border border-error-subtle">
              <AlertCircle className="mt-xxs size-5 shrink-0 text-utility-error-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-utility-error-600">Scan Failed</p>
                <p className="mt-xxs text-sm text-tertiary">{errorMessage}</p>
              </div>
            </div>
          )}
        </section>

        {/* Loading State with Skeletons */}
        {status === 'loading' && (
          <div className="space-y-xl">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-md">
              <div className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-md">
                <div className="h-4 w-32 animate-pulse rounded-xs bg-tertiary" />
                <div className="h-14 w-40 animate-pulse rounded-xs bg-tertiary" />
                <div className="h-2 w-full animate-pulse rounded-xs bg-tertiary" />
              </div>
              <div className="rounded-xl border border-secondary bg-primary p-xl shadow-xs lg:col-span-2 space-y-md">
                <div className="h-5 w-48 animate-pulse rounded-xs bg-tertiary" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-16 animate-pulse rounded-xs bg-tertiary" />
                  ))}
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-secondary bg-primary p-xl shadow-xs space-y-md">
              <div className="h-5 w-40 animate-pulse rounded-xs bg-tertiary" />
              <div className="space-y-sm">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 w-full animate-pulse rounded-xs bg-tertiary" />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Idle Empty State with Featured Icon */}
        {status === 'idle' && !scanResult && (
          <div className="rounded-xl border border-secondary bg-primary p-4xl text-center space-y-md shadow-xs">
            <span className="flex size-14 mx-auto items-center justify-center rounded-full bg-secondary">
              <ShieldCheck className="size-7 shrink-0 text-fg-secondary" aria-hidden="true" />
            </span>
            <div className="space-y-xs max-w-lg mx-auto">
              <h3 className="text-heading-xs font-semibold text-primary">Scan Any Smart Contract for Vulnerabilities</h3>
              <p className="text-sm text-tertiary">
                Enter any EVM smart contract or token address to inspect on-chain security risks:
                Honeypot detection, ERC-20 compliance, centralized owner privileges, and blacklist capabilities.
              </p>
            </div>
            <div className="pt-sm">
              <button
                type="button"
                onClick={() => handlePresetSelect(PRESET_CONTRACTS[0])}
                className="inline-flex items-center gap-sm rounded-lg bg-primary px-lg py-sm text-sm font-semibold text-secondary border border-primary shadow-xs hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <span>Try Demo Scan: USDT Token</span>
                <ArrowRight className="size-4 shrink-0 text-fg-secondary" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Scan Results Panel */}
        {scanResult && status !== 'loading' && (
          <div className="space-y-xl">
            {/* Top Row: Score Card + Contract Info Card */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-md">
              {/* Risk Score Card */}
              <section className="rounded-xl border border-secondary bg-primary p-xl shadow-xs flex flex-col justify-between space-y-lg">
                <div className="space-y-sm">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-tertiary uppercase tracking-wider">Overall Risk Score</p>
                    {(() => {
                      const risk = getRiskLevel(scanResult.score);
                      return (
                        <span className={`inline-flex items-center gap-xs rounded-full border ${risk.border} ${risk.bg} px-md py-xxs text-xs font-medium ${risk.text}`}>
                          {scanResult.score >= 70 ? (
                            <ShieldAlert className="size-3.5 shrink-0 text-fg-error-primary" />
                          ) : scanResult.score >= 30 ? (
                            <AlertTriangle className="size-3.5 shrink-0 text-fg-warning-primary" />
                          ) : (
                            <ShieldCheck className="size-3.5 shrink-0 text-fg-success-primary" />
                          )}
                          {risk.label}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="pt-sm flex items-baseline gap-xs">
                    <span className="text-heading-xl font-bold text-primary font-mono">{scanResult.score}</span>
                    <span className="text-md text-tertiary font-semibold">/ 100</span>
                  </div>

                  {/* Progress Bar per guidelines/components/progress-bar.md */}
                  <div className="space-y-xs pt-xs">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-tertiary">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          scanResult.score >= 70
                            ? 'bg-utility-error-600'
                            : scanResult.score >= 30
                            ? 'bg-utility-warning-600'
                            : 'bg-utility-success-600'
                        }`}
                        style={{ width: `${Math.max(scanResult.score, 4)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-tertiary">
                      <span>0 Safe</span>
                      <span>50 Moderate</span>
                      <span>100 Critical</span>
                    </div>
                  </div>

                  <p className="mt-md text-xs text-tertiary">
                    {scanResult.score >= 70
                      ? 'Critical risks detected. This contract exhibits dangerous centralized controls or scam flags.'
                      : scanResult.score >= 30
                      ? 'Moderate risk score. Review detected privileged operations and transfer constraints.'
                      : 'Low risk detected. Contract exhibits standard functionality and passed evaluations.'}
                  </p>
                </div>

                <div className="pt-md border-t border-secondary grid grid-cols-2 gap-sm text-center">
                  <div className="p-sm rounded-lg bg-secondary">
                    <div className="text-xs text-tertiary">Risks Detected</div>
                    <div className="mt-xxs text-heading-xs font-semibold text-utility-error-700">{detectedCount}</div>
                  </div>
                  <div className="p-sm rounded-lg bg-secondary">
                    <div className="text-xs text-tertiary">Passed Checks</div>
                    <div className="mt-xxs text-heading-xs font-semibold text-utility-success-700">{safeCount}</div>
                  </div>
                </div>
              </section>

              {/* Contract Metadata Card */}
              <section className="rounded-xl border border-secondary bg-primary p-xl shadow-xs lg:col-span-2 flex flex-col justify-between space-y-lg">
                <div className="space-y-md">
                  <div className="flex items-center justify-between flex-wrap gap-sm">
                    <div className="flex items-center gap-sm">
                      {scanResult.tokenInfo?.logo ? (
                        <img
                          src={scanResult.tokenInfo.logo}
                          alt={scanResult.tokenInfo.symbol || 'token'}
                          className="size-8 rounded-full object-contain bg-secondary shrink-0"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <span className="flex size-8 items-center justify-center rounded-full bg-secondary shrink-0">
                          <Code2 className="size-4 shrink-0 text-fg-secondary" aria-hidden="true" />
                        </span>
                      )}
                      <div>
                        <h3 className="text-heading-xs font-semibold text-primary">
                          {scanResult.tokenInfo?.name || 'Smart Contract'}
                          {scanResult.tokenInfo?.symbol ? ` (${scanResult.tokenInfo.symbol})` : ''}
                        </h3>
                        <div className="flex items-center gap-xs mt-xxs">
                          <span className="text-xs text-tertiary capitalize">{scanResult.chain}</span>
                          {scanResult.isContract ? (
                            <span className="inline-flex items-center gap-xs rounded-full border border-utility-success-200 bg-utility-success-50 px-md py-xxs text-xs font-medium text-utility-success-700">
                              <CheckCircle2 className="size-3 text-fg-success-primary" />
                              Active Contract
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-xs rounded-full border border-utility-warning-200 bg-utility-warning-50 px-md py-xxs text-xs font-medium text-utility-warning-700">
                              <AlertCircle className="size-3 text-fg-warning-primary" />
                              No Bytecode (EOA)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Copyable Address Box */}
                    <div className="flex items-center gap-xs bg-secondary px-sm py-xs rounded-md border border-secondary font-mono text-xs">
                      <span className="text-secondary">{scanResult.address}</span>
                      <button
                        onClick={() => handleCopy(scanResult.address)}
                        className="p-xxs hover:bg-primary rounded text-tertiary hover:text-primary transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring"
                        title="Copy contract address"
                      >
                        {copiedAddress ? (
                          <Check className="size-3.5 text-fg-success-primary" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Metadata Matrix */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-md pt-sm">
                    <div className="p-md rounded-lg bg-secondary border border-secondary space-y-xxs">
                      <div className="text-xs text-tertiary">Bytecode Size</div>
                      <div className="text-sm font-semibold text-primary font-mono">
                        {scanResult.bytecodeLength > 0
                          ? `${(scanResult.bytecodeLength / 1024).toFixed(2)} KB`
                          : '0 KB'}
                      </div>
                      <div className="text-xs text-quaternary">{scanResult.bytecodeLength.toLocaleString()} bytes</div>
                    </div>

                    <div className="p-md rounded-lg bg-secondary border border-secondary space-y-xxs">
                      <div className="text-xs text-tertiary">ERC-20 Compliant</div>
                      <div className="text-sm font-semibold text-primary">
                        {scanResult.info?.is_erc20 === true
                          ? 'Yes (Compliant)'
                          : scanResult.info?.is_erc20 === false
                          ? 'No'
                          : 'Non-ERC20 / Other'}
                      </div>
                      <div className="text-xs text-quaternary">{scanResult.tokenInfo?.tokenType || 'Contract standard'}</div>
                    </div>

                    <div className="p-md rounded-lg bg-secondary border border-secondary space-y-xxs">
                      <div className="text-xs text-tertiary">Verified Code</div>
                      <div className="text-sm font-semibold text-primary">
                        {scanResult.info?.is_verified ? (
                          <span className="text-utility-success-700">Verified</span>
                        ) : (
                          <span className="text-tertiary">Unverified</span>
                        )}
                      </div>
                      <div className="text-xs text-quaternary">Source transparency</div>
                    </div>

                    <div className="p-md rounded-lg bg-secondary border border-secondary space-y-xxs">
                      <div className="text-xs text-tertiary">Proxy Pattern</div>
                      <div className="text-sm font-semibold text-primary">
                        {scanResult.info?.is_proxy ? (
                          <span className="text-utility-warning-700">Upgradeable Proxy</span>
                        ) : (
                          <span className="text-secondary">Immutable / Direct</span>
                        )}
                      </div>
                      <div className="text-xs text-quaternary truncate">
                        {scanResult.info?.implementation_address
                          ? `Impl: ${scanResult.info.implementation_address.slice(0, 8)}...`
                          : 'Single implementation'}
                      </div>
                    </div>
                  </div>

                  {/* Token Details If Available */}
                  {scanResult.tokenInfo && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-md pt-xs border-t border-secondary text-xs">
                      <div>
                        <span className="text-tertiary">Total Supply: </span>
                        <span className="font-mono font-medium text-primary">
                          {scanResult.tokenInfo.supply
                            ? parseFloat(scanResult.tokenInfo.supply).toLocaleString()
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-tertiary">Decimals: </span>
                        <span className="font-medium text-primary">
                          {typeof scanResult.tokenInfo.decimals === 'number'
                            ? scanResult.tokenInfo.decimals
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-tertiary">Market Endorsed: </span>
                        <span className="font-medium text-primary">
                          {scanResult.market_endorsed ? 'Yes' : 'No'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Evaluated Risk Checks Table Section */}
            <section className="overflow-hidden rounded-xl border border-secondary bg-primary shadow-xs">
              {/* Header and Filter Tab Strip per guidelines/components/tabs.md */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-secondary px-xl pt-lg bg-primary gap-md">
                <div className="pb-sm">
                  <h3 className="text-heading-xs font-semibold text-primary">Evaluated Risk Checks</h3>
                  <p className="mt-xxs text-xs text-tertiary">
                    Detailed breakdown of automated on-chain risk evaluations performed on this contract
                  </p>
                </div>

                {/* Tabs bar */}
                <div className="flex gap-lg border-b border-secondary -mb-px">
                  <button
                    onClick={() => setActiveFilter('all')}
                    className={`border-b-2 px-md py-sm text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring ${
                      activeFilter === 'all'
                        ? 'border-brand text-brand-primary'
                        : 'border-transparent text-tertiary hover:text-secondary'
                    }`}
                  >
                    All Checks ({scanResult.results.length})
                  </button>
                  <button
                    onClick={() => setActiveFilter('detected')}
                    className={`border-b-2 px-md py-sm text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring ${
                      activeFilter === 'detected'
                        ? 'border-brand text-brand-primary'
                        : 'border-transparent text-tertiary hover:text-secondary'
                    }`}
                  >
                    Detected Risks ({detectedCount})
                  </button>
                  <button
                    onClick={() => setActiveFilter('safe')}
                    className={`border-b-2 px-md py-sm text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-focus-ring ${
                      activeFilter === 'safe'
                        ? 'border-brand text-brand-primary'
                        : 'border-transparent text-tertiary hover:text-secondary'
                    }`}
                  >
                    Passed ({safeCount})
                  </button>
                </div>
              </div>

              {/* Table Body */}
              {filteredChecks.length === 0 ? (
                <div className="p-4xl text-center space-y-sm">
                  <span className="flex size-12 mx-auto items-center justify-center rounded-full bg-secondary">
                    <CheckCircle2 className="size-6 shrink-0 text-fg-success-primary" aria-hidden="true" />
                  </span>
                  <p className="text-sm font-semibold text-primary">No risk checks match the selected filter</p>
                  <p className="text-xs text-tertiary">All evaluated checks under this category passed safely.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="sticky top-0 z-10 bg-secondary">
                      <tr className="border-b border-secondary text-left">
                        <th className="px-3xl py-md text-sm font-semibold text-quaternary">Risk Check</th>
                        <th className="px-3xl py-md text-sm font-semibold text-quaternary text-center">Status</th>
                        <th className="px-3xl py-md text-sm font-semibold text-quaternary text-center">Severity</th>
                        <th className="px-3xl py-md text-sm font-semibold text-quaternary">Analysis & Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredChecks.map((check) => (
                        <tr
                          key={check.key}
                          className="border-b border-secondary hover:bg-secondary-hover focus-visible:ring-2 focus-visible:ring-focus-ring"
                        >
                          <td className="px-3xl py-xl text-md text-primary font-medium align-top">
                            <div className="font-semibold text-primary">{check.title}</div>
                            {check.sub_title && (
                              <div className="text-xs text-tertiary mt-xxs">{check.sub_title}</div>
                            )}
                          </td>

                          <td className="px-3xl py-xl align-top text-center">
                            {check.value ? (
                              <span className="inline-flex items-center gap-xs rounded-full border border-error-subtle bg-utility-error-50 px-md py-xxs text-xs font-medium text-utility-error-700">
                                <XCircle className="size-3.5 shrink-0 text-fg-error-primary" />
                                Detected
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-xs rounded-full border border-utility-success-200 bg-utility-success-50 px-md py-xxs text-xs font-medium text-utility-success-700">
                                <CheckCircle2 className="size-3.5 shrink-0 text-fg-success-primary" />
                                Passed
                              </span>
                            )}
                          </td>

                          <td className="px-3xl py-xl align-top text-center">
                            <span
                              className={`inline-flex items-center rounded-full px-sm py-xxs text-xs font-medium uppercase tracking-wider ${
                                check.severity === 'high'
                                  ? 'bg-utility-error-50 text-utility-error-700 border border-error-subtle'
                                  : check.severity === 'medium'
                                  ? 'bg-utility-warning-50 text-utility-warning-700 border border-utility-warning-200'
                                  : check.severity === 'low'
                                  ? 'bg-utility-brand-50 text-utility-brand-700 border border-utility-brand-200'
                                  : 'bg-secondary text-tertiary border border-secondary'
                              }`}
                            >
                              {check.severity || 'info'}
                            </span>
                          </td>

                          <td className="px-3xl py-xl text-md text-tertiary align-top">
                            <p className="text-secondary leading-relaxed">
                              {check.description || 'No additional explanation available.'}
                            </p>
                            <div className="text-xs text-quaternary font-mono mt-xs">
                              Identifier: {check.key}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-secondary bg-primary py-lg px-xl text-xs text-tertiary">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-sm">
          <span>Tatum Smart Contract Security Engine</span>
          <div className="flex items-center gap-md">
            <span>Powered by Tatum Data API v4</span>
            <span>•</span>
            <span>EVM Security & Risk Analysis</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
