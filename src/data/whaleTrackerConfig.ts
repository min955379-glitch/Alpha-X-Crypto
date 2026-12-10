import type {
  WhaleMethodCard,
  WhaleRulePreset,
  WhaleSymbolMeta
} from "./whaleTrackerTypes";

export const whaleSymbols: WhaleSymbolMeta[] = [
  {
    symbol: "BTCUSDT",
    name: "Bitcoin",
    note: "leading Order book and Breakout direction, Suitable beforehand see Buy wall whether Real Absorption. "
  },
  {
    symbol: "ETHUSDT",
    name: "Ethereum",
    note: "see forehead chase particle used between an adverb and a verb or adjective more rapid mirror Sentiment, Suitable combine Long/short ratio and Funding rate. "
  },
  {
    symbol: "BNBUSDT",
    name: "BNB",
    note: "flexibility and Absorption regular more synchronous, Suitable combine Order book and period of time goods background same place see. "
  },
  {
    symbol: "SOLUSDT",
    name: "Solana",
    note: "flexibility high but rumble also see, Suggest Uses more high of Turnover Threshold. "
  }
];

export const whaleRulePresets: WhaleRulePreset[] = [
  {
    id: "single-large-buy",
    title: "Single taker buy threshold",
    detail: "bill trade value Above Threshold when immediately go up by one grade Alert, be used for distinguish one-off broom bill. ",
    threshold: ">$500K"
  },
  {
    id: "split-order-burst",
    title: "Consecutive order-split cluster",
    detail: "identical Trade cluster at 3 minutes within Consecutive taker buys two time that level or higher, view as identical intent of Order split Execute. ",
    threshold: "3 minutes / 2 trade+"
  },
  {
    id: "buy-wall-confirmation",
    title: "Buy wall authenticity check",
    detail: "only have Buy wall ratio high and Cancel risk low, just now put Order book signal calculate enter see many Conclusion. ",
    threshold: "Wall > 30%"
  }
];

export const whaleMethodCards: WhaleMethodCard[] = [
  {
    id: "agg-trade",
    title: "Trade stream identifies large orders",
    description: "direct Read Binance `@aggTrade`, use Turnover, direction and continuity distinguish great family Taker Bid. ",
    emphasis: "short term most direct, priority level Highest. ",
    tone: "active"
  },
  {
    id: "order-book",
    title: "Order book monitors buy walls",
    description: "pay attention to Buy wall ratio, eat bill speed and Cancel lead, Judgment is Support still Spoofing. ",
    emphasis: "Suitable make confirm, not Suggest alone Uses. ",
    tone: "warm"
  },
  {
    id: "futures-context",
    title: "Derivatives context confirmation",
    description: "combine Binance Futures of Funding rate, Long/short ratio and Open interest change, Judgment Leverage whether Crowded. ",
    emphasis: "Suitable one's conduct background confirm, not direct substitute for Trade signal. ",
    tone: "cool"
  }
];

export const whaleBestPractices = [
  "differentiate Order and Trade: Order book see bill might merely bait, Real intent need use Trade flour serve as the norm. ",
  "avert signal rumble: Threshold too low will let small forehead Trade submerge genuine of see bill. ",
  "handle WebSocket reconnect: coin safe Connecting will Drops periodically, Production implementation Must recover automatically. ",
  "Prefer Uses many coin profit equal to the amount one invested and flow, Reduce Connection count and State sync Complexity. ",
  "put see come individually for put curve Trend, crucial point position and Leverage background in decipher, don't! isolate under Conclusion. "
];

export const whaleConceptCards: WhaleMethodCard[] = [
  {
    id: "exchange-trade",
    title: "exchange within Trade",
    description: "express Order book in Real happen of Buy or Sell, direct influence Price and Order book. ",
    emphasis: "Suitable make short term Trigger and immediate risk control. ",
    tone: "active"
  },
  {
    id: "derivatives-context",
    title: "Derivatives context",
    description: "express Leverage Capital of Crowded degree and Risk have a special liking, more Suitable one's conduct Trade after of background confirm. ",
    emphasis: "Suitable make structure filter, not answer direct equate in Buy. ",
    tone: "cool"
  }
];
