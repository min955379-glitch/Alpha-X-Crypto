import {
  baselineDimensionTemplates,
  marketSymbolConfigs,
  type MarketDimension,
  type MarketOverview,
  type OrderBookDepth,
  type RealtimeCanvasData,
  type RealtimeCanvasInterval,
  type RealtimeCanvasSnapshot
} from "../data/marketOverviewData";

export type BinanceKline = [
  number,
  string,
  string,
  string,
  string,
  string,
  number,
  string,
  number,
  string,
  string,
  string
];

export type SpotTicker24h = {
  lastPrice: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  priceChangePercent: string;
  volume: string;
  quoteVolume: string;
};

export type PremiumIndexResponse = {
  lastFundingRate: string;
};

export type OpenInterestResponse = {
  openInterest: string;
};

export type OpenInterestHistItem = {
  sumOpenInterest: string;
  timestamp: number;
};

export function summarizeOpenInterestHistory(items: readonly OpenInterestHistItem[] | null | undefined) {
  const byTime = new Map<number, number>();
  for (const item of items ?? []) {
    const value = Number(item.sumOpenInterest);
    if (Number.isFinite(item.timestamp) && typeof item.sumOpenInterest === "string" && item.sumOpenInterest.trim() !== "" && Number.isFinite(value) && value >= 0) {
      byTime.set(item.timestamp, value);
    }
  }
  const values = [...byTime.entries()].sort((a, b) => a[0] - b[0]);
  const current = values[values.length - 1]?.[1] ?? null;
  const previous = values[values.length - 2]?.[1] ?? null;
  return { current, changePercent: current !== null && previous !== null && previous > 0 ? ((current - previous) / previous) * 100 : null };
}

export type LongShortRatioItem = {
  longShortRatio: string;
};

export type AggregateTrade = {
  p: string;
  q: string;
  m: boolean;
  T: number;
};

export type DepthSnapshot = {
  bids: Array<[string, string]>;
  asks: Array<[string, string]>;
};

export type MiniTickerEvent = {
  e: "24hrMiniTicker";
  c: string;
  o: string;
};

export type DepthEvent = {
  e: "depthUpdate";
  b: Array<[string, string]>;
  a: Array<[string, string]>;
};

export type PartialDepthEvent = DepthSnapshot & {
  lastUpdateId: number;
  e?: never;
};

export type AggTradeEvent = {
  e: "aggTrade";
  p: string;
  q: string;
  m: boolean;
  T: number;
};

export type CombinedStreamMessage = {
  stream: string;
  data: MiniTickerEvent | DepthEvent | PartialDepthEvent | AggTradeEvent;
};

export type RawMarketSnapshot = {
  symbol: string;
  ticker: SpotTicker24h;
  klines5m: BinanceKline[];
  klines15m: BinanceKline[];
  klines1h: BinanceKline[];
  klines4h: BinanceKline[];
  aggTrades: AggregateTrade[];
  depth: DepthSnapshot | null;
  fundingRate: number;
  longShortRatio: number | null;
  openInterestChange: number | null;
  openInterestValue: number | null;
};

export type TradeFlowMetrics = {
  buySellRatio: number;
  takerBuyVolume: number;
  takerSellVolume: number;
  rollingBaseDelta: number;
  rollingNotionalDelta: number;
  cumulativeBaseDelta: number;
  cumulativeNotionalDelta: number;
  largeBuyCount: number;
  largeSellCount: number;
  largeBuyNotional: number;
  largeSellNotional: number;
  totalTrades: number;
};

export type TradeFlowRuntime = {
  symbol: string;
  recentTrades: AggregateTrade[];
  cumulativeBaseDelta: number;
  cumulativeNotionalDelta: number;
};

export type CompositeSignalSummary = {
  label: string;
  tone: "bullish" | "bearish" | "neutral";
  confidence: number;
  position: string;
  stopLoss: string;
  compositeBias: number;
};

export type ManualContextMetrics = {
  exchangeReserveChange: number | null;
  longTermHolderChange: number | null;
  activeAddressChange: number | null;
  dxyChange: number | null;
  equityFuturesChange: number | null;
  fearGreedIndex: number | null;
};

function getMarketSymbolConfig(symbol: string) {
  return marketSymbolConfigs[symbol as keyof typeof marketSymbolConfigs] ?? marketSymbolConfigs.BTCUSDT;
}

export function cloneOverview(symbol: string): MarketOverview {
  return JSON.parse(JSON.stringify(createBaselineOverview(symbol))) as MarketOverview;
}

export function createBaselineOverview(symbol: string): MarketOverview {
  const config = getMarketSymbolConfig(symbol);

  return {
    symbol,
    displayName: config.displayName,
    price: 0,
    change24h: 0,
    fundingRate: "--",
    longShortRatio: "--",
    openInterest: "Waiting Binance give rise to article Data",
    validity: "Waiting for live market data recovery",
    riskNote:
      "Current not yet get Binance public Market, Page only keep Neutral baseline and Local Manual context, not generate Price direction Conclusion. ",
    support: "Waiting Buyer Depth Restore",
    resistance: "Waiting Seller Depth Restore",
    defaultAlertPrice: 0,
    sparkline: Array.from({ length: 12 }, () => 0),
    realtimeCanvas: null,
    orderBookDepth: null,
    reportHighlights: [
      "Current not yet get Binance public Market, thus no more revert to Local borrow Price. ",
      "REST or WebSocket Restore after, Trend, Momentum, Volume energy and Order book dimension will Auto Recalculate. ",
      "On-chain / Macro Dimension still passable over Manual fill up make assist revise. "
    ],
    dimensions: baselineDimensionTemplates.map((dimension) => ({
      ...dimension,
      details: dimension.details.map((detail) => ({ ...detail }))
    })),
    history: []
  };
}

export function toNumber(value: string | number | undefined | null): number {
  if (typeof value === "number") {
    return value;
  }

  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatSignedPercent(value: number, digits = 2): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export function formatFundingRate(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(3)}%`;
}

const wholeDollarFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});
const fractionalDollarFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const compactFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2
});

export function formatCurrency(value: number): string {
  const formatter = value >= 10000 ? wholeDollarFormatter : fractionalDollarFormatter;
  return formatter.format(value);
}

export function formatCompact(value: number): string {
  return compactFormatter.format(value);
}

function hasManualMetric(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatOptionalSignedPercent(value: number | null, digits = 1): string {
  return hasManualMetric(value) ? formatSignedPercent(value, digits) : "Not filled";
}

function formatOptionalIndex(value: number | null): string {
  return hasManualMetric(value) ? `${Math.round(value)}` : "Not filled";
}

function hasOnChainManualMetrics(metrics: ManualContextMetrics): boolean {
  return (
    hasManualMetric(metrics.exchangeReserveChange) ||
    hasManualMetric(metrics.longTermHolderChange) ||
    hasManualMetric(metrics.activeAddressChange)
  );
}

function hasMacroManualMetrics(metrics: ManualContextMetrics): boolean {
  return (
    hasManualMetric(metrics.dxyChange) ||
    hasManualMetric(metrics.equityFuturesChange) ||
    hasManualMetric(metrics.fearGreedIndex)
  );
}

function scoreOnChainMetrics(metrics: ManualContextMetrics): number {
  let score = 0;

  if (hasManualMetric(metrics.exchangeReserveChange)) {
    if (metrics.exchangeReserveChange <= -1.5) {
      score += 3;
    } else if (metrics.exchangeReserveChange <= -0.5) {
      score += 1;
    } else if (metrics.exchangeReserveChange >= 1.5) {
      score -= 3;
    } else if (metrics.exchangeReserveChange >= 0.5) {
      score -= 1;
    }
  }

  if (hasManualMetric(metrics.longTermHolderChange)) {
    if (metrics.longTermHolderChange >= 1) {
      score += 2;
    } else if (metrics.longTermHolderChange <= -1) {
      score -= 2;
    }
  }

  if (hasManualMetric(metrics.activeAddressChange)) {
    if (metrics.activeAddressChange >= 4) {
      score += 2;
    } else if (metrics.activeAddressChange >= 1) {
      score += 1;
    } else if (metrics.activeAddressChange <= -4) {
      score -= 2;
    } else if (metrics.activeAddressChange <= -1) {
      score -= 1;
    }
  }

  return clamp(score, -6, 6);
}

function scoreMacroMetrics(metrics: ManualContextMetrics): number {
  let score = 0;

  if (hasManualMetric(metrics.dxyChange)) {
    if (metrics.dxyChange <= -0.3) {
      score += 2;
    } else if (metrics.dxyChange >= 0.3) {
      score -= 2;
    }
  }

  if (hasManualMetric(metrics.equityFuturesChange)) {
    if (metrics.equityFuturesChange >= 0.3) {
      score += 2;
    } else if (metrics.equityFuturesChange <= -0.3) {
      score -= 2;
    }
  }

  if (hasManualMetric(metrics.fearGreedIndex)) {
    if (metrics.fearGreedIndex <= 20) {
      score += 2;
    } else if (metrics.fearGreedIndex <= 40) {
      score += 1;
    } else if (metrics.fearGreedIndex >= 80) {
      score -= 2;
    } else if (metrics.fearGreedIndex >= 70) {
      score -= 1;
    }
  }

  return clamp(score, -4, 4);
}

function buildOnChainManualHighlight(metrics: ManualContextMetrics): string {
  return [
    `On-chain Manual fill up: Exchange reserves ${formatOptionalSignedPercent(metrics.exchangeReserveChange)}`,
    `Long-term holders ${formatOptionalSignedPercent(metrics.longTermHolderChange)}`,
    `Active addresses ${formatOptionalSignedPercent(metrics.activeAddressChange)}`
  ].join(", ");
}

function buildMacroManualHighlight(metrics: ManualContextMetrics): string {
  return [
    `Macro Manual fill up: DXY ${formatOptionalSignedPercent(metrics.dxyChange)}`,
    `Equity index futures ${formatOptionalSignedPercent(metrics.equityFuturesChange)}`,
    `Fear and Greed ${formatOptionalIndex(metrics.fearGreedIndex)}`
  ].join(", ");
}

export function applyManualContextOverlay(
  overview: MarketOverview,
  metrics: ManualContextMetrics
): MarketOverview {
  const hasOnChain = hasOnChainManualMetrics(metrics);
  const hasMacro = hasMacroManualMetrics(metrics);

  if (!hasOnChain && !hasMacro) {
    return overview;
  }

  let nextOverview: MarketOverview = overview;
  const manualHighlights: string[] = [];

  if (hasOnChain) {
    const onChainScore = scoreOnChainMetrics(metrics);
    manualHighlights.push(buildOnChainManualHighlight(metrics));
    nextOverview = {
      ...nextOverview,
      dimensions: replaceDimension(nextOverview.dimensions, "on-chain", (dimension) => ({
        ...dimension,
        score: onChainScore,
        sentiment: sentimentFromScore(onChainScore),
        signal:
          onChainScore > 1
            ? "On-chain supply more locked"
            : onChainScore < -1
              ? "On-chain supply returning to exchanges"
              : "On-chain data mixed",
        summary:
          onChainScore > 1
            ? "user fill up of On-chain target show furnish more bias tighten up, bargaining chip stability promote. "
            : onChainScore < -1
              ? "user fill up of On-chain target show furnish again flow back exchange, sell used in | Risk lift ascend. "
              : "On-chain Data No form unilateral common understanding, more many offer assist Reference. ",
        note: "Current On-chain Dimension because of user Manual fill up of Data Live Recalculate, leave blank space in a document field still press Neutral handle. ",
        details: [
          {
            label: "Exchange reserves",
            value: formatOptionalSignedPercent(metrics.exchangeReserveChange),
            insight: hasManualMetric(metrics.exchangeReserveChange)
              ? metrics.exchangeReserveChange < 0
                ? "store up Decrease, partial towards sth carry coin lock barn"
                : "store up Rise, hidden sell used in | Increase"
              : "not Manual Fill, Keep Neutral"
          },
          {
            label: "Long-term holder change",
            value: formatOptionalSignedPercent(metrics.longTermHolderChange),
            insight: hasManualMetric(metrics.longTermHolderChange)
              ? metrics.longTermHolderChange >= 0
                ? "Long-term holders Increase, bargaining chip more Stable"
                : "Long-term holders Decrease, exist Distribution sign"
              : "not Manual Fill, Keep Neutral"
          },
          {
            label: "Active address change",
            value: formatOptionalSignedPercent(metrics.activeAddressChange),
            insight: hasManualMetric(metrics.activeAddressChange)
              ? metrics.activeAddressChange >= 0
                ? "On-chain activity recovering"
                : "On-chain activity weakening"
              : "not Manual Fill, Keep Neutral"
          }
        ]
      }))
    };
  }

  if (hasMacro) {
    const macroScore = scoreMacroMetrics(metrics);
    manualHighlights.push(buildMacroManualHighlight(metrics));
    nextOverview = {
      ...nextOverview,
      dimensions: replaceDimension(nextOverview.dimensions, "macro", (dimension) => ({
        ...dimension,
        score: macroScore,
        sentiment: sentimentFromScore(macroScore),
        signal:
          macroScore > 1
            ? "Macro risk appetite improving"
            : macroScore < -1
              ? "Macro environment tight"
              : "Macro variables neutral",
        summary:
          macroScore > 1
            ? "user fill up of Macro Data partial towards sth Risk property friendly, Suitable one's conduct lit. tail wind Reference. "
            : macroScore < -1
              ? "user fill up of Macro Data partial towards sth American dollar strengthen or Risk have a special liking Pullback, require reduce chase particle used between an adverb and a verb or adjective aspiration. "
              : "Macro Input No form clear unilateral common understanding, more Suitable assist Judgment. ",
        note: "Current Macro Dimension Uses Manual fill up outcome, not substitute for Live market Dimension, only make assist revise. ",
        details: [
          {
            label: "DXY change",
            value: formatOptionalSignedPercent(metrics.dxyChange),
            insight: hasManualMetric(metrics.dxyChange)
              ? metrics.dxyChange <= 0
                ? "American dollar walk weak, to Risk property more friendly"
                : "American dollar strengthen, to Risk property biasing manufacture"
              : "not Manual Fill, Keep Neutral"
          },
          {
            label: "Equity index futures",
            value: formatOptionalSignedPercent(metrics.equityFuturesChange),
            insight: hasManualMetric(metrics.equityFuturesChange)
              ? metrics.equityFuturesChange >= 0
                ? "surrounding Risk have a special liking warm up again"
                : "surrounding Risk have a special liking Pullback"
              : "not Manual Fill, Keep Neutral"
          },
          {
            label: "Fear and Greed",
            value: formatOptionalIndex(metrics.fearGreedIndex),
            insight: hasManualMetric(metrics.fearGreedIndex)
              ? metrics.fearGreedIndex <= 20
                ? "extremely panic, bias opposite direction see"
                : metrics.fearGreedIndex >= 80
                  ? "extremely avaricious, require protect Sentiment overdraw"
                  : "Sentiment in the middle range"
              : "not Manual Fill, Keep Neutral"
          }
        ]
      }))
    };
  }

  return {
    ...nextOverview,
    reportHighlights: [...manualHighlights, ...overview.reportHighlights]
  };
}

function emaSeries(values: number[], period: number): number[] {
  if (values.length === 0) {
    return [];
  }

  const multiplier = 2 / (period + 1);
  let previous = values[0];

  return values.map((value, index) => {
    if (index === 0) {
      return previous;
    }

    previous = value * multiplier + previous * (1 - multiplier);
    return previous;
  });
}

function getLast(values: number[]): number {
  return values[values.length - 1] ?? 0;
}

function calculateRsi(values: number[], period = 14): number {
  if (values.length <= period) {
    return 50;
  }

  let gains = 0;
  let losses = 0;

  for (let index = values.length - period; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    if (change >= 0) {
      gains += change;
    } else {
      losses += Math.abs(change);
    }
  }

  if (losses === 0) {
    return 100;
  }

  const averageGain = gains / period;
  const averageLoss = losses / period;
  const relativeStrength = averageGain / averageLoss;
  return 100 - 100 / (1 + relativeStrength);
}

function calculateMacd(values: number[]) {
  const ema12 = emaSeries(values, 12);
  const ema26 = emaSeries(values, 26);
  const macdLine = values.map((_, index) => (ema12[index] ?? 0) - (ema26[index] ?? 0));
  const signalLine = emaSeries(macdLine, 9);
  const histogram = getLast(macdLine) - getLast(signalLine);

  return {
    macd: getLast(macdLine),
    signal: getLast(signalLine),
    histogram
  };
}

type NormalizedRealtimeCandle = {
  openTime: number;
  closeTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

type BandPoint = {
  upper: number | null;
  middle: number | null;
  lower: number | null;
};

type MacdPoint = {
  macd: number;
  signal: number;
  histogram: number;
};

const REALTIME_CANVAS_VISIBLE_CANDLES = 30;

function calculateMacdSeries(values: number[]): MacdPoint[] {
  const ema12 = emaSeries(values, 12);
  const ema26 = emaSeries(values, 26);
  const macdLine = values.map((_, index) => (ema12[index] ?? 0) - (ema26[index] ?? 0));
  const signalLine = emaSeries(macdLine, 9);

  return values.map((_, index) => ({
    macd: macdLine[index] ?? 0,
    signal: signalLine[index] ?? 0,
    histogram: (macdLine[index] ?? 0) - (signalLine[index] ?? 0)
  }));
}

function calculateBollingerBands(values: number[], period = 20, deviationMultiplier = 2): BandPoint[] {
  return values.map((_, index) => {
    if (index < period - 1) {
      return {
        upper: null,
        middle: null,
        lower: null
      };
    }

    const window = values.slice(index - period + 1, index + 1);
    const middle = window.reduce((sum, value) => sum + value, 0) / period;
    const variance =
      window.reduce((sum, value) => sum + (value - middle) ** 2, 0) / period;
    const deviation = Math.sqrt(variance);

    return {
      upper: middle + deviation * deviationMultiplier,
      middle,
      lower: middle - deviation * deviationMultiplier
    };
  });
}

function normalizeRealtimeCandles(klines: BinanceKline[]): NormalizedRealtimeCandle[] {
  return klines
    .map((item) => ({
      openTime: item[0],
      closeTime: item[6],
      open: toNumber(item[1]),
      high: toNumber(item[2]),
      low: toNumber(item[3]),
      close: toNumber(item[4]),
      volume: toNumber(item[5])
    }))
    .filter(
      (item) =>
        item.openTime > 0 &&
        item.closeTime > 0 &&
        item.high > 0 &&
        item.low > 0 &&
        item.open > 0 &&
        item.close > 0
    )
    .sort((left, right) => left.openTime - right.openTime);
}

function aggregateRealtimeCandles(
  candles: NormalizedRealtimeCandle[],
  intervalMinutes: number
): NormalizedRealtimeCandle[] {
  if (candles.length === 0) {
    return [];
  }

  const intervalMs = intervalMinutes * 60_000;
  const aggregated = new Map<number, NormalizedRealtimeCandle>();

  candles.forEach((candle) => {
    const bucket = Math.floor(candle.openTime / intervalMs) * intervalMs;
    const existing = aggregated.get(bucket);

    if (!existing) {
      aggregated.set(bucket, {
        ...candle
      });
      return;
    }

    aggregated.set(bucket, {
      openTime: existing.openTime,
      closeTime: candle.closeTime,
      open: existing.open,
      high: Math.max(existing.high, candle.high),
      low: Math.min(existing.low, candle.low),
      close: candle.close,
      volume: existing.volume + candle.volume
    });
  });

  return Array.from(aggregated.values()).sort((left, right) => left.openTime - right.openTime);
}

function deriveRealtimeTrend(args: {
  candles: NormalizedRealtimeCandle[];
  macdSeries: MacdPoint[];
  bands: BandPoint[];
}): RealtimeCanvasSnapshot["trend"] {
  const lastCandle = args.candles[args.candles.length - 1];
  const previousCandle = args.candles[args.candles.length - 2] ?? lastCandle;
  const lastMacd = args.macdSeries[args.macdSeries.length - 1] ?? {
    macd: 0,
    signal: 0,
    histogram: 0
  };
  const lastBand = args.bands[args.bands.length - 1] ?? {
    upper: null,
    middle: null,
    lower: null
  };
  const priceDelta = lastCandle.close - previousCandle.close;
  const aboveMiddle = lastBand.middle != null && lastCandle.close >= lastBand.middle;
  const belowMiddle = lastBand.middle != null && lastCandle.close <= lastBand.middle;
  const isUpperBreakout = lastBand.upper != null && lastCandle.close >= lastBand.upper;
  const isLowerBreakdown = lastBand.lower != null && lastCandle.close <= lastBand.lower;

  if ((isUpperBreakout || aboveMiddle) && lastMacd.histogram >= 0 && priceDelta >= 0) {
    return {
      tone: "bullish",
      label: isUpperBreakout ? "Upper band breakout" : "Bullish continuation",
      detail:
        lastMacd.macd >= lastMacd.signal
          ? "plum in on rail Run, MACD fast lineKeep at slow online square. "
          : "Price still guard at Bollinger middle band place above, short term bias strong. "
    };
  }

  if ((isLowerBreakdown || belowMiddle) && lastMacd.histogram <= 0 && priceDelta <= 0) {
    return {
      tone: "bearish",
      label: isLowerBreakdown ? "Lower band breakdown" : "Bearish pressure",
      detail:
        lastMacd.macd <= lastMacd.signal
          ? "plum in under rail bias weak, MACD histogrambody Continue be located at zero Taiwan pr underneath. "
          : "Price Near lower Bollinger band, Rebound strength still insufficient. "
    };
  }

  return {
    tone: "neutral",
    label: "Range arrange",
    detail:
      lastBand.upper != null && lastBand.lower != null
        ? "Price revolve around Bollinger middle band repeatedly, MACD Waiting next put capacity Select direction. "
        : "Current still be in initial Watch stage, Waiting more many K thread confirm direction. "
  };
}

function buildRealtimeCanvasSnapshot(args: {
  interval: RealtimeCanvasInterval;
  candles: NormalizedRealtimeCandle[];
  supportPrice: number | null;
  resistancePrice: number | null;
}): RealtimeCanvasSnapshot {
  const closes = args.candles.map((item) => item.close);
  const bands = calculateBollingerBands(closes);
  const macdSeries = calculateMacdSeries(closes);
  const visibleStartIndex = Math.max(args.candles.length - REALTIME_CANVAS_VISIBLE_CANDLES, 0);
  const visibleCandles = args.candles.slice(visibleStartIndex).map((candle, index) => {
    const band = bands[visibleStartIndex + index] ?? {
      upper: null,
      middle: null,
      lower: null
    };

    return {
      ...candle,
      bollingerUpper: band.upper,
      bollingerMiddle: band.middle,
      bollingerLower: band.lower
    };
  });
  const visibleMacd = macdSeries.slice(visibleStartIndex).map((point, index) => ({
    openTime: visibleCandles[index]?.openTime ?? args.candles[visibleStartIndex + index]?.openTime ?? 0,
    macd: point.macd,
    signal: point.signal,
    histogram: point.histogram
  }));
  const visibleLow = Math.min(...visibleCandles.map((item) => item.low));
  const visibleHigh = Math.max(...visibleCandles.map((item) => item.high));
  const firstClose = visibleCandles[0]?.close ?? 0;
  const lastClose = visibleCandles[visibleCandles.length - 1]?.close ?? firstClose;
  const trend = deriveRealtimeTrend({
    candles: visibleCandles,
    macdSeries: visibleMacd,
    bands: visibleCandles.map((item) => ({
      upper: item.bollingerUpper,
      middle: item.bollingerMiddle,
      lower: item.bollingerLower
    }))
  });

  return {
    interval: args.interval,
    candles: visibleCandles,
    macd: visibleMacd,
    low: visibleLow,
    high: visibleHigh,
    changePercent: firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0,
    volatilityPercent: lastClose > 0 ? ((visibleHigh - visibleLow) / lastClose) * 100 : 0,
    supportPrice: args.supportPrice,
    resistancePrice: args.resistancePrice,
    trend
  };
}

function buildRealtimeCanvasData(args: {
  klines5m: BinanceKline[];
  klines15m: BinanceKline[];
  supportPrice: number | null;
  resistancePrice: number | null;
}): RealtimeCanvasData | null {
  const candles5m = normalizeRealtimeCandles(args.klines5m);
  const candles15m = normalizeRealtimeCandles(args.klines15m);
  const candles10m = aggregateRealtimeCandles(candles5m, 10);

  if (candles5m.length < 12 || candles10m.length < 12 || candles15m.length < 12) {
    return null;
  }

  return {
    defaultInterval: "5m",
    intervals: {
      "5m": buildRealtimeCanvasSnapshot({
        interval: "5m",
        candles: candles5m,
        supportPrice: args.supportPrice,
        resistancePrice: args.resistancePrice
      }),
      "10m": buildRealtimeCanvasSnapshot({
        interval: "10m",
        candles: candles10m,
        supportPrice: args.supportPrice,
        resistancePrice: args.resistancePrice
      }),
      "15m": buildRealtimeCanvasSnapshot({
        interval: "15m",
        candles: candles15m,
        supportPrice: args.supportPrice,
        resistancePrice: args.resistancePrice
      })
    }
  };
}

function calculateVolumeRatio(klines: BinanceKline[]): number {
  if (klines.length < 6) {
    return 1;
  }

  const volumes = klines.map((item) => toNumber(item[5]));
  const lastVolume = volumes[volumes.length - 1] ?? 0;
  const baseline = volumes.slice(Math.max(volumes.length - 21, 0), volumes.length - 1);
  const averageVolume = baseline.reduce((sum, value) => sum + value, 0) / Math.max(baseline.length, 1);

  if (averageVolume === 0) {
    return 1;
  }

  return lastVolume / averageVolume;
}

function calculateRangePercent(high: number, low: number, anchor: number): number {
  if (anchor <= 0) {
    return 0;
  }

  return ((high - low) / anchor) * 100;
}

export function calculateOrderImbalance(depth: DepthSnapshot | null): number {
  if (!depth) {
    return 0;
  }

  const bidQty = depth.bids.reduce((sum, [, quantity]) => sum + toNumber(quantity), 0);
  const askQty = depth.asks.reduce((sum, [, quantity]) => sum + toNumber(quantity), 0);
  const total = bidQty + askQty;

  if (total === 0) {
    return 0;
  }

  return (bidQty - askQty) / total;
}

function buildDepthSide(
  levels: Array<[string, string]>,
  direction: "bid" | "ask"
): OrderBookDepth["bids"] {
  const sorted = levels
    .map(([price, quantity]) => ({
      price: toNumber(price),
      quantity: toNumber(quantity)
    }))
    .filter((level) => level.price > 0 && level.quantity > 0)
    .sort((left, right) =>
      direction === "bid" ? right.price - left.price : left.price - right.price
    );

  let cumulative = 0;

  return sorted.map((level) => {
    cumulative += level.quantity;
    return {
      ...level,
      cumulative
    };
  });
}

export function buildOrderBookDepth(depth: DepthSnapshot | null): OrderBookDepth | null {
  if (!depth) {
    return null;
  }

  const bids = buildDepthSide(depth.bids, "bid");
  const asks = buildDepthSide(depth.asks, "ask");

  if (bids.length === 0 || asks.length === 0) {
    return null;
  }

  const bestBid = bids[0]?.price ?? 0;
  const bestAsk = asks[0]?.price ?? 0;
  const midpoint = (bestBid + bestAsk) / 2;
  const spreadPercent =
    midpoint > 0 ? ((bestAsk - bestBid) / midpoint) * 100 : 0;

  return {
    bids,
    asks,
    spreadPercent,
    imbalance: calculateOrderImbalance(depth)
  };
}

export function selectWall(levels: Array<[string, string]>, label: string): string {
  const wallPrice = selectWallPrice(levels);
  if (wallPrice === null) {
    return label;
  }

  return `${formatCurrency(wallPrice)} ${label}`;
}

function selectWallPrice(levels: Array<[string, string]>): number | null {
  if (levels.length === 0) {
    return null;
  }

  const wall = levels
    .map(([price, quantity]) => ({
      price: toNumber(price),
      quantity: toNumber(quantity)
    }))
    .sort((left, right) => right.quantity - left.quantity)[0];

  if (!wall) {
    return null;
  }

  return wall.price;
}

export function getLargeTradeThreshold(symbol: string): number {
  return symbol.startsWith("BTC") ? 400000 : 150000;
}

function getTradeDelta(trade: AggregateTrade) {
  const price = toNumber(trade.p);
  const quantity = toNumber(trade.q);
  const notional = price * quantity;
  const direction = trade.m ? -1 : 1;

  return {
    quantity,
    notional,
    baseDelta: quantity * direction,
    notionalDelta: notional * direction,
    isAggressiveSell: trade.m
  };
}

export function summarizeTradeFlow(trades: AggregateTrade[], symbol: string): TradeFlowMetrics {
  const threshold = getLargeTradeThreshold(symbol);

  const summary = trades.reduce<TradeFlowMetrics>(
    (accumulator, trade) => {
      const delta = getTradeDelta(trade);

      if (delta.isAggressiveSell) {
        accumulator.takerSellVolume += delta.quantity;

        if (delta.notional >= threshold) {
          accumulator.largeSellCount += 1;
          accumulator.largeSellNotional += delta.notional;
        }
      } else {
        accumulator.takerBuyVolume += delta.quantity;

        if (delta.notional >= threshold) {
          accumulator.largeBuyCount += 1;
          accumulator.largeBuyNotional += delta.notional;
        }
      }

      accumulator.rollingBaseDelta += delta.baseDelta;
      accumulator.rollingNotionalDelta += delta.notionalDelta;
      accumulator.totalTrades += 1;
      return accumulator;
    },
    {
      buySellRatio: 1,
      takerBuyVolume: 0,
      takerSellVolume: 0,
      rollingBaseDelta: 0,
      rollingNotionalDelta: 0,
      cumulativeBaseDelta: 0,
      cumulativeNotionalDelta: 0,
      largeBuyCount: 0,
      largeSellCount: 0,
      largeBuyNotional: 0,
      largeSellNotional: 0,
      totalTrades: 0
    }
  );

  return finalizeTradeFlowMetrics(
    summary,
    summary.rollingBaseDelta,
    summary.rollingNotionalDelta
  );
}

export function finalizeTradeFlowMetrics(
  summary: TradeFlowMetrics,
  cumulativeBaseDelta = summary.cumulativeBaseDelta,
  cumulativeNotionalDelta = summary.cumulativeNotionalDelta
): TradeFlowMetrics {
  return {
    ...summary,
    buySellRatio:
      summary.takerSellVolume > 0 ? summary.takerBuyVolume / summary.takerSellVolume : summary.takerBuyVolume > 0 ? 2 : 1,
    cumulativeBaseDelta,
    cumulativeNotionalDelta
  };
}

function scoreTradeFlow(summary: TradeFlowMetrics): number {
  if (summary.buySellRatio >= 1.15 && summary.rollingBaseDelta > 0 && summary.cumulativeBaseDelta > 0) {
    return 8;
  }

  if (summary.buySellRatio >= 1.03 && summary.rollingBaseDelta > 0) {
    return 4;
  }

  if (summary.buySellRatio <= 0.85 && summary.rollingBaseDelta < 0 && summary.cumulativeBaseDelta < 0) {
    return -8;
  }

  if (summary.buySellRatio <= 0.97 && summary.rollingBaseDelta < 0) {
    return -4;
  }

  return 1;
}

function describeLargeTradeBias(summary: TradeFlowMetrics): string {
  if (summary.largeBuyCount > summary.largeSellCount) {
    return `Large buy orders ${summary.largeBuyCount} trade, dominate in sell bill ${summary.largeSellCount} trade`;
  }

  if (summary.largeSellCount > summary.largeBuyCount) {
    return `Large sell orders ${summary.largeSellCount} trade, dominate in pay the restaurant bill ${summary.largeBuyCount} trade`;
  }

  return `Large trades purchase and sale approach balance(buy ${summary.largeBuyCount} / sell ${summary.largeSellCount})`;
}

function sentimentFromScore(score: number): MarketDimension["sentiment"] {
  if (score > 1) {
    return "bullish";
  }

  if (score < -1) {
    return "bearish";
  }

  return "neutral";
}

export function replaceDimension(
  dimensions: MarketDimension[],
  id: string,
  transform: (dimension: MarketDimension) => MarketDimension
): MarketDimension[] {
  return dimensions.map((dimension) => (dimension.id === id ? transform(dimension) : dimension));
}

export function buildMoneyFlowHighlight(summary: TradeFlowMetrics): string {
  if (summary.buySellRatio >= 1.1 && summary.cumulativeBaseDelta > 0) {
    return `Money flow dimension show taker purchase and sale compare ${summary.buySellRatio.toFixed(2)}, CVD accumulate still at lift ascend. `;
  }

  if (summary.buySellRatio <= 0.9 && summary.cumulativeBaseDelta < 0) {
    return `Money flow dimension show taker purchase and sale compare ${summary.buySellRatio.toFixed(2)}, CVD accumulate Continue walk weak. `;
  }

  return `Money flow dimension show taker purchase and sale compare ${summary.buySellRatio.toFixed(2)}, Taker nature and CVD be in two-man saw. `;
}

export function applyMoneyFlowDimension(
  dimensions: MarketDimension[],
  symbol: string,
  summary: TradeFlowMetrics
): MarketDimension[] {
  const moneyFlowScore = scoreTradeFlow(summary);

  return replaceDimension(dimensions, "money-flow", (dimension) => ({
    ...dimension,
    score: moneyFlowScore,
    sentiment: sentimentFromScore(moneyFlowScore),
    signal:
      moneyFlowScore > 1
        ? "Taker buys dominant + CVD rising"
        : moneyFlowScore < -1
          ? "Taker sells dominant + CVD weakening"
          : "Money flow balanced",
    summary:
      moneyFlowScore > 1
        ? "near in time Trade hit the target taker Buy more Taker, and CVD accumulate Keep upward. "
        : moneyFlowScore < -1
          ? "near in time Trade hit the target taker Sell more Taker, and CVD accumulate Continue walk weak. "
          : "Taker purchase and sale capacity difference limited, CVD also No form decisive Trend. ",
    note: `Taker buy/sell ratio ${summary.buySellRatio.toFixed(2)}, Rolling CVD ${summary.rollingBaseDelta.toFixed(4)}, Cumulative CVD ${summary.cumulativeBaseDelta.toFixed(4)}. `,
    details: [
      {
        label: "Taker buy/sell ratio",
        value: summary.buySellRatio.toFixed(2),
        insight: summary.buySellRatio >= 1 ? "Taker buys stronger" : "Taker sells stronger"
      },
      {
        label: "Rolling CVD",
        value: summary.rollingBaseDelta.toFixed(4),
        insight: "because of recent aggTrades of Base-asset volume used in |"
      },
      {
        label: "Cumulative CVD",
        value: summary.cumulativeBaseDelta.toFixed(4),
        insight: "conversation period of time within Taker purchase and sale capacity calculate the running total used in |"
      },
      {
        label: "Large trades",
        value: describeLargeTradeBias(summary),
        insight: `Threshold about ${formatCompact(getLargeTradeThreshold(symbol))} USDT`
      }
    ]
  }));
}

export function createTradeFlowRuntime(symbol: string, seedTrades: AggregateTrade[]): TradeFlowRuntime {
  const seedMetrics = summarizeTradeFlow(seedTrades, symbol);

  return {
    symbol,
    recentTrades: [...seedTrades],
    cumulativeBaseDelta: seedMetrics.cumulativeBaseDelta,
    cumulativeNotionalDelta: seedMetrics.cumulativeNotionalDelta
  };
}

export function appendTradeToRuntime(runtime: TradeFlowRuntime, trade: AggregateTrade, maxTrades: number) {
  runtime.recentTrades.push(trade);

  if (runtime.recentTrades.length > maxTrades) {
    runtime.recentTrades.splice(0, runtime.recentTrades.length - maxTrades);
  }

  const delta = getTradeDelta(trade);
  runtime.cumulativeBaseDelta += delta.baseDelta;
  runtime.cumulativeNotionalDelta += delta.notionalDelta;

  const rollingSummary = summarizeTradeFlow(runtime.recentTrades, runtime.symbol);

  return finalizeTradeFlowMetrics(
    rollingSummary,
    runtime.cumulativeBaseDelta,
    runtime.cumulativeNotionalDelta
  );
}

function buildRiskNote(args: {
  rsi: number;
  fundingRate: number;
  orderImbalance: number;
  rangePercent: number;
}): string {
  if (args.rsi > 70) {
    return "RSI already enter high position area, if capacity particle used between an adverb and a verb or adjective unable to Continue enlarge, short term require prevent powerful high Pullback. ";
  }

  if (args.fundingRate > 0.03) {
    return "Funding rate be on the high side, Bulls becoming crowded, Continue chase swell of cost-performance ratio Decrease. ";
  }

  if (args.orderImbalance < -0.18) {
    return "Order book sell used in | stress in a prejudiced way, if Buyer unable to fast curve repair, easy beforehand walk vibrate curve remove. ";
  }

  if (args.rangePercent > 6) {
    return "24H Volatility lead already clear Expansion, short term more Suitable wait for Pullback confirm and fault emotional chase bill. ";
  }

  return "Current Volatility still can control, but Need Continue Watch Volume and Order book whether synchronous confirm Trend. ";
}

function buildHighlights(args: {
  trendMessage: string;
  volumeRatio: number;
  orderImbalance: number;
  fundingRate: number;
  support: string;
  tradeFlow: TradeFlowMetrics;
}): string[] {
  const volumeLine =
    args.volumeRatio >= 1.2
      ? `Recent one bar 15m K thread Volume ratio about ${args.volumeRatio.toFixed(2)}x, Price-volume confluence more have persuasiveness. `
      : `Recent one bar 15m K thread Volume ratio about ${args.volumeRatio.toFixed(2)}x, Volume energy not yet enter break out paragraph. `;

  const orderBookLine =
    args.orderImbalance >= 0.18
      ? `Order book Imbalance ${args.orderImbalance.toFixed(2)}, Bid wall more strong, proximal Support at ${args.support}. `
      : args.orderImbalance <= -0.18
        ? `Order book Imbalance ${args.orderImbalance.toFixed(2)}, Seller Resistance more heavy, require wait for Order book again balance. `
        : `Order book Imbalance ${args.orderImbalance.toFixed(2)}, short term Depth scatter bias Balanced. `;

  const sentimentLine =
    args.fundingRate < 0
      ? `Funding rate ${formatFundingRate(args.fundingRate)}, Bears crowded, exist force empty flexibility. `
      : `Funding rate ${formatFundingRate(args.fundingRate)}, marketplace bias many but Crowded degree also at Rise. `;

  return [
    args.trendMessage,
    volumeLine,
    buildMoneyFlowHighlight(args.tradeFlow),
    orderBookLine,
    sentimentLine
  ];
}

function buildSignalValidity(args: {
  rangePercent: number;
  volumeRatio: number;
  orderImbalance: number;
}): string {
  if (args.rangePercent >= 6 || Math.abs(args.orderImbalance) >= 0.22) {
    return "about 15-20 minutes, Suggest fast reconsider";
  }

  if (args.volumeRatio >= 1.2) {
    return "About 20-30 minutes";
  }

  return "About 30-60 minutes";
}

export function applyOrderBookDimension(
  dimensions: MarketDimension[],
  orderImbalance: number,
  support: string,
  resistance: string,
  spreadPercent?: number
): MarketDimension[] {
  return replaceDimension(dimensions, "order-book", (dimension) => ({
    ...dimension,
    score: orderImbalance >= 0.18 ? 6 : orderImbalance <= -0.18 ? -6 : 0,
    sentiment: sentimentFromScore(orderImbalance >= 0.18 ? 6 : orderImbalance <= -0.18 ? -6 : 0),
    signal:
      orderImbalance >= 0.18
        ? "Bid imbalance"
        : orderImbalance <= -0.18
          ? "Ask imbalance"
          : "Depth balanced",
    summary:
      orderImbalance >= 0.18
        ? "Order book Bid wall more clear, Pullback more easy get Absorption. "
        : orderImbalance <= -0.18
          ? "Order book sell used in | more strong, place above Resistance short term more clear. "
          : "Order book depth scatter approach balance, short term direction still require more many confirm. ",
    note: `Imbalance ${(orderImbalance * 100).toFixed(1)}%, Support ${support}, Resistance ${resistance}. `,
    details: [
      { label: "Imbalance", value: orderImbalance.toFixed(2), insight: "(pay the restaurant bill capacity - sell bill capacity) / total Order capacity" },
      { label: "Support wall", value: support, insight: "Current Order book in most strong Buyer Order" },
      { label: "Resistance wall", value: resistance, insight: "Current Order book in most strong Seller Order" },
      {
        label: "Spread",
        value: `${spreadPercent?.toFixed(3) ?? "0.000"}%`,
        insight: "Best bid Best ask Spread, exceed small regular representative flowing exceed be fond of"
      }
    ]
  }));
}

export function buildLiveOverview(args: RawMarketSnapshot): MarketOverview {
  const overview = createBaselineOverview(args.symbol);
  const candles5m = normalizeRealtimeCandles(args.klines5m);
  const closes15m = args.klines15m.map((item) => toNumber(item[4]));
  const closes1h = args.klines1h.map((item) => toNumber(item[4]));
  const closes4h = args.klines4h.map((item) => toNumber(item[4]));
  const closePrice = toNumber(args.ticker.lastPrice);
  const highPrice = toNumber(args.ticker.highPrice);
  const lowPrice = toNumber(args.ticker.lowPrice);
  const change24h = toNumber(args.ticker.priceChangePercent);
  const volumeRatio = calculateVolumeRatio(args.klines15m);
  const orderImbalance = calculateOrderImbalance(args.depth);
  const orderBookDepth = buildOrderBookDepth(args.depth);
  const tradeFlow = summarizeTradeFlow(args.aggTrades, args.symbol);
  const ema9 = getLast(emaSeries(closes15m, 9));
  const ema21 = getLast(emaSeries(closes15m, 21));
  const ema50 = getLast(emaSeries(closes15m, 50));
  const rsi = calculateRsi(closes15m, 14);
  const macd = calculateMacd(closes15m);
  const shortTrend = closePrice > getLast(emaSeries(closes15m, 9)) ? 1 : -1;
  const midTrend = getLast(emaSeries(closes1h, 12)) > getLast(emaSeries(closes1h, 26)) ? 2 : -2;
  const longTrend = closePrice > getLast(emaSeries(closes4h, 21)) ? 3 : -3;
  const multiTimeframeScore = shortTrend + midTrend + longTrend;
  const supportPrice = args.depth ? selectWallPrice(args.depth.bids) : candles5m[candles5m.length - 1]?.low ?? lowPrice;
  const resistancePrice = args.depth
    ? selectWallPrice(args.depth.asks)
    : candles5m[candles5m.length - 1]?.high ?? highPrice;
  const support = args.depth ? selectWall(args.depth.bids, "Bid wall") : `${formatCurrency(lowPrice)} Intraday low`;
  const resistance = args.depth ? selectWall(args.depth.asks, "Ask wall") : `${formatCurrency(highPrice)} Intraday high`;
  const rangePercent = calculateRangePercent(highPrice, lowPrice, closePrice);
  const realtimeCanvas = buildRealtimeCanvasData({
    klines5m: args.klines5m,
    klines15m: args.klines15m,
    supportPrice,
    resistancePrice
  });
  const openInterestText =
    args.openInterestChange === null
      ? overview.openInterest
      : `${formatSignedPercent(args.openInterestChange)}${
          args.openInterestValue ? `  |  ${formatCompact(args.openInterestValue)} ${args.symbol.replace("USDT", "")}` : ""
        }`;

  overview.price = closePrice;
  overview.change24h = change24h;
  overview.fundingRate = formatFundingRate(args.fundingRate);
  overview.longShortRatio = args.longShortRatio === null ? overview.longShortRatio : args.longShortRatio.toFixed(2);
  overview.openInterest = openInterestText;
  overview.support = support;
  overview.resistance = resistance;
  overview.validity = buildSignalValidity({
    rangePercent,
    volumeRatio,
    orderImbalance
  });
  overview.sparkline = closes15m.slice(-12);
  overview.realtimeCanvas = realtimeCanvas;
  overview.orderBookDepth = orderBookDepth ?? overview.orderBookDepth ?? null;
  overview.defaultAlertPrice = Math.round(closePrice);

  const trendScore =
    closePrice > ema9 && ema9 > ema21 && ema21 > ema50
      ? 8
      : closePrice < ema9 && ema9 < ema21 && ema21 < ema50
        ? -8
        : 1;
  const momentumScore = rsi > 68 ? -2 : macd.histogram > 0 && rsi > 52 ? 5 : rsi < 35 ? 4 : 0;
  const volumeScore = volumeRatio >= 1.2 ? (change24h >= 0 ? 6 : -5) : 1;
  const volatilityScore = rangePercent > 6 ? -3 : rangePercent < 3 ? 2 : 0;
  const sentimentScore =
    args.fundingRate < -0.01 && (args.longShortRatio ?? 1) < 0.9
      ? 6
      : args.fundingRate > 0.03 && (args.longShortRatio ?? 1) > 1.3
        ? -4
        : 1;

  overview.riskNote = buildRiskNote({
    rsi,
    fundingRate: args.fundingRate,
    orderImbalance,
    rangePercent
  });
  overview.reportHighlights = buildHighlights({
    trendMessage:
      trendScore > 1
        ? `15m Trend dimension keep Bulls arrange in order, EMA9 ${formatCurrency(ema9)} / EMA21 ${formatCurrency(ema21)} / EMA50 ${formatCurrency(ema50)}. `
        : trendScore < -1
          ? `15m Trend dimension revolve weak, Price already fall curve EMA form underneath, require reduce chase many expect. `
          : `15m Trend still at arrange area, Price revolve around EMA9 and EMA21 repeatedly drag. `,
    volumeRatio,
    orderImbalance,
    fundingRate: args.fundingRate,
    support,
    tradeFlow
  });

  overview.dimensions = replaceDimension(overview.dimensions, "trend", (dimension) => ({
    ...dimension,
    score: trendScore,
    sentiment: sentimentFromScore(trendScore),
    signal:
      trendScore > 1 ? "Live EMA bullish alignment" : trendScore < -1 ? "Live EMA bearish alignment" : "Live EMA in a tug-of-war",
    summary:
      trendScore > 1
        ? "Price station at 15m EMA9 / EMA21 / EMA50 place above, short term Trend still bias many. "
        : trendScore < -1
          ? "Price slip and fall to 15m EMA form underneath, short term structure revolve weak. "
          : "EMA form In progress Convergence, Current more resemble arrange and fault unilateral. ",
    note: `Live closing price ${formatCurrency(closePrice)}, EMA9 ${formatCurrency(ema9)}, EMA21 ${formatCurrency(ema21)}, EMA50 ${formatCurrency(ema50)}. `,
    details: [
      { label: "EMA9", value: formatCurrency(ema9), insight: "use in Watch most short term of rhythm change" },
      { label: "EMA21", value: formatCurrency(ema21), insight: "representative wave band participant of in short term Cost" },
      { label: "EMA50", value: formatCurrency(ema50), insight: "weigh more Stable of Trend Boundary" }
    ]
  }));

  overview.dimensions = replaceDimension(overview.dimensions, "momentum", (dimension) => ({
    ...dimension,
    score: momentumScore,
    sentiment: sentimentFromScore(momentumScore),
    signal:
      momentumScore > 1 ? "MACD momentum continuation" : momentumScore < -1 ? "high position Momentum blunt make into" : "Momentum neutral",
    summary:
      momentumScore > 1
        ? "MACD keep straight pillar, RSI fall or drop at strong area, Momentum not bad. "
        : momentumScore < -1
          ? "RSI approach or enter high position area, short term Momentum begin overdraw. "
          : "MACD and RSI still No give go out clear-cut unilateral direction. ",
    note: `RSI ${rsi.toFixed(1)}, MACD ${macd.macd.toFixed(2)}, Signal ${macd.signal.toFixed(2)}. `,
    details: [
      { label: "RSI(14)", value: rsi.toFixed(1), insight: rsi > 70 ? "approach exceed buy area" : rsi < 30 ? "approach overbook area" : "Still within tradable range" },
      { label: "MACD", value: macd.macd.toFixed(2), insight: macd.macd >= macd.signal ? "Fast line above slow line" : "Fast line below slow line" },
      { label: "Histogram", value: macd.histogram.toFixed(2), insight: macd.histogram >= 0 ? "Momentum histogram positive" : "Momentum histogram negative" }
    ]
  }));

  overview.dimensions = replaceDimension(overview.dimensions, "volume", (dimension) => ({
    ...dimension,
    score: volumeScore,
    sentiment: sentimentFromScore(volumeScore),
    signal: volumeScore > 1 ? "Price-volume confluence" : volumeScore < -1 ? "High-volume sell pressure" : "Volume energy average",
    summary:
      volumeScore > 1
        ? "Latest 15m K thread at put capacity base on Continue push high price level. "
        : volumeScore < -1
          ? "Latest 15m K thread put capacity but Price walk weak, sell used in | more Taker. "
          : "Volume energy Temporarily No let off decisive difference. ",
    note: `Volume ratio about ${volumeRatio.toFixed(2)}x, 24h change ${formatSignedPercent(change24h)}. `,
    details: [
      { label: "Volume ratio", value: `${volumeRatio.toFixed(2)}x`, insight: "contrast Recent 20 bar 15m K thread equal capacity" },
      { label: "24h volume", value: formatCompact(toNumber(args.ticker.volume)), insight: "Base-asset volume" },
      { label: "24h turnover", value: formatCompact(toNumber(args.ticker.quoteVolume)), insight: "USDT-quoted turnover" }
    ]
  }));

  overview.dimensions = applyMoneyFlowDimension(overview.dimensions, args.symbol, tradeFlow);

  overview.dimensions = replaceDimension(overview.dimensions, "volatility", (dimension) => ({
    ...dimension,
    score: volatilityScore,
    sentiment: sentimentFromScore(volatilityScore),
    signal: volatilityScore < -1 ? "High volatility risk rising" : "Volatility still contained",
    summary:
      volatilityScore < -1
        ? "24H Range be situated at be on the high side area, chase particle used between an adverb and a verb or adjective Need more strict of risk control. "
        : "24H Range not yet enter extreme area, Volatility Risk relatively can control. ",
    note: `24h high ${formatCurrency(highPrice)} / low touch briefly ${formatCurrency(lowPrice)} / Range ${rangePercent.toFixed(2)}%. `,
    details: [
      { label: "24h high", value: formatCurrency(highPrice), insight: "Intraday upper resistance reference" },
      { label: "24h low", value: formatCurrency(lowPrice), insight: "Intraday lower support reference" },
      { label: "Range", value: `${rangePercent.toFixed(2)}%`, insight: "exceed see Description Volatility Shaoxing opera ardent" }
    ]
  }));

  overview.dimensions = replaceDimension(overview.dimensions, "sentiment", (dimension) => ({
    ...dimension,
    score: sentimentScore,
    sentiment: sentimentFromScore(sentimentScore),
    signal: sentimentScore > 1 ? "Contrarian bullish sentiment" : sentimentScore < -1 ? "Bulls becoming crowded" : "Sentiment neutral",
    summary:
      sentimentScore > 1
        ? "Funding rate and Long/short ratio assemble show marketplace bias empty, on the contrary be advantageous to turn around nature on powerful. "
        : sentimentScore < -1
          ? "Funding rate revolve high and Long/short ratio bias many, chase swell Need more Caution. "
          : "Current Sentiment consideration level of limit influence limited. ",
    note: `Funding rate ${formatFundingRate(args.fundingRate)}, Long/short ratio ${overview.longShortRatio}. `,
    details: [
      { label: "Funding rate", value: formatFundingRate(args.fundingRate), insight: args.fundingRate < 0 ? "Bears crowded" : "Bulls more active" },
      { label: "Long/short ratio", value: overview.longShortRatio, insight: (args.longShortRatio ?? 1) < 1 ? "Bearish structure" : "Bullish structure" },
      { label: "Open interest change", value: openInterestText, insight: "use in Judgment Leverage Capital whether Continue enter the venue for a meeting" }
    ]
  }));

  overview.dimensions = replaceDimension(overview.dimensions, "multi-timeframe", (dimension) => ({
    ...dimension,
    score: multiTimeframeScore,
    sentiment: sentimentFromScore(multiTimeframeScore),
    signal:
      multiTimeframeScore >= 4
        ? "15m / 1H / 4H Confluence bias many"
        : multiTimeframeScore <= -4
          ? "15m / 1H / 4H Confluence bias empty"
          : "Multi-timeframe divergence",
    summary:
      multiTimeframeScore >= 4
        ? "short in chief Cyclicals at Current price configuration succeed consistent Bullish structure. "
        : multiTimeframeScore <= -4
          ? "short in chief Cyclicals synchronous revolve weak, go against the trend snap up undervalued stocks Risk compare high. "
          : "Current more resemble structure Divergence, Suitable Waiting more clear of Confluence. ",
    note: `short Cyclicals ${shortTrend > 0 ? "+1" : "-1"} / in Cyclicals ${midTrend > 0 ? "+2" : "-2"} / chief Cyclicals ${longTrend > 0 ? "+3" : "-3"}. `,
    details: [
      { label: "15m", value: shortTrend > 0 ? "+1" : "-1", insight: shortTrend > 0 ? "Price station at 15m EMA9 place above" : "Price fall curve 15m EMA9 underneath" },
      { label: "1H", value: midTrend > 0 ? "+2" : "-2", insight: midTrend > 0 ? "1H EMA12 > EMA26" : "1H EMA12 < EMA26" },
      { label: "4H", value: longTrend > 0 ? "+3" : "-3", insight: longTrend > 0 ? "Price station at 4H Trend graph of average values place above" : "Price fall curve 4H Trend graph of average values underneath" }
    ]
  }));

  overview.dimensions = applyOrderBookDimension(
    overview.dimensions,
    orderImbalance,
    support,
    resistance,
    orderBookDepth?.spreadPercent
  );

  return overview;
}

export function deriveCompositeSignal(dimensions: MarketDimension[]): CompositeSignalSummary {
  const bullishScore = dimensions.reduce(
    (sum, dimension) => sum + Math.max(dimension.score, 0) * dimension.weight,
    0
  );
  const bearishScore = dimensions.reduce(
    (sum, dimension) => sum + Math.max(-dimension.score, 0) * dimension.weight,
    0
  );
  const scaleBase = dimensions.reduce((sum, dimension) => sum + dimension.weight * 10, 0) || 1;
  const buyStrength = bullishScore / scaleBase;
  const sellStrength = bearishScore / scaleBase;
  const compositeBias = Math.round(((bullishScore - bearishScore) / scaleBase) * 100);
  const confidence = Math.round(Math.max(buyStrength, sellStrength) * 100);

  let label = "Neutral wait";
  let tone: CompositeSignalSummary["tone"] = "neutral";
  let position = "10% probe position";
  let stopLoss = "-1.8%";

  if (buyStrength >= 0.7) {
    label = "Strong buy";
    tone = "bullish";
    position = "40% position";
    stopLoss = "-3.0%";
  } else if (buyStrength >= 0.5) {
    label = "Cautious buy";
    tone = "bullish";
    position = "25% position";
    stopLoss = "-2.2%";
  } else if (sellStrength >= 0.7) {
    label = "Strong sell";
    tone = "bearish";
    position = "0% merchandise or commodities available immediately after sale, keep hedging";
    stopLoss = "+3.0%";
  } else if (sellStrength >= 0.5) {
    label = "Cautious sell";
    tone = "bearish";
    position = "Reduce to 15% watch position";
    stopLoss = "+2.2%";
  }

  return {
    label,
    tone,
    confidence,
    position,
    stopLoss,
    compositeBias
  };
}
