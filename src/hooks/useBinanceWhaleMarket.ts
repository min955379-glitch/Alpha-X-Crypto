import { useEffect, useRef, useState } from "react";
import {
  whaleSymbols,
  type WhaleConfidence,
  type WhaleOrderBookWatch,
  type WhaleSymbol,
  type WhaleTrade
} from "../data/whaleTrackerData";
import { type MarketConnectionState } from "../services/binance";
import {
  type AggregateTrade,
  type CombinedStreamMessage,
  type DepthSnapshot,
  type LongShortRatioItem,
  type OpenInterestHistItem,
  type OpenInterestResponse,
  type PremiumIndexResponse,
  toNumber,
  summarizeOpenInterestHistory
} from "../services/marketAnalysis";

type RawWhaleTrade = AggregateTrade & {
  symbol: WhaleSymbol;
};

type WallSample = {
  timestamp: number;
  wallRatio: number;
  wallValueUsd: number;
};

type WhaleMarketContextBias = "bullish" | "bearish" | "neutral";

export type WhaleMarketContext = {
  symbol: WhaleSymbol;
  bias: WhaleMarketContextBias;
  headline: string;
  summary: string;
  detail: string;
  fundingRate: number | null;
  longShortRatio: number | null;
  openInterestChange: number | null;
  openInterestValue: number | null;
  updatedAt: number;
};

type WhaleMarketState = {
  trades: WhaleTrade[];
  orderBooks: WhaleOrderBookWatch[];
  contexts: WhaleMarketContext[];
  connectionState: MarketConnectionState;
  statusNote: string;
  lastUpdatedAt: number | null;
};

type TickerDirection = "buy" | "sell";

const SPOT_BASE = "https://api.binance.com";
const FUTURES_BASE = "https://fapi.binance.com";
const SPOT_WS_BASE = "wss://stream.binance.com:9443/stream?streams=";
const SYMBOLS = whaleSymbols.map((item) => item.symbol);
const MIN_WHALE_NOTIONAL = 50000;
const MAX_TRADES_PER_SYMBOL = 40;
const MAX_TOTAL_TRADES = 80;
const TRADE_LOOKBACK_MS = 30 * 60_000;
const CLUSTER_GAP_MS = 90_000;
const ORDER_FLOW_LOOKBACK_MS = 10 * 60_000;
const DEPTH_POLL_MS = 12_000;
const CONTEXT_POLL_MS = 60_000;
const RECONNECT_DELAY_MS = 3_000;
const WALL_HISTORY_WINDOW_MS = 3 * 60_000;

function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  return fetch(url, { signal }).then(async (response) => {
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }

    return (await response.json()) as T;
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatSignedPercent(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) {
    return "--";
  }

  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

function formatCompactValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "--";
  }

  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: value >= 1_000_000 ? 2 : 1
  }).format(value);
}

function formatClusterStamp(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatSymbolAsset(symbol: WhaleSymbol): string {
  return symbol.replace("USDT", "");
}

function getTradeId(trade: RawWhaleTrade): string {
  return `binance-${trade.symbol}-${trade.T}-${trade.p}-${trade.q}-${trade.m ? "sell" : "buy"}`;
}

function getTradeSide(trade: AggregateTrade): TickerDirection {
  return trade.m ? "sell" : "buy";
}

function getTradeValue(trade: AggregateTrade): number {
  return toNumber(trade.p) * toNumber(trade.q);
}

function getMinutesAgo(timestamp: number, now: number): number {
  return Math.max(0, Math.round((now - timestamp) / 60_000));
}

function getTradeBehavior(side: TickerDirection, usdValue: number, chunks: number): string {
  if (side === "buy") {
    if (chunks >= 4) {
      return "Consecutive taker buys";
    }
    if (usdValue >= 1_000_000) {
      return "Large aggressive sweep";
    }
    if (usdValue >= 500_000) {
      return "High-volume chasing buy";
    }
    return "Taker buys lifting price";
  }

  if (chunks >= 4) {
    return "Consecutive taker sells";
  }
  if (usdValue >= 1_000_000) {
    return "Large aggressive distribution";
  }
  if (usdValue >= 500_000) {
    return "high position put capacity Sell";
  }
  return "Taker sells pressing price";
}

function getTradeConfidence(usdValue: number, chunks: number): WhaleConfidence {
  if (usdValue >= 1_000_000 || chunks >= 4) {
    return "High";
  }

  if (usdValue >= 500_000 || chunks >= 2) {
    return "Medium-high";
  }

  return "Medium";
}

function summarizeClusterNote(chunks: number): string {
  if (chunks >= 4) {
    return "short when within appear many trade continuous Trade, already press aggTrade assemble kind. label express Trade cluster, not representative Real bank account identity or On-chain address. ";
  }

  if (chunks >= 2) {
    return "detect to approximate Order split rhythm, label come from Binance aggTrade assemble kind, not representative Real bank account identity or On-chain address. ";
  }

  return "Current use bill trade or scattered Large trades rely mainly on, label come from Binance aggTrade assemble kind, not representative Real bank account identity or On-chain address. ";
}

function buildTrades(tradesBySymbol: Partial<Record<WhaleSymbol, RawWhaleTrade[]>>, now: number): WhaleTrade[] {
  const clusterByTradeId = new Map<string, string>();
  const clusterSize = new Map<string, number>();
  const clusterLabel = new Map<string, string>();

  for (const symbol of SYMBOLS) {
    const symbolTrades = [...(tradesBySymbol[symbol] ?? [])]
      .filter((trade) => now - trade.T <= TRADE_LOOKBACK_MS && getTradeValue(trade) >= MIN_WHALE_NOTIONAL)
      .sort((left, right) => left.T - right.T);

    let currentClusterKey: string | null = null;
    let currentClusterStart = 0;
    let currentSide: TickerDirection | null = null;
    let previousTimestamp = 0;

    for (const trade of symbolTrades) {
      const side = getTradeSide(trade);
      const shouldSplitCluster =
        currentClusterKey === null ||
        currentSide !== side ||
        trade.T - previousTimestamp > CLUSTER_GAP_MS;

      if (shouldSplitCluster) {
        currentClusterStart = trade.T;
        currentClusterKey = `${symbol}-${side}-${currentClusterStart}`;
        currentSide = side;
        clusterLabel.set(
          currentClusterKey,
          `AggTrade Cluster  |  ${formatSymbolAsset(symbol)} ${side === "buy" ? "Bid" : "Ask"} ${formatClusterStamp(currentClusterStart)}`
        );
      }

      const tradeId = getTradeId(trade);
      const clusterKey = currentClusterKey ?? `${symbol}-${side}-${trade.T}`;
      clusterByTradeId.set(tradeId, clusterKey);
      clusterSize.set(clusterKey, (clusterSize.get(clusterKey) ?? 0) + 1);
      previousTimestamp = trade.T;
    }
  }

  const normalizedTrades = SYMBOLS.flatMap((symbol) => tradesBySymbol[symbol] ?? [])
    .filter((trade) => now - trade.T <= TRADE_LOOKBACK_MS && getTradeValue(trade) >= MIN_WHALE_NOTIONAL)
    .sort((left, right) => right.T - left.T)
    .slice(0, MAX_TOTAL_TRADES)
    .map<WhaleTrade>((trade) => {
      const usdValue = getTradeValue(trade);
      const side = getTradeSide(trade);
      const tradeId = getTradeId(trade);
      const clusterKey = clusterByTradeId.get(tradeId) ?? `${trade.symbol}-${side}-${trade.T}`;
      const chunks = clusterSize.get(clusterKey) ?? 1;

      return {
        id: tradeId,
        minutesAgo: getMinutesAgo(trade.T, now),
        clusterLabel:
          clusterLabel.get(clusterKey) ??
          `AggTrade Cluster  |  ${formatSymbolAsset(trade.symbol)} ${side === "buy" ? "Bid" : "Ask"} ${formatClusterStamp(trade.T)}`,
        symbol: trade.symbol,
        quantity: toNumber(trade.q),
        price: toNumber(trade.p),
        usdValue,
        side,
        behavior: getTradeBehavior(side, usdValue, chunks),
        confidence: getTradeConfidence(usdValue, chunks),
        chunks,
        note: summarizeClusterNote(chunks)
      };
    });

  return normalizedTrades;
}

function buildDepthSummary(symbol: WhaleSymbol, depth: DepthSnapshot, trades: RawWhaleTrade[], history: WallSample[], now: number) {
  const bids = depth.bids
    .map(([price, quantity]) => {
      const numericPrice = toNumber(price);
      const numericQuantity = toNumber(quantity);
      return {
        price: numericPrice,
        quantity: numericQuantity,
        value: numericPrice * numericQuantity
      };
    })
    .filter((item) => item.price > 0 && item.quantity > 0);
  const asks = depth.asks
    .map(([price, quantity]) => {
      const numericPrice = toNumber(price);
      const numericQuantity = toNumber(quantity);
      return {
        price: numericPrice,
        quantity: numericQuantity,
        value: numericPrice * numericQuantity
      };
    })
    .filter((item) => item.price > 0 && item.quantity > 0);

  if (bids.length === 0 || asks.length === 0) {
    return null;
  }

  const totalBidDepthUsd = bids.reduce((total, item) => total + item.value, 0);
  const largestBid = bids.reduce((current, item) => {
    return item.value > current.value ? item : current;
  }, bids[0]);
  const largestAsk = asks.reduce((current, item) => {
    return item.value > current.value ? item : current;
  }, asks[0]);
  const wallRatio = totalBidDepthUsd > 0 ? largestBid.value / totalBidDepthUsd : 0;
  const recentTrades = trades.filter((trade) => now - trade.T <= ORDER_FLOW_LOOKBACK_MS);
  const buyNotional = recentTrades.reduce((total, trade) => {
    return getTradeSide(trade) === "buy" ? total + getTradeValue(trade) : total;
  }, 0);
  const recentTradeNotional = recentTrades.reduce((total, trade) => total + getTradeValue(trade), 0);
  const takerBuyRatio = recentTradeNotional > 0 ? buyNotional / recentTradeNotional : 0.5;
  const recentHistory = history.filter((item) => now - item.timestamp <= WALL_HISTORY_WINDOW_MS);
  const maxRecentWallValue = recentHistory.reduce((maxValue, item) => Math.max(maxValue, item.wallValueUsd), largestBid.value);
  const maxRecentWallRatio = recentHistory.reduce((maxValue, item) => Math.max(maxValue, item.wallRatio), wallRatio);
  const valueRetention = maxRecentWallValue > 0 ? largestBid.value / maxRecentWallValue : 1;
  const ratioRetention = maxRecentWallRatio > 0 ? wallRatio / maxRecentWallRatio : 1;
  const cancelRisk = clamp(1 - valueRetention * 0.65 - ratioRetention * 0.35, 0.06, 0.78);
  const topBidPrices = bids.slice(0, Math.min(3, bids.length)).map((item) => item.price);
  const absorptionLow = Math.min(...topBidPrices);
  const absorptionHigh = Math.max(...topBidPrices);

  return {
    symbol,
    wallPrice: largestBid.price,
    wallValueUsd: largestBid.value,
    totalBidDepthUsd,
    wallRatio,
    takerBuyRatio,
    cancelRisk,
    absorptionZone: `${absorptionLow.toFixed(absorptionLow >= 1000 ? 0 : 2)} - ${absorptionHigh.toFixed(absorptionHigh >= 1000 ? 0 : 2)}`,
    confirmationZone: `station on ${largestAsk.price.toFixed(largestAsk.price >= 1000 ? 0 : 2)}`,
    invalidationZone: `Break below ${absorptionLow.toFixed(absorptionLow >= 1000 ? 0 : 2)}`,
    status:
      wallRatio >= 0.3
        ? cancelRisk < 0.35
          ? "Real Buy wall dominate, Absorption Stable"
          : "have Buy wall but keep degree Decrease, require prevent Cancel"
        : "Order book more Balanced, scurry not form outstanding Buy wall",
    spoofingSignal:
      cancelRisk >= 0.45
        ? `near 3 minutes Buy wall retention Decrease to ${(1 - cancelRisk).toFixed(0)}%, exist fast Cancel risk. `
        : `near 3 minutes Buy wall retention ${(1 - cancelRisk).toFixed(0)}%, Current not appear clear fast withdraw from. `
  } satisfies WhaleOrderBookWatch;
}

function buildOrderBooks(
  depthBySymbol: Partial<Record<WhaleSymbol, DepthSnapshot>>,
  tradesBySymbol: Partial<Record<WhaleSymbol, RawWhaleTrade[]>>,
  wallHistoryBySymbol: Partial<Record<WhaleSymbol, WallSample[]>>,
  now: number
): WhaleOrderBookWatch[] {
  return SYMBOLS.map((symbol) => {
    const depth = depthBySymbol[symbol];
    if (!depth) {
      return null;
    }

    return buildDepthSummary(symbol, depth, tradesBySymbol[symbol] ?? [], wallHistoryBySymbol[symbol] ?? [], now);
  }).filter((item): item is WhaleOrderBookWatch => item !== null);
}

function getContextBias(
  fundingRate: number | null,
  longShortRatio: number | null,
  openInterestChange: number | null
): WhaleMarketContextBias {
  if (fundingRate !== null && longShortRatio !== null && fundingRate < -0.01 && longShortRatio < 0.95) {
    return "bullish";
  }

  if (fundingRate !== null && longShortRatio !== null && fundingRate > 0.03 && longShortRatio > 1.15) {
    return "bearish";
  }

  if (openInterestChange !== null && openInterestChange >= 4) {
    return longShortRatio !== null && longShortRatio >= 1 ? "bullish" : "neutral";
  }

  return "neutral";
}

function buildContextHeadline(
  bias: WhaleMarketContextBias,
  openInterestChange: number | null,
  longShortRatio: number | null
): string {
  if (bias === "bullish") {
    return "Bears crowded, be mindful force empty";
  }

  if (bias === "bearish") {
    return "Bulls Crowded, be on the alert Pullback";
  }

  if (openInterestChange !== null && openInterestChange >= 3) {
    return "Leverage capital returning";
  }

  if (openInterestChange !== null && openInterestChange <= -3) {
    return "Leverage cooling";
  }

  if (longShortRatio !== null && longShortRatio < 0.95) {
    return "structure bias empty, Waiting turn around nature";
  }

  return "Derivatives structure neutral";
}

function buildContextDetail(
  bias: WhaleMarketContextBias,
  fundingRate: number | null,
  longShortRatio: number | null,
  openInterestChange: number | null
): string {
  if (bias === "bullish") {
    return `Funding rate ${formatSignedPercent(fundingRate, 3)}, Long/short ratio ${longShortRatio?.toFixed(2) ?? "--"}, partial towards sth'Bears more Crowded'of turn around nature structure. `;
  }

  if (bias === "bearish") {
    return `Funding rate ${formatSignedPercent(fundingRate, 3)}, Long/short ratio ${longShortRatio?.toFixed(2) ?? "--"}, Bulls Leverage bias Crowded, require prevent curve remove. `;
  }

  if (openInterestChange !== null && openInterestChange >= 3) {
    return `Open interest ${formatSignedPercent(openInterestChange, 1)}, Description Leverage Capital In progress flow back, can be used for for Trade stream after of background confirm. `;
  }

  if (openInterestChange !== null && openInterestChange <= -3) {
    return `Open interest ${formatSignedPercent(openInterestChange, 1)}, Leverage In progress clear out accumulated items, short term continue nature regular will Decrease. `;
  }

  return "Current use Binance Futures public API one's conduct Capital background, no more reveal forge On-chain address sample. ";
}

function buildWhaleContext(args: {
  symbol: WhaleSymbol;
  fundingRate: number | null;
  longShortRatio: number | null;
  openInterestChange: number | null;
  openInterestValue: number | null;
  updatedAt: number;
}): WhaleMarketContext {
  const bias = getContextBias(args.fundingRate, args.longShortRatio, args.openInterestChange);

  return {
    symbol: args.symbol,
    bias,
    headline: buildContextHeadline(bias, args.openInterestChange, args.longShortRatio),
    summary: `Funding rate ${formatSignedPercent(args.fundingRate, 3)}  |  Long/short ratio ${
      args.longShortRatio?.toFixed(2) ?? "--"
    }  |  OI ${formatSignedPercent(args.openInterestChange, 1)}  |  ${formatCompactValue(args.openInterestValue)} ${formatSymbolAsset(args.symbol)}`,
    detail: buildContextDetail(bias, args.fundingRate, args.longShortRatio, args.openInterestChange),
    fundingRate: args.fundingRate,
    longShortRatio: args.longShortRatio,
    openInterestChange: args.openInterestChange,
    openInterestValue: args.openInterestValue,
    updatedAt: args.updatedAt
  };
}

async function fetchSymbolContext(symbol: WhaleSymbol, signal: AbortSignal): Promise<WhaleMarketContext | null> {
  const requests = await Promise.allSettled([
    fetchJson<PremiumIndexResponse>(`${FUTURES_BASE}/fapi/v1/premiumIndex?symbol=${symbol}`, signal),
    fetchJson<OpenInterestResponse>(`${FUTURES_BASE}/fapi/v1/openInterest?symbol=${symbol}`, signal),
    fetchJson<OpenInterestHistItem[]>(`${FUTURES_BASE}/futures/data/openInterestHist?symbol=${symbol}&period=5m&limit=2`, signal),
    fetchJson<LongShortRatioItem[]>(
      `${FUTURES_BASE}/futures/data/globalLongShortAccountRatio?symbol=${symbol}&period=5m&limit=1`,
      signal
    )
  ]);

  const premiumIndex = requests[0].status === "fulfilled" ? requests[0].value : null;
  const openInterest = requests[1].status === "fulfilled" ? requests[1].value : null;
  const openInterestHist = requests[2].status === "fulfilled" ? requests[2].value : null;
  const longShortRatio = requests[3].status === "fulfilled" ? requests[3].value : null;

  if (!premiumIndex && !openInterest && !openInterestHist && !longShortRatio) {
    return null;
  }

  const openInterestCurrent = toNumber(openInterest?.openInterest);
  const history = summarizeOpenInterestHistory(openInterestHist);
  const openInterestValue = history.current ?? (openInterestCurrent || null);
  const openInterestChange = history.changePercent;

  return buildWhaleContext({
    symbol,
    fundingRate: premiumIndex ? toNumber(premiumIndex.lastFundingRate) * 100 : null,
    longShortRatio: longShortRatio?.[0] ? toNumber(longShortRatio[0].longShortRatio) : null,
    openInterestChange,
    openInterestValue,
    updatedAt: Date.now()
  });
}

function pruneTrades(trades: RawWhaleTrade[], now: number): RawWhaleTrade[] {
  return trades
    .filter((trade) => now - trade.T <= TRADE_LOOKBACK_MS && getTradeValue(trade) >= MIN_WHALE_NOTIONAL)
    .sort((left, right) => right.T - left.T)
    .slice(0, MAX_TRADES_PER_SYMBOL);
}

function pushWallHistory(
  wallHistoryBySymbol: Partial<Record<WhaleSymbol, WallSample[]>>,
  symbol: WhaleSymbol,
  depth: DepthSnapshot,
  now: number
) {
  const bids = depth.bids
    .map(([price, quantity]) => {
      const numericPrice = toNumber(price);
      const numericQuantity = toNumber(quantity);
      return {
        value: numericPrice * numericQuantity
      };
    })
    .filter((item) => item.value > 0);

  if (bids.length === 0) {
    return;
  }

  const totalBidDepthUsd = bids.reduce((total, item) => total + item.value, 0);
  const largestBid = bids.reduce((current, item) => {
    return item.value > current.value ? item : current;
  }, bids[0]);
  const nextHistory = [...(wallHistoryBySymbol[symbol] ?? []), {
    timestamp: now,
    wallValueUsd: largestBid.value,
    wallRatio: totalBidDepthUsd > 0 ? largestBid.value / totalBidDepthUsd : 0
  }].filter((item) => now - item.timestamp <= WALL_HISTORY_WINDOW_MS);

  wallHistoryBySymbol[symbol] = nextHistory;
}

export function useBinanceWhaleMarket(): WhaleMarketState {
  const [state, setState] = useState<WhaleMarketState>({
    trades: [],
    orderBooks: [],
    contexts: [],
    connectionState: "connecting",
    statusNote: "Connecting Binance aggTrade, Depth Snapshot and Futures public API...",
    lastUpdatedAt: null
  });

  const tradesBySymbolRef = useRef<Partial<Record<WhaleSymbol, RawWhaleTrade[]>>>({});
  const depthBySymbolRef = useRef<Partial<Record<WhaleSymbol, DepthSnapshot>>>({});
  const wallHistoryBySymbolRef = useRef<Partial<Record<WhaleSymbol, WallSample[]>>>({});
  const contextsBySymbolRef = useRef<Partial<Record<WhaleSymbol, WhaleMarketContext>>>({});

  useEffect(() => {
    let ignore = false;
    let reconnectTimer = 0;
    let depthTimer = 0;
    let contextTimer = 0;
    let heartbeatTimer = 0;
    let socket: WebSocket | null = null;
    const controller = new AbortController();

    const refreshState = (partial?: Partial<WhaleMarketState>) => {
      if (ignore) {
        return;
      }

      const now = Date.now();
      const trades = buildTrades(tradesBySymbolRef.current, now);
      const orderBooks = buildOrderBooks(
        depthBySymbolRef.current,
        tradesBySymbolRef.current,
        wallHistoryBySymbolRef.current,
        now
      );
      const contexts = SYMBOLS.map((symbol) => contextsBySymbolRef.current[symbol]).filter(
        (item): item is WhaleMarketContext => item !== undefined
      );

      setState((current) => ({
        ...current,
        trades,
        orderBooks,
        contexts,
        ...partial,
        lastUpdatedAt: partial?.lastUpdatedAt ?? current.lastUpdatedAt
      }));
    };

    const hydrateTrades = async () => {
      const responses = await Promise.allSettled(
        SYMBOLS.map((symbol) =>
          fetchJson<AggregateTrade[]>(
            `${SPOT_BASE}/api/v3/aggTrades?symbol=${symbol}&limit=120`,
            controller.signal
          ).then((trades) => ({ symbol, trades }))
        )
      );

      const now = Date.now();

      for (const response of responses) {
        if (response.status !== "fulfilled") {
          continue;
        }

        tradesBySymbolRef.current[response.value.symbol] = pruneTrades(
          response.value.trades.map((trade) => ({
            ...trade,
            symbol: response.value.symbol
          })),
          now
        );
      }
    };

    const hydrateDepth = async () => {
      const responses = await Promise.allSettled(
        SYMBOLS.map((symbol) =>
          fetchJson<DepthSnapshot>(`${SPOT_BASE}/api/v3/depth?symbol=${symbol}&limit=20`, controller.signal).then((depth) => ({
            symbol,
            depth
          }))
        )
      );

      const now = Date.now();

      for (const response of responses) {
        if (response.status !== "fulfilled") {
          continue;
        }

        depthBySymbolRef.current[response.value.symbol] = response.value.depth;
        pushWallHistory(wallHistoryBySymbolRef.current, response.value.symbol, response.value.depth, now);
      }
    };

    const hydrateContexts = async () => {
      const responses = await Promise.allSettled(SYMBOLS.map((symbol) => fetchSymbolContext(symbol, controller.signal)));

      for (let index = 0; index < responses.length; index += 1) {
        const response = responses[index];
        const symbol = SYMBOLS[index];

        if (response.status === "fulfilled" && response.value) {
          contextsBySymbolRef.current[symbol] = response.value;
        }
      }
    };

    const connectTrades = () => {
      if (ignore) {
        return;
      }

      socket = new WebSocket(`${SPOT_WS_BASE}${SYMBOLS.map((symbol) => `${symbol.toLowerCase()}@aggTrade`).join("/")}`);

      socket.onopen = () => {
        refreshState({
          connectionState: "connecting",
          statusNote: "Binance aggTrade Live online, Order book and Futures background press fix Cyclicals Refresh. "
        });
      };

      socket.onmessage = (event) => {
        if (ignore) {
          return;
        }

        const message = JSON.parse(event.data) as CombinedStreamMessage;
        if (message.data.e !== "aggTrade") {
          return;
        }

        const streamSymbol = message.stream.split("@")[0]?.toUpperCase();
        if (!streamSymbol || !SYMBOLS.includes(streamSymbol as WhaleSymbol)) {
          return;
        }

        const symbol = streamSymbol as WhaleSymbol;
        const trade: RawWhaleTrade = {
          ...message.data,
          symbol
        };
        const now = Date.now();

        tradesBySymbolRef.current[symbol] = pruneTrades(
          [trade, ...(tradesBySymbolRef.current[symbol] ?? [])],
          now
        );

        refreshState({
          connectionState: "live",
          statusNote: "Binance aggTrade Live online, Order book and Derivatives context Keep fix a time Refresh. ",
          lastUpdatedAt: trade.T || now
        });
      };

      socket.onerror = () => {
        if (ignore) {
          return;
        }

        refreshState({
          connectionState: "fallback",
          statusNote: "Binance aggTrade Connecting Error, keep Recent Real Snapshot and Waiting Auto reconnect. "
        });
      };

      socket.onclose = () => {
        if (ignore) {
          return;
        }

        refreshState({
          connectionState: "fallback",
          statusNote: "Binance aggTrade already Disconnected, 3 second after Auto reconnect; Current Continue keep Recent Real Depth and background Snapshot. "
        });
        reconnectTimer = window.setTimeout(connectTrades, RECONNECT_DELAY_MS);
      };
    };

    setState({
      trades: [],
      orderBooks: [],
      contexts: [],
      connectionState: "connecting",
      statusNote: "In progress Load Binance Trade stream, Depth Snapshot and Futures background...",
      lastUpdatedAt: null
    });

    Promise.allSettled([hydrateTrades(), hydrateDepth(), hydrateContexts()])
      .then(() => {
        if (ignore) {
          return;
        }

        refreshState({
          connectionState: "connecting",
          statusNote: "Binance initial Snapshot already Load, In progress Waiting aggTrade Live flow..."
        });
        connectTrades();
      })
      .catch(() => {
        if (ignore) {
          return;
        }

        refreshState({
          connectionState: "fallback",
          statusNote: "Binance public API initialize Failed, Current No Available of Real whale Snapshot. "
        });
      });

    depthTimer = window.setInterval(() => {
      void hydrateDepth().then(() => {
        refreshState();
      });
    }, DEPTH_POLL_MS);

    contextTimer = window.setInterval(() => {
      void hydrateContexts().then(() => {
        refreshState();
      });
    }, CONTEXT_POLL_MS);

    heartbeatTimer = window.setInterval(() => {
      refreshState();
    }, 15_000);

    return () => {
      ignore = true;
      controller.abort();
      window.clearTimeout(reconnectTimer);
      window.clearInterval(depthTimer);
      window.clearInterval(contextTimer);
      window.clearInterval(heartbeatTimer);
      socket?.close();
    };
  }, []);

  return state;
}
