export type Sentiment = "bullish" | "bearish" | "neutral";

export type DimensionMetric = {
  label: string;
  value: string;
  insight: string;
};

export type MarketDimension = {
  id: string;
  name: string;
  shortLabel: string;
  weight: number;
  enabled: boolean;
  score: number;
  sentiment: Sentiment;
  signal: string;
  summary: string;
  note: string;
  details: DimensionMetric[];
};

export type SignalHistoryItem = {
  id?: string;
  recordedAt?: number;
  confidence?: number | null;
  time: string;
  symbol: string;
  signal: string;
  triggerPrice: string;
  after1hPrice: string;
  marketPnl?: string;
  pnl: string;
  accuracy: string;
  signalTone?: Sentiment;
  resolved?: boolean;
  marketPnlValue?: number | null;
  pnlValue?: number | null;
  outcome?: "correct" | "incorrect" | "warning" | "pending";
};

export type OrderBookDepthLevel = {
  price: number;
  quantity: number;
  cumulative: number;
};

export type OrderBookDepth = {
  bids: OrderBookDepthLevel[];
  asks: OrderBookDepthLevel[];
  spreadPercent: number;
  imbalance: number;
};

export type RealtimeCanvasInterval = "5m" | "10m" | "15m";

export type RealtimeCanvasCandle = {
  openTime: number;
  closeTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  bollingerUpper: number | null;
  bollingerMiddle: number | null;
  bollingerLower: number | null;
};

export type RealtimeCanvasMacdPoint = {
  openTime: number;
  macd: number;
  signal: number;
  histogram: number;
};

export type RealtimeCanvasTrend = {
  tone: Sentiment;
  label: string;
  detail: string;
};

export type RealtimeCanvasSnapshot = {
  interval: RealtimeCanvasInterval;
  candles: RealtimeCanvasCandle[];
  macd: RealtimeCanvasMacdPoint[];
  low: number;
  high: number;
  changePercent: number;
  volatilityPercent: number;
  supportPrice: number | null;
  resistancePrice: number | null;
  trend: RealtimeCanvasTrend;
};

export type RealtimeCanvasData = {
  defaultInterval: RealtimeCanvasInterval;
  intervals: Record<RealtimeCanvasInterval, RealtimeCanvasSnapshot>;
};

export type MarketOverview = {
  symbol: string;
  displayName: string;
  price: number;
  change24h: number;
  fundingRate: string;
  longShortRatio: string;
  openInterest: string;
  validity: string;
  riskNote: string;
  support: string;
  resistance: string;
  defaultAlertPrice: number;
  sparkline: number[];
  realtimeCanvas?: RealtimeCanvasData | null;
  orderBookDepth?: OrderBookDepth | null;
  reportHighlights: string[];
  dimensions: MarketDimension[];
  history: SignalHistoryItem[];
};

export type MarketSymbolConfig = {
  symbol: string;
  displayName: string;
};

export const marketSymbolConfigs = {
  BTCUSDT: { symbol: "BTCUSDT", displayName: "Bitcoin" },
  ETHUSDT: { symbol: "ETHUSDT", displayName: "Ethereum" },
  BNBUSDT: { symbol: "BNBUSDT", displayName: "BNB" },
  SOLUSDT: { symbol: "SOLUSDT", displayName: "Solana" }
} as const satisfies Record<string, MarketSymbolConfig>;

export const marketSymbolKeys = Object.keys(marketSymbolConfigs) as Array<keyof typeof marketSymbolConfigs>;

export const baselineDimensionTemplates: MarketDimension[] = [
  {
    id: "trend",
    name: "Trend dimension",
    shortLabel: "Trend",
    weight: 8,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Binance Trend Data",
    summary: "Waiting Live K thread Return after Auto calculate EMA, ADX and many Cyclicals structure. ",
    note: "the Dimension only Uses Binance Live/history K thread, no more Uses Local borrow Market. ",
    details: [
      { label: "EMA alignment", value: "--", insight: "Waiting Binance K thread" },
      { label: "ADX / trend strength", value: "--", insight: "Waiting for live calculation" },
      { label: "Price / long term graph of average values", value: "--", insight: "Waiting for live calculation" }
    ]
  },
  {
    id: "momentum",
    name: "Momentum dimension",
    shortLabel: "Momentum",
    weight: 9,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Binance Momentum Data",
    summary: "Waiting RSI, MACD and short Cyclicals Momentum Complete Live calculate. ",
    note: "the Dimension by Real K thread produce, not reveal advance install Conclusion. ",
    details: [
      { label: "RSI(14)", value: "--", insight: "Waiting for live calculation" },
      { label: "MACD", value: "--", insight: "Waiting for live calculation" },
      { label: "Momentum change", value: "--", insight: "Waiting for live calculation" }
    ]
  },
  {
    id: "volume",
    name: "Volume Dimension",
    shortLabel: "Volume energy",
    weight: 7,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Binance Volume Data",
    summary: "Waiting Volume, Volume ratio and Taker trade flow Complete Live calculate. ",
    note: "the Dimension only at Real Volume Return young generation set prescription tropism Conclusion. ",
    details: [
      { label: "Volume ratio", value: "--", insight: "Waiting Binance K thread" },
      { label: "Turnover", value: "--", insight: "Waiting Binance ticker" },
      { label: "Taker trade", value: "--", insight: "Waiting aggTrade" }
    ]
  },
  {
    id: "volatility",
    name: "Volatility dimension",
    shortLabel: "Volatility",
    weight: 6,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Binance Volatility lead Data",
    summary: "Waiting plum band, ATR and Range Volatility Complete Live calculate. ",
    note: "Live market Restore before Keep Neutral. ",
    details: [
      { label: "Bollinger band width", value: "--", insight: "Waiting for live calculation" },
      { label: "ATR", value: "--", insight: "Waiting for live calculation" },
      { label: "Volatility part position", value: "--", insight: "Waiting for live calculation" }
    ]
  },
  {
    id: "money-flow",
    name: "Money flow dimension",
    shortLabel: "Capital",
    weight: 8,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Binance Trade stream",
    summary: "Waiting aggTrade form enough Trade record after calculate Taker purchase and sale and see bill direction of a current. ",
    note: "the Dimension come from Real Trade stream, not Uses advance install purse or address tabulate. ",
    details: [
      { label: "Taker buy/sell ratio", value: "--", insight: "Waiting aggTrade" },
      { label: "Net traded value", value: "--", insight: "Waiting aggTrade" },
      { label: "Large trades", value: "--", insight: "Waiting for clustering" }
    ]
  },
  {
    id: "sentiment",
    name: "Market sentiment dimension",
    shortLabel: "Sentiment",
    weight: 7,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Binance Futures Sentiment Data",
    summary: "Waiting Funding rate, Long/short ratio and Open interest Data Return. ",
    note: "give rise to article Data Unavailable when Keep Neutral, need not borrow Rate repair position. ",
    details: [
      { label: "Funding rate", value: "--", insight: "Waiting Futures premiumIndex" },
      { label: "Long/short ratio", value: "--", insight: "Waiting Futures long/short ratio" },
      { label: "Open interest", value: "--", insight: "Waiting Futures OI" }
    ]
  },
  {
    id: "on-chain",
    name: "On-chain data dimension",
    shortLabel: "On-chain",
    weight: 6,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Manual fill up / Real Data access",
    summary: "Current No reliable Auto On-chain root, leave blank space in a document when not participate directionality Judgment. ",
    note: "user Manual fill up after will immediate Recalculate; otherwise Keep Neutral. ",
    details: [
      { label: "Exchange reserves", value: "Not filled", insight: "Manual input available" },
      { label: "Long-term holder change", value: "Not filled", insight: "Manual input available" },
      { label: "Active address change", value: "Not filled", insight: "Manual input available" }
    ]
  },
  {
    id: "multi-timeframe",
    name: "Multi-timeframe confluence",
    shortLabel: "Confluence",
    weight: 9,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting many Cyclicals K thread",
    summary: "Waiting 15m / 1H / 4H Live K thread common Return after calculate Confluence. ",
    note: "No Live Data when not reveal presuppose Confluence Conclusion. ",
    details: [
      { label: "15m", value: "--", insight: "Waiting Binance K thread" },
      { label: "1H", value: "--", insight: "Waiting Binance K thread" },
      { label: "4H", value: "--", insight: "Waiting Binance K thread" }
    ]
  },
  {
    id: "order-book",
    name: "Order book dimension",
    shortLabel: "Order book",
    weight: 7,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Binance Depth Data",
    summary: "Waiting Real Order book Return after calculate purchase and sale wall and Imbalance. ",
    note: "Order book Unavailable when not generate borrow Support/Resistance. ",
    details: [
      { label: "Imbalance", value: "--", insight: "Waiting depth" },
      { label: "buy/Sell wall", value: "--", insight: "Waiting depth" },
      { label: "Spread", value: "--", insight: "Waiting depth" }
    ]
  },
  {
    id: "macro",
    name: "Macro correlation dimension",
    shortLabel: "Macro",
    weight: 4,
    enabled: true,
    score: 0,
    sentiment: "neutral",
    signal: "Waiting Manual fill up / Real Data access",
    summary: "Current No Auto Macro root, leave blank space in a document when Keep Neutral. ",
    note: "user Manual fill up DXY, Equity index futures, Fear and Greed after will participate Recalculate. ",
    details: [
      { label: "DXY change", value: "Not filled", insight: "Manual input available" },
      { label: "Equity index futures", value: "Not filled", insight: "Manual input available" },
      { label: "Fear and Greed", value: "Not filled", insight: "Manual input available" }
    ]
  }
];
