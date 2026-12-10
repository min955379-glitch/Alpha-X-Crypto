import {
  whaleSymbols,
  type WhaleConfidence,
  type WhaleOrderBookWatch,
  type WhaleSymbol,
  type WhaleTrade
} from "../../data/whaleTrackerData";
import type { WhaleMarketContext } from "../../hooks/useBinanceWhaleMarket";

export type SymbolFilter = "ALL" | WhaleSymbol;
export type WindowFilter = 3 | 10 | 30;
export type ConfidenceFilter = "All" | WhaleConfidence;
export type SignalTone = "bullish" | "bearish" | "neutral";
export type AlertSeverity = "high" | "medium" | "low";

export type WhaleAlert = {
  id: string;
  title: string;
  detail: string;
  severity: AlertSeverity;
};

export type WhaleDeskVerdict = {
  tone: SignalTone;
  label: string;
  confidence: number;
  thesis: string;
  action: string;
  stopLoss: string;
  validity: string;
};

export const windowOptions: Array<{ value: WindowFilter; label: string }> = [
  { value: 3, label: "Last 3 minutes" },
  { value: 10, label: "Last 10 minutes" },
  { value: 30, label: "Last 30 minutes" }
];

export const thresholdOptions = [
  { value: 100000, label: "$100K+" },
  { value: 500000, label: "$500K+" },
  { value: 1000000, label: "$1M+" }
];

export const confidenceOptions: ConfidenceFilter[] = ["All", "High", "Medium-high", "Medium"];

export const confidenceRank: Record<WhaleConfidence, number> = {
  High: 3,
  "Medium-high": 2,
  Medium: 1
};

const whaleSymbolSet = new Set<WhaleSymbol>(whaleSymbols.map((item) => item.symbol));

export const symbolNameMap = whaleSymbols.reduce<Record<WhaleSymbol, string>>((accumulator, item) => {
  accumulator[item.symbol] = item.name;
  return accumulator;
}, {} as Record<WhaleSymbol, string>);

function isWhaleSymbolFilter(value: string | null): value is WhaleSymbol {
  return value !== null && whaleSymbolSet.has(value as WhaleSymbol);
}

export function parseWhaleRouteSeed(search: string): {
  selectedSymbol: SymbolFilter;
  selectedWindow: WindowFilter;
  minTradeValue: number;
  confidenceFilter: ConfidenceFilter;
  aggressiveOnly: boolean;
  note: string | null;
} | null {
  const params = new URLSearchParams(search);
  if (params.get("source") !== "strategy-router") {
    return null;
  }

  const symbolParam = params.get("symbol");
  const windowParam = Number(params.get("window"));
  const minTradeValueParam = Number(params.get("minTradeValue"));
  const confidenceParam = params.get("confidence");

  return {
    selectedSymbol: isWhaleSymbolFilter(symbolParam) ? symbolParam : "ALL",
    selectedWindow:
      windowParam === 3 || windowParam === 10 || windowParam === 30 ? windowParam : 10,
    minTradeValue:
      Number.isFinite(minTradeValueParam) && minTradeValueParam > 0 ? minTradeValueParam : 500000,
    confidenceFilter:
      confidenceParam === "All" ||
      confidenceParam === "High" ||
      confidenceParam === "Medium-high" ||
      confidenceParam === "Medium"
        ? confidenceParam
        : "Medium-high",
    aggressiveOnly: params.get("aggressiveOnly") !== "0",
    note: params.get("note")
  };
}

export function formatCompactUsd(value: number): string {
  if (value >= 1000000000) {
    return `$${(value / 1000000000).toFixed(2)}B`;
  }

  if (value >= 1000000) {
    return `$${(value / 1000000).toFixed(2)}M`;
  }

  if (value >= 1000) {
    return `$${(value / 1000).toFixed(0)}K`;
  }

  return `$${value.toFixed(0)}`;
}

export function formatSignedUsd(value: number): string {
  return `${value >= 0 ? "+" : "-"}${formatCompactUsd(Math.abs(value))}`;
}

export function formatPrice(value: number): string {
  const digits = value >= 1000 ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

export function formatMinutesAgo(value: number): string {
  if (value <= 1) {
    return "Just now";
  }

  return `${value} minutes ago`;
}

export function formatObservationTime(value: number): string {
  return new Date(value).toLocaleString("en-US", {
    hour12: false,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatPercent(value: number): string {
  return `${(value * 100).toFixed(0)}%`;
}

export function formatOptionalSignedPercent(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return "--";
  }

  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export function sumValues(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function getTradeSideLabel(side: WhaleTrade["side"]): string {
  return side === "buy" ? "Taker buy" : "Taker sell";
}

export function getLiveStatusVariant(connectionState: "connecting" | "live" | "fallback"): string {
  if (connectionState === "live") {
    return "live-status-live";
  }

  if (connectionState === "fallback") {
    return "live-status-fallback";
  }

  return "live-status-connecting";
}

export function getLiveStatusLabel(connectionState: "connecting" | "live" | "fallback"): string {
  if (connectionState === "live") {
    return "Binance Live Data online";
  }

  if (connectionState === "fallback") {
    return "Live flow Disconnected, keep Recent Real Snapshot";
  }

  return "Connecting Binance public API";
}

export function buildDeskVerdict(
  trade: WhaleTrade | null,
  orderBook: WhaleOrderBookWatch | null,
  context: WhaleMarketContext | null,
  windowFilter: WindowFilter
): WhaleDeskVerdict {
  if (!trade) {
    return {
      tone: "neutral",
      label: "Waiting for signal",
      confidence: 32,
      thesis: "Current filter condition under No satisfy Threshold of Large trades, Suggest relax Time window or reduce sum of money Threshold. ",
      action: "beforehand Watch Order book whether again appear Taker trade",
      stopLoss: "None",
      validity: `Recent ${windowFilter} minutes Insufficient data`
    };
  }

  let bullScore = 0;
  let bearScore = 0;

  if (trade.side === "buy") {
    bullScore += 2;
    bullScore += trade.usdValue >= 1000000 ? 2 : 1;
  } else {
    bearScore += 2;
    bearScore += trade.usdValue >= 1000000 ? 2 : 1;
  }

  if (trade.chunks >= 3) {
    if (trade.side === "buy") {
      bullScore += 1;
    } else {
      bearScore += 1;
    }
  }

  if (orderBook) {
    if (orderBook.wallRatio >= 0.3) {
      bullScore += 1;
    }
    if (orderBook.takerBuyRatio >= 0.65) {
      bullScore += 1;
    }
    if (orderBook.cancelRisk >= 0.4) {
      bearScore += 2;
    }
  }

  if (context) {
    if (context.bias === "bullish") {
      bullScore += 1;
    } else if (context.bias === "bearish") {
      bearScore += 1;
    }
  }

  const confidence = Math.max(38, Math.min(91, 46 + bullScore * 8 - bearScore * 6));

  if (bearScore >= bullScore + 1) {
    return {
      tone: "bearish",
      label: trade.side === "sell" ? "Sell pressure increasing" : "guard against induce many",
      confidence,
      thesis: `${trade.symbol} Current although appear Large trades, but Buy wall retention Decrease or give rise to article structure bias Crowded, let signal more resemble short term test tray, and fault Stable Accumulation. `,
      action: orderBook ? `Waiting ${orderBook.confirmationZone} again stand firm again evaluate. ` : "Waiting under first round or stage Order book confirm. ",
      stopLoss: orderBook?.invalidationZone ?? "Watch the next trade cluster",
      validity: `Conclusion use Recent ${windowFilter} minutes of Trade and Depth serve as the norm`
    };
  }

  if (bullScore >= bearScore + 3) {
    return {
      tone: "bullish",
      label: trade.chunks >= 3 ? "Continuous accumulation" : "Breakout buy",
      confidence,
      thesis: `${trade.symbol} of Taker Bid, Buy wall Absorption and Derivatives context form bright used in | direction Confluence, more resemble can Track of attack nature Buy. `,
      action: orderBook ? `important point Watch ${orderBook.confirmationZone} place above whether Continue put capacity. ` : "keep former Judgment, Waiting once more put capacity confirm. ",
      stopLoss: orderBook?.invalidationZone ?? "Break below Recent Accumulation area when reduce weight",
      validity: `be applicable in accept ${windowFilter} minutes of short term Track`
    };
  }

  return {
    tone: "neutral",
    label: "Watch and wait",
    confidence,
    thesis: `${trade.symbol} have see forehead action, but Bid and Risk signal still at drag, Temporarily more Suitable make Watch and fault immediately follow. `,
    action: orderBook ? `Prefer Waiting ${orderBook.confirmationZone} or ${orderBook.absorptionZone} again make Judgment. ` : "Waiting new of Trade cluster break balance. ",
    stopLoss: orderBook?.invalidationZone ?? "None",
    validity: `Suggest press ${windowFilter} minutes roll Refresh Judgment`
  };
}
