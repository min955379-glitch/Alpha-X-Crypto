export type GridSymbol = "BTCUSDT" | "ETHUSDT" | "BNBUSDT";

export type GridPreset = {
  symbol: GridSymbol;
  name: string;
  regime: string;
  mode: "Symmetric grid" | "Support / resistance grid" | "Dynamic grid";
  buyZone: string;
  trigger: string;
  priority: string;
  readiness: number;
  lowerPrice: number;
  upperPrice: number;
  defaultRangePercent: number;
  gridCount: number;
  investPerGrid: number;
  support: string;
  resistance: string;
  fundingRate: string;
  volatilityHint: string;
  winRate: number;
  note: string;
};

export type GridMethodCard = {
  id: string;
  title: string;
  emphasis: string;
  description: string;
  tone: "active" | "warm" | "cool";
};

export const gridPresets: GridPreset[] = [
  {
    symbol: "BTCUSDT",
    name: "Bitcoin",
    regime: "Waiting for live calibration",
    mode: "Support / resistance grid",
    buyZone: "Waiting Binance Live Price Calibrate",
    trigger: "Live Price access after, press Current price top and bottom of sth along Auto generate initial Grid. ",
    priority: "Live",
    readiness: 0,
    lowerPrice: 0,
    upperPrice: 0,
    defaultRangePercent: 4.2,
    gridCount: 12,
    investPerGrid: 150,
    support: "Waiting Live Range Lower bound",
    resistance: "Waiting Live Range Upper bound",
    fundingRate: "Waiting Binance Futures",
    volatilityHint: "Waiting for real market data after press Current price Auto Calibrate Range",
    winRate: 0,
    note: "BTC template only keep Level count and Capital parameter; Price Range Must by Live market or user Manual Input. "
  },
  {
    symbol: "ETHUSDT",
    name: "Ethereum",
    regime: "Waiting for live calibration",
    mode: "Symmetric grid",
    buyZone: "Waiting Binance Live Price Calibrate",
    trigger: "Live Price access after, press Current price top and bottom of sth along Auto generate initial Grid. ",
    priority: "Live",
    readiness: 0,
    lowerPrice: 0,
    upperPrice: 0,
    defaultRangePercent: 5.0,
    gridCount: 10,
    investPerGrid: 120,
    support: "Waiting Live Range Lower bound",
    resistance: "Waiting Live Range Upper bound",
    fundingRate: "Waiting Binance Futures",
    volatilityHint: "Waiting for real market data after press Current price Auto Calibrate Range",
    winRate: 0,
    note: "ETH template only keep Level count and Capital parameter; Price Range Must by Live market or user Manual Input. "
  },
  {
    symbol: "BNBUSDT",
    name: "BNB",
    regime: "Waiting for live calibration",
    mode: "Dynamic grid",
    buyZone: "Waiting Binance Live Price Calibrate",
    trigger: "Live Price access after, press Current price top and bottom of sth along Auto generate initial Grid. ",
    priority: "Live",
    readiness: 0,
    lowerPrice: 0,
    upperPrice: 0,
    defaultRangePercent: 5.2,
    gridCount: 9,
    investPerGrid: 90,
    support: "Waiting Live Range Lower bound",
    resistance: "Waiting Live Range Upper bound",
    fundingRate: "Waiting Binance Futures",
    volatilityHint: "Waiting for real market data after press Current price Auto Calibrate Range",
    winRate: 0,
    note: "BNB template only keep Level count and Capital parameter; Price Range Must by Live market or user Manual Input. "
  }
];

export const gridChecklist = [
  "confirm Market still is vibrate and non- unilateral Trend, avert go against the trend exceed fall exceed repair. ",
  "confirm ATR and Volume Pullback, Description Grid improbable quilt high Volatility repeatedly penetrate. ",
  "confirm Funding rate No extreme Crowded, avert contract end form crowd in barn. ",
  "first Run Suggest only Uses Total capital of 20%-30%, beforehand Watch first round or stage complete make a round trip. "
];

export const gridBestPractices = [
  "beforehand use Paper trading Practice mode run classifier for an activity first round or stage, again think over access Real WebSocket and place an order API. ",
  "Grid count Increase will promote Trade frequency, but also will raise Fee and rumble Cost. ",
  "Breakout range after need timely stop, other put vibrate strategy hard carry on one's shoulder succeed Trend die carry on one's shoulder. ",
  "Save Strategy snapshot very important, Refresh Page after At least need keep Configuration, hold a portfolio of shares and Recent Trade record. "
];

export const gridMethodCards: GridMethodCard[] = [
  {
    id: "config-panel",
    title: "Configuration panel",
    emphasis: "beforehand Dingbian County in Yulin boundary, again fix frequently and Capital. ",
    description: "beforehand set top and bottom of sth along, Grid Level count and each level throw into, again decide whether Start paper trading engine. ",
    tone: "active"
  },
  {
    id: "grid-engine",
    title: "Grid hit engine",
    emphasis: "under wear buy, on wear sell. ",
    description: "Price breaks below Grid line Trigger pay the restaurant bill, Rebound to on one level place above when Auto record first Sell peace barn. ",
    tone: "warm"
  },
  {
    id: "state-snapshot",
    title: "Local snapshot",
    emphasis: "Configuration and order history all need keep. ",
    description: "Page Refresh after Restore Strategy configuration, already open barn lattice and Recent executions, convenient continuous Track. ",
    tone: "cool"
  }
];
