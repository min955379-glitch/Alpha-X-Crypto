import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { GridRangeChart } from "../components/charts/GridRangeChart";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard } from "../components/StatCard";
import { useBinanceGridMarket } from "../hooks/useBinanceGridMarket";
import {
  gridBestPractices,
  gridChecklist,
  gridMethodCards,
  gridPresets,
  type GridPreset,
  type GridSymbol
} from "../data/gridStrategyData";
import { loadGridSnapshot, saveGridSnapshot } from "../services/persistence";

type GridTone = "bullish" | "bearish" | "neutral";
type RangeState = "inside" | "below" | "above";

type GridConfig = {
  symbol: GridSymbol;
  lowerPrice: number;
  upperPrice: number;
  gridCount: number;
  investPerGrid: number;
  feeRateBps: number;
  slippageBps: number;
  autoStopEnabled: boolean;
  breakoutBufferSteps: number;
};

type GridExecution = {
  id: string;
  side: "BUY" | "SELL";
  price: number;
  quantity: number;
  timestamp: number;
  grossPnl?: number;
  netPnl?: number;
  fees: number;
  slippage: number;
  turnover: number;
  source: "live" | "simulated";
  summary: string;
};

type GridRuntime = {
  currentPrice: number;
  previousPrice: number;
  priceTrail: number[];
  openSlots: number[];
  buyCount: number;
  sellCount: number;
  completedCycles: number;
  winCount: number;
  lossCount: number;
  grossRealizedPnl: number;
  realizedPnl: number;
  floatingPnl: number;
  totalFees: number;
  totalSlippage: number;
  turnover: number;
  history: GridExecution[];
  lastSignal: string;
  lastSignalTone: GridTone;
  lastTickAt: number;
  rangeState: RangeState;
  stopReason: string | null;
  stoppedAt: number | null;
};

type PersistedSnapshot = {
  config: GridConfig;
  runtime: GridRuntime;
  selectedPresetSymbol: GridSymbol;
  savedAt: number;
};

type GridRouteSeed = {
  signature: string;
  presetSymbol: GridSymbol;
  config: Partial<GridConfig>;
  runtimePrice: number | null;
  note: string | null;
};

const LEGACY_STORAGE_KEY = "alpha-x-crypto:grid-strategy:v1";
const GRID_SNAPSHOT_ID = "primary";
const PRICE_PRECISION: Record<GridSymbol, number> = {
  BTCUSDT: 2,
  ETHUSDT: 2,
  BNBUSDT: 3
};
const DEFAULT_FEE_RATE_BPS = 8;
const DEFAULT_SLIPPAGE_BPS = 3;
const DEFAULT_BREAKOUT_BUFFER_STEPS = 1;
const gridSymbolSet = new Set<GridSymbol>(gridPresets.map((preset) => preset.symbol));

function getPreset(symbol: GridSymbol): GridPreset {
  return gridPresets.find((preset) => preset.symbol === symbol) ?? gridPresets[0];
}

function buildLiveRangeFromPrice(preset: GridPreset, currentPrice: number) {
  if (!hasUsableGridPrice(currentPrice)) {
    return {
      lowerPrice: 0,
      upperPrice: 0
    };
  }

  const halfRange = preset.defaultRangePercent / 200;

  return {
    lowerPrice: fixPrecision(currentPrice * (1 - halfRange), preset.symbol),
    upperPrice: fixPrecision(currentPrice * (1 + halfRange), preset.symbol)
  };
}

function createConfigFromPreset(preset: GridPreset, currentPrice = 0): GridConfig {
  const liveRange = buildLiveRangeFromPrice(preset, currentPrice);

  return {
    symbol: preset.symbol,
    lowerPrice: liveRange.lowerPrice,
    upperPrice: liveRange.upperPrice,
    gridCount: preset.gridCount,
    investPerGrid: preset.investPerGrid,
    feeRateBps: DEFAULT_FEE_RATE_BPS,
    slippageBps: DEFAULT_SLIPPAGE_BPS,
    autoStopEnabled: true,
    breakoutBufferSteps: DEFAULT_BREAKOUT_BUFFER_STEPS
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function fixPrecision(value: number, symbol: GridSymbol): number {
  return Number(value.toFixed(PRICE_PRECISION[symbol]));
}

function calculateGridSpacing(config: GridConfig): number {
  if (config.lowerPrice <= 0 || config.upperPrice <= 0 || config.lowerPrice >= config.upperPrice) {
    return 0;
  }

  const rawSpacing = (config.upperPrice - config.lowerPrice) / config.gridCount;
  return fixPrecision(rawSpacing, config.symbol);
}

function buildGridLevels(config: GridConfig): number[] {
  const spacing = calculateGridSpacing(config);
  return Array.from({ length: config.gridCount + 1 }, (_, index) => {
    if (index === config.gridCount) {
      return fixPrecision(config.upperPrice, config.symbol);
    }

    return fixPrecision(config.lowerPrice + spacing * index, config.symbol);
  });
}

function formatPrice(value: number, symbol: GridSymbol): string {
  if (!Number.isFinite(value) || value <= 0) {
    return "--";
  }

  const digits = symbol === "BTCUSDT" ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

function formatUsd(value: number, digits = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

function formatCompactUsd(value: number): string {
  if (value >= 1000000) {
    return `$${(value / 1000000).toFixed(2)}M`;
  }

  if (value >= 1000) {
    return `$${(value / 1000).toFixed(0)}K`;
  }

  return `$${value.toFixed(0)}`;
}

function formatSignedExactUsd(value: number): string {
  return `${value >= 0 ? "+" : "-"}${formatUsd(Math.abs(value))}`;
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function getSignedTrendTextClass(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "trend-text-neutral";
  }

  return value >= 0 ? "trend-text-up trend-text-emphasis" : "trend-text-down trend-text-emphasis";
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour12: false
  });
}

function hasUsableGridPrice(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function createInitialRuntime(_preset: GridPreset): GridRuntime {
  return {
    currentPrice: 0,
    previousPrice: 0,
    priceTrail: [],
    openSlots: [],
    buyCount: 0,
    sellCount: 0,
    completedCycles: 0,
    winCount: 0,
    lossCount: 0,
    grossRealizedPnl: 0,
    realizedPnl: 0,
    floatingPnl: 0,
    totalFees: 0,
    totalSlippage: 0,
    turnover: 0,
    history: [],
    lastSignal: "Waiting Binance Real Price access after again Start paper trading engine",
    lastSignalTone: "neutral",
    lastTickAt: Date.now(),
    rangeState: "inside",
    stopReason: null,
    stoppedAt: null
  };
}

function loadLegacySnapshot(): PersistedSnapshot | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as PersistedSnapshot;
  } catch {
    return null;
  }
}

function isGridSymbolValue(value: string | null): value is GridSymbol {
  return value !== null && gridSymbolSet.has(value as GridSymbol);
}

function parseGridRouteSeed(search: string): GridRouteSeed | null {
  const params = new URLSearchParams(search);
  if (params.get("source") !== "strategy-router") {
    return null;
  }

  const symbolParam = params.get("symbol");
  if (!isGridSymbolValue(symbolParam)) {
    return null;
  }

  const lowerPriceParam = Number(params.get("lowerPrice"));
  const upperPriceParam = Number(params.get("upperPrice"));
  const gridCountParam = Number(params.get("gridCount"));
  const investPerGridParam = Number(params.get("investPerGrid"));
  const currentPriceParam = Number(params.get("currentPrice"));

  return {
    signature: search,
    presetSymbol: symbolParam,
    config: {
      symbol: symbolParam,
      lowerPrice: Number.isFinite(lowerPriceParam) && lowerPriceParam > 0 ? lowerPriceParam : undefined,
      upperPrice: Number.isFinite(upperPriceParam) && upperPriceParam > 0 ? upperPriceParam : undefined,
      gridCount: Number.isFinite(gridCountParam) && gridCountParam >= 5 ? gridCountParam : undefined,
      investPerGrid:
        Number.isFinite(investPerGridParam) && investPerGridParam > 0 ? investPerGridParam : undefined
    },
    runtimePrice: Number.isFinite(currentPriceParam) && currentPriceParam > 0 ? currentPriceParam : null,
    note: params.get("note")
  };
}

function normalizeConfig(snapshotConfig: Partial<GridConfig> | undefined, preset: GridPreset): GridConfig {
  const baseConfig = createConfigFromPreset(preset);
  if (!snapshotConfig) {
    return baseConfig;
  }

  return {
    symbol: snapshotConfig.symbol ?? baseConfig.symbol,
    lowerPrice: isFiniteNumber(snapshotConfig.lowerPrice) ? snapshotConfig.lowerPrice : baseConfig.lowerPrice,
    upperPrice: isFiniteNumber(snapshotConfig.upperPrice) ? snapshotConfig.upperPrice : baseConfig.upperPrice,
    gridCount: isFiniteNumber(snapshotConfig.gridCount) ? snapshotConfig.gridCount : baseConfig.gridCount,
    investPerGrid: isFiniteNumber(snapshotConfig.investPerGrid)
      ? snapshotConfig.investPerGrid
      : baseConfig.investPerGrid,
    feeRateBps: isFiniteNumber(snapshotConfig.feeRateBps)
      ? snapshotConfig.feeRateBps
      : baseConfig.feeRateBps,
    slippageBps: isFiniteNumber(snapshotConfig.slippageBps)
      ? snapshotConfig.slippageBps
      : baseConfig.slippageBps,
    autoStopEnabled:
      typeof snapshotConfig.autoStopEnabled === "boolean"
        ? snapshotConfig.autoStopEnabled
        : baseConfig.autoStopEnabled,
    breakoutBufferSteps: isFiniteNumber(snapshotConfig.breakoutBufferSteps)
      ? snapshotConfig.breakoutBufferSteps
      : baseConfig.breakoutBufferSteps
  };
}

function isStoredLiveExecution(value: unknown): value is GridExecution {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<GridExecution>;

  return (
    (candidate.side === "BUY" || candidate.side === "SELL") &&
    candidate.source === "live" &&
    isFiniteNumber(candidate.price) &&
    candidate.price > 0 &&
    isFiniteNumber(candidate.quantity) &&
    candidate.quantity > 0 &&
    isFiniteNumber(candidate.timestamp) &&
    typeof candidate.id === "string" &&
    typeof candidate.summary === "string" &&
    isFiniteNumber(candidate.fees) &&
    isFiniteNumber(candidate.slippage) &&
    isFiniteNumber(candidate.turnover)
  );
}

function normalizeLiveExecutionHistory(history: unknown): GridExecution[] {
  if (!Array.isArray(history)) {
    return [];
  }

  return history.filter(isStoredLiveExecution).sort((left, right) => right.timestamp - left.timestamp);
}

function findClosestSlotIndex(levels: number[], price: number, side: GridExecution["side"]): number | null {
  let bestSlotIndex = -1;
  let bestDiff = Number.POSITIVE_INFINITY;

  if (side === "BUY") {
    for (let index = 0; index < levels.length - 1; index += 1) {
      const diff = Math.abs(levels[index] - price);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSlotIndex = index;
      }
    }
  } else {
    for (let index = 1; index < levels.length; index += 1) {
      const diff = Math.abs(levels[index] - price);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSlotIndex = index - 1;
      }
    }
  }

  return bestSlotIndex >= 0 ? bestSlotIndex : null;
}

function rebuildTradeStateFromHistory(config: GridConfig, history: GridExecution[]) {
  const levels = buildGridLevels(config);
  const openSlots = new Set<number>();
  let buyCount = 0;
  let sellCount = 0;
  let completedCycles = 0;
  let winCount = 0;
  let lossCount = 0;
  let grossRealizedPnl = 0;
  let realizedPnl = 0;
  let totalFees = 0;
  let totalSlippage = 0;
  let turnover = 0;

  [...history]
    .sort((left, right) => left.timestamp - right.timestamp)
    .forEach((item) => {
      totalFees = Number((totalFees + item.fees).toFixed(2));
      totalSlippage = Number((totalSlippage + item.slippage).toFixed(2));
      turnover = Number((turnover + item.turnover).toFixed(2));

      if (item.side === "BUY") {
        buyCount += 1;
        const slotIndex = findClosestSlotIndex(levels, item.price, "BUY");
        if (slotIndex != null) {
          openSlots.add(slotIndex);
        }
        return;
      }

      sellCount += 1;
      completedCycles += 1;
      grossRealizedPnl = Number((grossRealizedPnl + (item.grossPnl ?? 0)).toFixed(2));
      realizedPnl = Number((realizedPnl + (item.netPnl ?? 0)).toFixed(2));

      if ((item.netPnl ?? 0) >= 0) {
        winCount += 1;
      } else {
        lossCount += 1;
      }

      const slotIndex = findClosestSlotIndex(levels, item.price, "SELL");
      if (slotIndex != null) {
        openSlots.delete(slotIndex);
      } else if (openSlots.size > 0) {
        const [firstOpenSlot] = [...openSlots].sort((left, right) => left - right);
        if (typeof firstOpenSlot === "number") {
          openSlots.delete(firstOpenSlot);
        }
      }
    });

  return {
    openSlots: [...openSlots].sort((left, right) => left - right),
    buyCount,
    sellCount,
    completedCycles,
    winCount,
    lossCount,
    grossRealizedPnl,
    realizedPnl,
    floatingPnl: 0,
    totalFees,
    totalSlippage,
    turnover
  };
}

function normalizeRuntime(
  snapshotRuntime: Partial<GridRuntime> | undefined,
  config: GridConfig,
  preset: GridPreset
): GridRuntime {
  const baseRuntime = createInitialRuntime(preset);
  if (!snapshotRuntime) {
    return baseRuntime;
  }

  const liveHistory = normalizeLiveExecutionHistory(snapshotRuntime.history);
  const originalHistoryLength = Array.isArray(snapshotRuntime.history) ? snapshotRuntime.history.length : 0;
  const lastSignal = typeof snapshotRuntime.lastSignal === "string" ? snapshotRuntime.lastSignal : "";
  const hadSimulatedHistory = originalHistoryLength > liveHistory.length;
  const hasLegacySimulationMarker =
    lastSignal.includes("Simulated") || lastSignal.includes("demote") || lastSignal.includes("Local");
  const hasLegacyIdlePlaceholder =
    liveHistory.length === 0 &&
    hasUsableGridPrice(snapshotRuntime.currentPrice ?? 0) &&
    (lastSignal === "Waiting Start paper trading engine" || lastSignal.includes("Click Start to begin simulated paper trading"));
  const shouldMigrateLegacyRuntime =
    hadSimulatedHistory || hasLegacySimulationMarker || hasLegacyIdlePlaceholder;

  if (shouldMigrateLegacyRuntime) {
    const rebuiltState = rebuildTradeStateFromHistory(config, liveHistory);
    const migrationNote =
      liveHistory.length > 0
        ? "detect to old register Paper trading Snapshot, already Clear non- Real Price locus, only keep Real Trade record. "
        : "detect to old register Paper trading Snapshot, already Clear non- Real Trade and Price locus, ask Waiting Binance Live Price Restore. ";

    return {
      ...baseRuntime,
      ...rebuiltState,
      history: liveHistory.slice(0, 12),
      lastSignal: migrationNote,
      lastSignalTone: "neutral",
      lastTickAt: Date.now(),
      rangeState: "inside"
    };
  }

  return {
    ...baseRuntime,
    ...snapshotRuntime,
    currentPrice: isFiniteNumber(snapshotRuntime.currentPrice) && snapshotRuntime.currentPrice > 0
      ? snapshotRuntime.currentPrice
      : baseRuntime.currentPrice,
    previousPrice: isFiniteNumber(snapshotRuntime.previousPrice) && snapshotRuntime.previousPrice > 0
      ? snapshotRuntime.previousPrice
      : baseRuntime.previousPrice,
    priceTrail:
      Array.isArray(snapshotRuntime.priceTrail) && snapshotRuntime.priceTrail.length > 0
        ? snapshotRuntime.priceTrail.filter((value) => isFiniteNumber(value) && value > 0)
        : baseRuntime.priceTrail,
    openSlots:
      Array.isArray(snapshotRuntime.openSlots) && snapshotRuntime.openSlots.length > 0
        ? snapshotRuntime.openSlots.filter(isFiniteNumber)
        : [],
    buyCount: isFiniteNumber(snapshotRuntime.buyCount) ? snapshotRuntime.buyCount : 0,
    sellCount: isFiniteNumber(snapshotRuntime.sellCount) ? snapshotRuntime.sellCount : 0,
    completedCycles: isFiniteNumber(snapshotRuntime.completedCycles) ? snapshotRuntime.completedCycles : 0,
    winCount: isFiniteNumber(snapshotRuntime.winCount) ? snapshotRuntime.winCount : 0,
    lossCount: isFiniteNumber(snapshotRuntime.lossCount) ? snapshotRuntime.lossCount : 0,
    grossRealizedPnl: isFiniteNumber(snapshotRuntime.grossRealizedPnl)
      ? snapshotRuntime.grossRealizedPnl
      : 0,
    realizedPnl: isFiniteNumber(snapshotRuntime.realizedPnl) ? snapshotRuntime.realizedPnl : 0,
    floatingPnl: isFiniteNumber(snapshotRuntime.floatingPnl) ? snapshotRuntime.floatingPnl : 0,
    totalFees: isFiniteNumber(snapshotRuntime.totalFees) ? snapshotRuntime.totalFees : 0,
    totalSlippage: isFiniteNumber(snapshotRuntime.totalSlippage) ? snapshotRuntime.totalSlippage : 0,
    turnover: isFiniteNumber(snapshotRuntime.turnover) ? snapshotRuntime.turnover : 0,
    history: liveHistory.slice(0, 12),
    lastSignal: typeof snapshotRuntime.lastSignal === "string" ? snapshotRuntime.lastSignal : baseRuntime.lastSignal,
    lastSignalTone:
      snapshotRuntime.lastSignalTone === "bullish" ||
      snapshotRuntime.lastSignalTone === "bearish" ||
      snapshotRuntime.lastSignalTone === "neutral"
        ? snapshotRuntime.lastSignalTone
        : baseRuntime.lastSignalTone,
    lastTickAt: isFiniteNumber(snapshotRuntime.lastTickAt) ? snapshotRuntime.lastTickAt : Date.now(),
    rangeState:
      snapshotRuntime.rangeState === "inside" ||
      snapshotRuntime.rangeState === "below" ||
      snapshotRuntime.rangeState === "above"
        ? snapshotRuntime.rangeState
        : baseRuntime.rangeState,
    stopReason: typeof snapshotRuntime.stopReason === "string" ? snapshotRuntime.stopReason : null,
    stoppedAt: isFiniteNumber(snapshotRuntime.stoppedAt) ? snapshotRuntime.stoppedAt : null
  };
}

function buildRuntimeFromRouteSeed(routeSeed: GridRouteSeed, preset: GridPreset): GridRuntime {
  const routeConfig = normalizeConfig(routeSeed.config, preset);
  const runtimePrice = fixPrecision(
    routeSeed.runtimePrice ?? 0,
    routeSeed.presetSymbol
  );
  const priceTrail = runtimePrice > 0 ? [runtimePrice] : [];
  const rangeState: RangeState =
    runtimePrice > 0 && runtimePrice < routeConfig.lowerPrice
      ? "below"
      : runtimePrice > routeConfig.upperPrice
        ? "above"
        : "inside";

  return normalizeRuntime(
    {
      currentPrice: runtimePrice,
      previousPrice: runtimePrice,
      priceTrail,
      openSlots: [],
      history: [],
      buyCount: 0,
      sellCount: 0,
      completedCycles: 0,
      winCount: 0,
      lossCount: 0,
      grossRealizedPnl: 0,
      realizedPnl: 0,
      floatingPnl: 0,
      totalFees: 0,
      totalSlippage: 0,
      turnover: 0,
      lastSignal: routeSeed.note ?? "already from Composite signal board band enter recommend Grid range. ",
      lastSignalTone: "neutral",
      lastTickAt: Date.now(),
      rangeState,
      stopReason: null,
      stoppedAt: null
    },
    routeConfig,
    preset
  );
}

function createRuntimeFromKnownPrice(config: GridConfig, currentPrice: number): GridRuntime {
  const preset = getPreset(config.symbol);
  const baseRuntime = createInitialRuntime(preset);

  if (!hasUsableGridPrice(currentPrice)) {
    return baseRuntime;
  }

  const nextPrice = fixPrecision(currentPrice, config.symbol);

  return {
    ...baseRuntime,
    currentPrice: nextPrice,
    previousPrice: nextPrice,
    priceTrail: [nextPrice],
    lastSignal: "already Load Recent first Real Price, can at Live flow Keep online when Start paper trading. ",
    rangeState:
      config.lowerPrice <= 0 || config.upperPrice <= 0
        ? "inside"
        : nextPrice < config.lowerPrice
        ? "below"
        : nextPrice > config.upperPrice
          ? "above"
          : "inside"
  };
}

function createExecutionId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function calculateQuantity(investPerGrid: number, buyPrice: number): number {
  return Number((investPerGrid / buyPrice).toFixed(6));
}

function calculateCostComponents(notional: number, config: GridConfig) {
  return {
    fees: Number(((notional * config.feeRateBps) / 10000).toFixed(2)),
    slippage: Number(((notional * config.slippageBps) / 10000).toFixed(2))
  };
}

function calculateAutoStopBounds(config: GridConfig) {
  const spacing = calculateGridSpacing(config);
  return {
    lowerStop: fixPrecision(
      config.lowerPrice - spacing * Math.max(config.breakoutBufferSteps, 1),
      config.symbol
    ),
    upperStop: fixPrecision(
      config.upperPrice + spacing * Math.max(config.breakoutBufferSteps, 1),
      config.symbol
    )
  };
}

function processGridPrice(
  runtime: GridRuntime,
  config: GridConfig,
  levels: number[],
  nextPriceInput: number,
  tickAt: number,
  source: "live" | "simulated"
): GridRuntime {
  const nextPrice = fixPrecision(nextPriceInput, config.symbol);
  const previousPrice = runtime.currentPrice;
  const openSlots = new Set(runtime.openSlots);
  const executions: GridExecution[] = [];
  let buyCount = runtime.buyCount;
  let sellCount = runtime.sellCount;
  let completedCycles = runtime.completedCycles;
  let winCount = runtime.winCount;
  let lossCount = runtime.lossCount;
  let grossRealizedPnl = runtime.grossRealizedPnl;
  let realizedPnl = runtime.realizedPnl;
  let totalFees = runtime.totalFees;
  let totalSlippage = runtime.totalSlippage;
  let turnover = runtime.turnover;

  if (nextPrice < previousPrice) {
    for (let index = levels.length - 2; index >= 0; index -= 1) {
      const buyLevel = levels[index];
      if (previousPrice > buyLevel && nextPrice <= buyLevel && !openSlots.has(index)) {
        const quantity = calculateQuantity(config.investPerGrid, buyLevel);
        const entryCosts = calculateCostComponents(config.investPerGrid, config);
        openSlots.add(index);
        buyCount += 1;
        totalFees = Number((totalFees + entryCosts.fees).toFixed(2));
        totalSlippage = Number((totalSlippage + entryCosts.slippage).toFixed(2));
        turnover = Number((turnover + config.investPerGrid).toFixed(2));
        executions.push({
          id: createExecutionId(),
          side: "BUY",
          price: buyLevel,
          quantity,
          timestamp: tickAt,
          fees: entryCosts.fees,
          slippage: entryCosts.slippage,
          turnover: config.investPerGrid,
          source,
          summary: `Price Pullback ${formatPrice(buyLevel, config.symbol)}, grades in which successful candidates in the imperial examinations were placed ${index + 1} level Buy filled. `
        });
      }
    }
  }

  if (nextPrice > previousPrice) {
    for (let index = 0; index < levels.length - 1; index += 1) {
      const sellLevel = levels[index + 1];
      if (previousPrice < sellLevel && nextPrice >= sellLevel && openSlots.has(index)) {
        const buyLevel = levels[index];
        const quantity = calculateQuantity(config.investPerGrid, buyLevel);
        const grossPnl = Number((quantity * (sellLevel - buyLevel)).toFixed(2));
        const entryCosts = calculateCostComponents(config.investPerGrid, config);
        const exitNotional = Number((sellLevel * quantity).toFixed(2));
        const exitCosts = calculateCostComponents(exitNotional, config);
        const totalCycleFees = Number((entryCosts.fees + exitCosts.fees).toFixed(2));
        const totalCycleSlippage = Number((entryCosts.slippage + exitCosts.slippage).toFixed(2));
        const netPnl = Number((grossPnl - totalCycleFees - totalCycleSlippage).toFixed(2));
        openSlots.delete(index);
        sellCount += 1;
        completedCycles += 1;
        grossRealizedPnl = Number((grossRealizedPnl + grossPnl).toFixed(2));
        realizedPnl = Number((realizedPnl + netPnl).toFixed(2));
        totalFees = Number((totalFees + exitCosts.fees).toFixed(2));
        totalSlippage = Number((totalSlippage + exitCosts.slippage).toFixed(2));
        turnover = Number((turnover + exitNotional).toFixed(2));
        if (netPnl >= 0) {
          winCount += 1;
        } else {
          lossCount += 1;
        }
        executions.push({
          id: createExecutionId(),
          side: "SELL",
          price: sellLevel,
          quantity,
          grossPnl,
          netPnl,
          timestamp: tickAt,
          fees: exitCosts.fees,
          slippage: exitCosts.slippage,
          turnover: exitNotional,
          source,
          summary: `Rebound to ${formatPrice(sellLevel, config.symbol)}, Complete one level stop full, Net P&L ${netPnl >= 0 ? "+" : ""}$${netPnl.toFixed(2)}. `
        });
      }
    }
  }

  const floatingPnl = Number(
    Array.from(openSlots).reduce((total, slotIndex) => {
      const buyLevel = levels[slotIndex];
      const quantity = calculateQuantity(config.investPerGrid, buyLevel);
      const grossFloatingPnl = quantity * (nextPrice - buyLevel);
      const entryCosts = calculateCostComponents(config.investPerGrid, config);
      const exitNotional = Number((nextPrice * quantity).toFixed(2));
      const exitCosts = calculateCostComponents(exitNotional, config);
      return total + grossFloatingPnl - entryCosts.fees - entryCosts.slippage - exitCosts.fees - exitCosts.slippage;
    }, 0).toFixed(2)
  );

  const rangeState: RangeState =
    nextPrice < config.lowerPrice ? "below" : nextPrice > config.upperPrice ? "above" : "inside";
  const stopBounds = calculateAutoStopBounds(config);
  const autoStopReason =
    config.autoStopEnabled && (nextPrice <= stopBounds.lowerStop || nextPrice >= stopBounds.upperStop)
      ? `Price touch Auto stop Boundary ${nextPrice <= stopBounds.lowerStop ? formatPrice(stopBounds.lowerStop, config.symbol) : formatPrice(stopBounds.upperStop, config.symbol)}, strategy already Stop Waiting again Calibrate Range. `
      : null;

  let lastSignal = runtime.lastSignal;
  let lastSignalTone = runtime.lastSignalTone;

  if (autoStopReason) {
    lastSignal = autoStopReason;
    lastSignalTone = "bearish";
  } else if (executions.length > 0) {
    const latest = executions[executions.length - 1];
    lastSignal = latest.summary;
    lastSignalTone = latest.side === "BUY" ? "bullish" : "neutral";
  } else if (rangeState === "below") {
    lastSignal = "Price breaks below Grid Lower bound, Current take an exam think over stop or again under move Range. ";
    lastSignalTone = "bearish";
  } else if (rangeState === "above") {
    lastSignal = "Price Breakout Grid Upper bound, Current more resemble Trend continue and non- Range vibrate. ";
    lastSignalTone = "bearish";
  } else {
    lastSignal =
      source === "live"
        ? "Binance Live Trade In progress impel Grid, Waiting for hit under one item Price thread. "
        : "Current Execution log come from history Paper trading Snapshot, not representative new of Live impel. ";
    lastSignalTone = runtime.openSlots.length > 0 ? "bullish" : "neutral";
  }

  return {
    currentPrice: nextPrice,
    previousPrice,
    priceTrail: [...runtime.priceTrail, nextPrice].slice(-24),
    openSlots: Array.from(openSlots).sort((left, right) => left - right),
    buyCount,
    sellCount,
    completedCycles,
    winCount,
    lossCount,
    grossRealizedPnl,
    realizedPnl,
    floatingPnl,
    totalFees,
    totalSlippage,
    turnover,
    history: [...executions.reverse(), ...runtime.history].slice(0, 12),
    lastSignal,
    lastSignalTone,
    lastTickAt: tickAt,
    rangeState,
    stopReason: autoStopReason,
    stoppedAt: autoStopReason ? tickAt : runtime.stoppedAt
  };
}

function syncRuntimePrice(
  runtime: GridRuntime,
  config: GridConfig,
  nextPriceInput: number,
  tickAt: number,
  source: "live" | "fallback"
): GridRuntime {
  const nextPrice = fixPrecision(nextPriceInput, config.symbol);
  const rangeState: RangeState =
    nextPrice < config.lowerPrice ? "below" : nextPrice > config.upperPrice ? "above" : "inside";

  let lastSignal = runtime.lastSignal;
  let lastSignalTone: GridTone = runtime.lastSignalTone;

  if (source === "live") {
    lastSignal =
      rangeState === "inside"
        ? "Binance Live Price already access, Current can direct use Real market data Preview Grid range. "
        : "Binance Live Price already separate oneself from presuppose Range, Start before Suggest beforehand again Calibrate Boundary. ";
    lastSignalTone = rangeState === "inside" ? "neutral" : "bearish";
  } else {
    lastSignal =
      rangeState === "inside"
        ? "Binance Live flow scurry not be ready, Page Current keep Recent first Real Price and Waiting reconnect. "
        : "Live flow Temporarily unavailable and Price already cross over Range, Suggest Manual confirm Boundary after again Start. ";
    lastSignalTone = rangeState === "inside" ? "neutral" : "bearish";
  }

  return {
    ...runtime,
    previousPrice: runtime.currentPrice,
    currentPrice: nextPrice,
    priceTrail: [...runtime.priceTrail, nextPrice].slice(-24),
    lastTickAt: tickAt,
    rangeState,
    lastSignal,
    lastSignalTone
  };
}

export function GridSignalPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const routeSeed = useMemo(() => parseGridRouteSeed(location.search), [location.search]);
  const initialPreset = getPreset(routeSeed?.presetSymbol ?? gridPresets[0].symbol);
  const initialConfig = routeSeed
    ? normalizeConfig(routeSeed.config, initialPreset)
    : createConfigFromPreset(initialPreset);
  const initialRuntime = routeSeed
    ? buildRuntimeFromRouteSeed(routeSeed, initialPreset)
    : createInitialRuntime(initialPreset);

  const [config, setConfig] = useState<GridConfig>(() => initialConfig);
  const [runtime, setRuntime] = useState<GridRuntime>(() => initialRuntime);
  const [selectedPresetSymbol, setSelectedPresetSymbol] = useState<GridSymbol>(() => routeSeed?.presetSymbol ?? initialPreset.symbol);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [routeNote, setRouteNote] = useState<string | null>(() => routeSeed?.note ?? null);
  const [isSnapshotReady, setIsSnapshotReady] = useState(() => Boolean(routeSeed));
  const [shouldLoadStoredSnapshot] = useState(() => !routeSeed);

  const activePreset = useMemo(() => getPreset(config.symbol), [config.symbol]);
  const marketState = useBinanceGridMarket(config.symbol);
  const gridLevels = useMemo(() => buildGridLevels(config), [config]);
  const gridSpacing = useMemo(() => calculateGridSpacing(config), [config]);
  const totalCapital = config.gridCount * config.investPerGrid;
  const deployedCapital = runtime.openSlots.length * config.investPerGrid;
  const totalCosts = runtime.totalFees + runtime.totalSlippage;
  const totalExecutions = runtime.buyCount + runtime.sellCount;
  const winRate = runtime.completedCycles > 0 ? (runtime.winCount / runtime.completedCycles) * 100 : 0;
  const averageCycleNetPnl = runtime.completedCycles > 0 ? runtime.realizedPnl / runtime.completedCycles : 0;
  const hasRuntimePrice = hasUsableGridPrice(runtime.currentPrice);
  const autoStopBounds = calculateAutoStopBounds(config);
  const invalidationPrice = autoStopBounds.lowerStop;
  const upperBreakoutPrice = autoStopBounds.upperStop;
  const isOutsideAutoStopBounds =
    hasRuntimePrice &&
    (runtime.currentPrice <= invalidationPrice || runtime.currentPrice >= upperBreakoutPrice);
  const configError =
    config.lowerPrice <= 0 || config.upperPrice <= 0
      ? "Waiting Binance Real Price Calibrate Range, or Manual Input effective top and bottom of sth along. "
      : config.lowerPrice >= config.upperPrice
      ? "Low price Must Less than High price. "
      : config.gridCount < 5
        ? "Grid count At least Need 5 level. "
        : config.investPerGrid <= 0
          ? "each level investment forehead Must Greater than 0. "
          : config.feeRateBps < 0 || config.slippageBps < 0
            ? "Fee and Slippage Cannot Less than 0. "
            : config.breakoutBufferSteps < 1
              ? "Breakout buffer levels At least for 1. "
              : null;
  const marketStartGuardError =
    marketState.connectionState !== "live"
      ? "Binance Live market not be ready, Temporarily Cannot Start grid. "
      : !hasRuntimePrice
        ? "Current still No Available of Real Price, Temporarily Cannot Start grid. "
        : null;
  const startGuardError =
    configError ??
    marketStartGuardError ??
    (config.autoStopEnabled && isOutsideAutoStopBounds
      ? "Current price already be in Auto stop Boundary outside, ask beforehand adjust Range after again Start. "
      : null);

  useEffect(() => {
    if (!routeSeed) {
      return;
    }

    const nextPreset = getPreset(routeSeed.presetSymbol);
    setIsRunning(false);
    setSelectedPresetSymbol(routeSeed.presetSymbol);
    setConfig(normalizeConfig(routeSeed.config, nextPreset));
    setRuntime(buildRuntimeFromRouteSeed(routeSeed, nextPreset));
    setSavedAt(null);
    setRouteNote(routeSeed.note);
    setIsSnapshotReady(true);
    navigate(
      {
        pathname: location.pathname,
        hash: location.hash
      },
      { replace: true }
    );
  }, [location.hash, location.pathname, navigate, routeSeed]);

  useEffect(() => {
    if (!shouldLoadStoredSnapshot || routeSeed || typeof window === "undefined") {
      return;
    }

    let ignore = false;

    const hydrateSnapshot = async () => {
      const legacySnapshot = loadLegacySnapshot();

      try {
        const persistedSnapshot = await loadGridSnapshot<PersistedSnapshot["config"], PersistedSnapshot["runtime"]>(
          GRID_SNAPSHOT_ID
        );
        if (ignore) {
          return;
        }

        const nextSnapshot =
          persistedSnapshot == null
            ? legacySnapshot
            : {
                config: persistedSnapshot.config,
                runtime: persistedSnapshot.runtime,
                selectedPresetSymbol: isGridSymbolValue(persistedSnapshot.selectedPresetSymbol)
                  ? persistedSnapshot.selectedPresetSymbol
                  : gridPresets[0].symbol,
                savedAt: persistedSnapshot.savedAt
              };

        if (!nextSnapshot) {
          setIsSnapshotReady(true);
          return;
        }

        const nextPreset = getPreset(nextSnapshot.selectedPresetSymbol);
        const nextConfig = normalizeConfig(nextSnapshot.config, nextPreset);
        setIsRunning(false);
        setSelectedPresetSymbol(nextPreset.symbol);
        setConfig(nextConfig);
        setRuntime(normalizeRuntime(nextSnapshot.runtime, nextConfig, nextPreset));
        setSavedAt(nextSnapshot.savedAt);

        if (persistedSnapshot == null && legacySnapshot) {
          void saveGridSnapshot({
            id: GRID_SNAPSHOT_ID,
            ...legacySnapshot
          });
        }
      } catch {
        if (!ignore && legacySnapshot) {
          const nextPreset = getPreset(legacySnapshot.selectedPresetSymbol);
          const nextConfig = normalizeConfig(legacySnapshot.config, nextPreset);
          setIsRunning(false);
          setSelectedPresetSymbol(nextPreset.symbol);
          setConfig(nextConfig);
          setRuntime(normalizeRuntime(legacySnapshot.runtime, nextConfig, nextPreset));
          setSavedAt(legacySnapshot.savedAt);
        }
      } finally {
        if (!ignore) {
          setIsSnapshotReady(true);
        }
      }
    };

    void hydrateSnapshot();

    return () => {
      ignore = true;
    };
  }, [routeSeed, shouldLoadStoredSnapshot]);

  useEffect(() => {
    if (isRunning) {
      return;
    }

    setRuntime((previous) => ({
      ...previous,
      openSlots: [],
      floatingPnl: 0,
      rangeState:
        hasUsableGridPrice(previous.currentPrice) && previous.currentPrice < config.lowerPrice
          ? "below"
          : hasUsableGridPrice(previous.currentPrice) && previous.currentPrice > config.upperPrice
            ? "above"
            : "inside",
      lastSignal: "parameter already Update, Waiting Binance Live Price be ready after can Start paper trading. ",
      lastSignalTone: "neutral",
      stopReason: null,
      stoppedAt: null
    }));
  }, [config, isRunning]);

  useEffect(() => {
    if (
      isRunning ||
      !isSnapshotReady ||
      !hasUsableGridPrice(marketState.currentPrice) ||
      (config.lowerPrice > 0 && config.upperPrice > 0)
    ) {
      return;
    }

    const preset = getPreset(config.symbol);
    const nextConfig = createConfigFromPreset(preset, marketState.currentPrice);

    setConfig(nextConfig);
    setRuntime(createRuntimeFromKnownPrice(nextConfig, marketState.currentPrice));
    setRouteNote((current) => current ?? "already use Binance Latest Real Price Auto Calibrate Default Grid range. ");
  }, [
    config.lowerPrice,
    config.symbol,
    config.upperPrice,
    isRunning,
    isSnapshotReady,
    marketState.currentPrice
  ]);

  useEffect(() => {
    if (isRunning || !Number.isFinite(marketState.currentPrice) || marketState.currentPrice <= 0) {
      return;
    }

    setRuntime((previous) =>
      syncRuntimePrice(
        previous,
        config,
        marketState.currentPrice,
        marketState.lastUpdatedAt ?? Date.now(),
        marketState.connectionState === "live" ? "live" : "fallback"
      )
    );
  }, [
    config,
    isRunning,
    marketState.connectionState,
    marketState.currentPrice,
    marketState.lastUpdatedAt
  ]);

  useEffect(() => {
    if (
      !isRunning ||
      marketState.connectionState !== "live" ||
      !marketState.latestTrade ||
      !Number.isFinite(marketState.latestTrade.price) ||
      marketState.latestTrade.price <= 0
    ) {
      return;
    }

    setRuntime((previous) =>
      processGridPrice(
        previous,
        config,
        gridLevels,
        marketState.latestTrade!.price,
        marketState.latestTrade!.timestamp,
        "live"
      )
    );
  }, [config, gridLevels, isRunning, marketState.connectionState, marketState.latestTrade]);

  useEffect(() => {
    if (!isRunning || marketState.connectionState === "live") {
      return;
    }

    setRuntime((previous) => ({
      ...previous,
      lastSignal: "Binance Live flow already Disconnected, strategy already Pause impel; Restore Live market after can reboot. ",
      lastSignalTone: "bearish"
    }));
    setIsRunning(false);
  }, [isRunning, marketState.connectionState]);

  useEffect(() => {
    if (!isRunning || !runtime.stopReason) {
      return;
    }

    setIsRunning(false);
  }, [isRunning, runtime.stopReason]);

  useEffect(() => {
    if (typeof window === "undefined" || !isSnapshotReady) {
      return;
    }

    const payload: PersistedSnapshot = {
      config,
      runtime,
      selectedPresetSymbol,
      savedAt: Date.now()
    };

    setSavedAt(payload.savedAt);
    void saveGridSnapshot({
      id: GRID_SNAPSHOT_ID,
      ...payload
    }).catch(() => {
      window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(payload));
    });
  }, [config, isSnapshotReady, runtime, selectedPresetSymbol]);

  const liveReadinessScore =
    !hasRuntimePrice || configError
      ? 0
      : Math.max(
          0,
          Math.min(
            95,
            58 +
              (marketState.connectionState === "live" ? 20 : 0) +
              (runtime.rangeState === "inside" ? 12 : -18) +
              (marketState.change24h != null && Math.abs(marketState.change24h) <= 5 ? 5 : 0)
          )
        );
  const readinessTone: GridTone =
    !hasRuntimePrice
      ? "neutral"
      : runtime.stopReason
      ? "bearish"
      : runtime.rangeState !== "inside"
      ? "bearish"
      : liveReadinessScore >= 80
        ? "bullish"
        : liveReadinessScore >= 70
          ? "neutral"
          : "bearish";

  const readinessLabel =
    !hasRuntimePrice
      ? "Waiting for real price"
      : runtime.stopReason
      ? "Auto stop"
      : runtime.rangeState === "below"
      ? "Breakdown range"
      : runtime.rangeState === "above"
        ? "Breakout range"
          : isRunning
            ? runtime.openSlots.length > 0
              ? "Running"
              : "Waiting for hit"
          : liveReadinessScore >= 80
            ? "Ready"
            : "Start cautiously";

  const levelStates = useMemo(() => {
    return [...gridLevels]
      .map((level, index) => {
        const sellTarget = runtime.openSlots.includes(index - 1);
        const buyFilled = runtime.openSlots.includes(index);
        let state = "be on call";
        let tone: GridTone = "neutral";

        if (buyFilled) {
          state = "Bought, waiting to sell";
          tone = "bullish";
        } else if (sellTarget) {
          state = "Sell target";
          tone = "neutral";
        } else if (!hasRuntimePrice) {
          state = "Waiting for real price";
          tone = "neutral";
        } else if (level < runtime.currentPrice) {
          state = "Buy order pending";
          tone = "bullish";
        } else if (level > runtime.currentPrice) {
          state = "Sell order pending";
          tone = "bearish";
        }

        return {
          index,
          level,
          state,
          tone
        };
      })
      .reverse();
  }, [gridLevels, hasRuntimePrice, runtime.currentPrice, runtime.openSlots]);

  const marketStatusClass =
    marketState.connectionState === "live"
      ? "live-status-pill live-status-live"
      : marketState.connectionState === "connecting"
        ? "live-status-pill live-status-connecting"
        : "live-status-pill live-status-fallback";
  const marketStatusLabel =
    marketState.connectionState === "live"
      ? isRunning
        ? "● Binance Live drive in"
        : "● Binance Live already be ready"
      : marketState.connectionState === "connecting"
        ? "◌ Connecting Binance"
        : isRunning
          ? "○ Live flow Disconnected, strategy already Pause"
          : hasUsableGridPrice(marketState.currentPrice)
            ? "○ keep Recent first Real Price"
            : "○ Waiting for real price";
  const marketSourceChip =
    marketState.connectionState === "live"
      ? "Market source: aggTrade + miniTicker"
      : marketState.connectionState === "connecting"
        ? "In progress Waiting Live increment flow"
        : hasUsableGridPrice(marketState.currentPrice)
          ? "Market source: Recent first Real Price"
          : "Market source: Waiting Binance Restore";
  const dismissRouteNote = () => {
    setRouteNote(null);
  };
  const updateConfig = (updater: (previous: GridConfig) => GridConfig) => {
    dismissRouteNote();
    setConfig(updater);
  };

  const resetToPresetDefaults = () => {
    const preset = getPreset(config.symbol);
    const nextConfig = createConfigFromPreset(preset, marketState.currentPrice);
    setIsRunning(false);
    setSelectedPresetSymbol(preset.symbol);
    setConfig(nextConfig);
    setRuntime(createRuntimeFromKnownPrice(nextConfig, marketState.currentPrice));
    setSavedAt(null);
    setRouteNote(null);
  };

  const handleReturnToOverview = () => {
    const search = new URLSearchParams({
      source: "execution-page",
      symbol: config.symbol,
      focus: "strategy-router",
      note: `already from Grid Signals Return Overview, keep ${config.symbol} of Grid range Watch context. `
    }).toString();

    navigate({ pathname: "/", search: `?${search}` });
  };

  const handlePresetApply = (preset: GridPreset) => {
    if (isRunning) {
      return;
    }

    dismissRouteNote();
    const nextConfig = createConfigFromPreset(preset, preset.symbol === config.symbol ? marketState.currentPrice : 0);
    setSelectedPresetSymbol(preset.symbol);
    setConfig(nextConfig);
    setRuntime(
      preset.symbol === config.symbol
        ? createRuntimeFromKnownPrice(nextConfig, marketState.currentPrice)
        : createInitialRuntime(preset)
    );
  };

  const handleSymbolChange = (symbol: GridSymbol) => {
    const preset = getPreset(symbol);
    dismissRouteNote();
    setSelectedPresetSymbol(symbol);
    setConfig(createConfigFromPreset(preset));
    setRuntime(createInitialRuntime(preset));
  };

  const resetStrategy = () => {
    setIsRunning(false);
    setRuntime(createRuntimeFromKnownPrice(config, marketState.currentPrice));
  };

  const toggleStrategy = () => {
    if (isRunning) {
      setIsRunning(false);
      return;
    }

    if (startGuardError) {
      return;
    }

    setRuntime((previous) => ({
      ...previous,
      stopReason: null,
      stoppedAt: null,
      lastSignal: "strategy already Start, Current Uses Binance Live Trade drive Grid. ",
      lastSignalTone: "neutral"
    }));
    setIsRunning(true);
  };

  return (
    <section className="page-content crypto-market-theme">
      <div className="hero-panel grid-panel">
        <div>
          <p className="eyebrow">Grid Strategy</p>
          <h3>Ranging market Grid strategy Workbench</h3>
          <p className="hero-copy">
            be in favor of Parameters, Paper trading Practice, Grid Hit, order history, Local snapshot and Range Invalidate Alert; 
            Price Range by Real market data or user Input Calibrate, no more depend on fix Price template. 
          </p>
        </div>
        <div className={`hero-badge signal-hero-badge tone-${readinessTone}`}>
          <span>Grid Readiness</span>
          <strong>{readinessLabel}</strong>
          <small>
            Live score {liveReadinessScore}%  |  {activePreset.symbol}  |  {activePreset.mode}
          </small>
        </div>
      </div>

      <div className="live-status-row">
        <div className={marketStatusClass}>{marketStatusLabel}</div>
        <p className="live-status-copy live-status-copy-grid">
          <span className="live-status-copy-segment live-status-copy-segment-price">
            Current price <strong className="trend-text-emphasis">{formatPrice(runtime.currentPrice, config.symbol)}</strong>
          </span>
          {marketState.change24h !== null ? (
            <span className="live-status-copy-segment">
              24H <strong className={getSignedTrendTextClass(marketState.change24h)}>{formatPercent(marketState.change24h)}</strong>
            </span>
          ) : null}
          <span className="live-status-copy-segment live-status-copy-segment-time">
            Last Price <strong>{formatTime(marketState.lastUpdatedAt ?? runtime.lastTickAt)}</strong>
          </span>
          <span className="live-status-copy-segment live-status-copy-segment-snapshot">
            Strategy snapshot <strong>{savedAt ? formatTime(savedAt) : "Not saved"}</strong>
          </span>
        </p>
        <span className="live-refresh-chip">{marketSourceChip}</span>
      </div>
      <p className="muted grid-market-note">{marketState.statusNote}</p>
      {routeNote ? <p className="grid-runtime-note grid-runtime-neutral">{routeNote}</p> : null}
      <div className="strategy-context-bar">
        <div className="strategy-context-meta">
          <span className="pill">Current focus {config.symbol}</span>
          <p className="strategy-context-copy">
            {routeNote ?? "can return to Overview Continue look over Composite signal, or one key Restore Current symbol of Default Grid presuppose. "}
          </p>
        </div>
        <div className="action-button-row strategy-context-actions">
          <button type="button" className="action-button action-button-ghost" onClick={handleReturnToOverview}>
            Back to overview with context
          </button>
          <button type="button" className="action-button action-button-primary" onClick={resetToPresetDefaults}>
            Restore default grid preset
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          label="Current price"
          value={formatPrice(runtime.currentPrice, config.symbol)}
          detail={
            marketState.change24h !== null
              ? `24H ${formatPercent(marketState.change24h)}  |  ${marketState.connectionState === "live" ? "Live" : "Recent price"}`
              : `${marketState.connectionState === "live" ? "Live" : hasRuntimePrice ? "Recent price" : "Waiting for real price"}Price source`
          }
          trend={marketState.change24h !== null ? (marketState.change24h >= 0 ? "up" : "down") : "neutral"}
        />
        <StatCard
          label="Capital used"
          value={formatCompactUsd(deployedCapital)}
          detail={`Total capital ${formatCompactUsd(totalCapital)}  |  Trigger ${totalExecutions} trade`}
          trend={runtime.openSlots.length > 0 ? "up" : "neutral"}
        />
        <StatCard
          label="Net realized P&L"
          value={formatSignedExactUsd(runtime.realizedPnl)}
          detail={`Gross P&L ${formatSignedExactUsd(runtime.grossRealizedPnl)}  |  Average per cycle ${formatSignedExactUsd(averageCycleNetPnl)}`}
          trend={runtime.realizedPnl >= 0 ? "up" : "down"}
        />
        <StatCard
          label="Unrealized P&L"
          value={formatSignedExactUsd(runtime.floatingPnl)}
          detail={`hold a portfolio of shares ${runtime.openSlots.length} level  |  ${config.autoStopEnabled ? `Stop lower bound ${formatPrice(invalidationPrice, config.symbol)}` : "Auto stop disabled"}`}
          trend={runtime.floatingPnl >= 0 ? "up" : "down"}
        />
        <StatCard
          label="Turnover / Cost"
          value={formatCompactUsd(runtime.turnover)}
          detail={`Fee ${formatUsd(runtime.totalFees)}  |  Slippage ${formatUsd(runtime.totalSlippage)}`}
          trend="neutral"
        />
        <StatCard
          label="Completed cycles"
          value={`${runtime.completedCycles}`}
          detail={`Win rate ${formatPercent(winRate)}  |  victory ${runtime.winCount} / bear ${runtime.lossCount}`}
          trend={runtime.completedCycles === 0 ? "neutral" : winRate >= 50 ? "up" : "down"}
        />
        <StatCard
          label="Cost as share of gross P&L"
          value={runtime.grossRealizedPnl > 0 ? formatPercent((totalCosts / runtime.grossRealizedPnl) * 100) : "--"}
          detail={`Total cost ${formatUsd(totalCosts)}  |  Grid spacing ${formatPrice(gridSpacing, config.symbol)}`}
          trend={
            runtime.grossRealizedPnl <= 0
              ? "neutral"
              : totalCosts / runtime.grossRealizedPnl <= 0.5
                ? "up"
                : "down"
          }
        />
      </div>

      <div className="content-grid two-columns">
        <section className="panel grid-control-panel">
          <SectionHeader
            eyebrow="Config Panel"
            title="Grid parameter configuration"
            description="beforehand Dingbian County in Yulin boundary, Level count and each level Capital, confirm Binance Live Price be ready after again Start paper trading mode. "
          />

          <div className="alert-form-grid grid-config-grid">
            <label>
              Symbol
              <select
                value={config.symbol}
                disabled={isRunning}
                onChange={(event) => {
                  handleSymbolChange(event.target.value as GridSymbol);
                }}
              >
                {gridPresets.map((preset) => (
                  <option key={preset.symbol} value={preset.symbol}>
                    {preset.symbol}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Recommended mode
              <div className="grid-static-field">{activePreset.mode}</div>
            </label>

            <label>
              Low price
              <input
                type="number"
                value={config.lowerPrice}
                disabled={isRunning}
                onChange={(event) => {
                  updateConfig((previous) => ({
                    ...previous,
                    lowerPrice: Number(event.target.value)
                  }));
                }}
              />
            </label>

            <label>
              High price
              <input
                type="number"
                value={config.upperPrice}
                disabled={isRunning}
                onChange={(event) => {
                  updateConfig((previous) => ({
                    ...previous,
                    upperPrice: Number(event.target.value)
                  }));
                }}
              />
            </label>

            <label>
              Grid count
              <div className="grid-slider-field">
                <input
                  type="range"
                  min="5"
                  max="20"
                  value={config.gridCount}
                  disabled={isRunning}
                  onChange={(event) => {
                    updateConfig((previous) => ({
                      ...previous,
                      gridCount: Number(event.target.value)
                    }));
                  }}
                />
                <span>{config.gridCount} level</span>
              </div>
            </label>

            <label>
              Capital per level (USDT)
              <input
                type="number"
                min="10"
                step="10"
                value={config.investPerGrid}
                disabled={isRunning}
                onChange={(event) => {
                  updateConfig((previous) => ({
                    ...previous,
                    investPerGrid: Number(event.target.value)
                  }));
                }}
              />
            </label>

            <label>
              One-way fee (bps)
              <input
                type="number"
                min="0"
                step="0.1"
                value={config.feeRateBps}
                disabled={isRunning}
                onChange={(event) => {
                  updateConfig((previous) => ({
                    ...previous,
                    feeRateBps: Number(event.target.value)
                  }));
                }}
              />
            </label>

            <label>
              Estimated slippage (bps)
              <input
                type="number"
                min="0"
                step="0.1"
                value={config.slippageBps}
                disabled={isRunning}
                onChange={(event) => {
                  updateConfig((previous) => ({
                    ...previous,
                    slippageBps: Number(event.target.value)
                  }));
                }}
              />
            </label>

            <label>
              Auto stop
              <button
                type="button"
                className={`mini-toggle ${config.autoStopEnabled ? "mini-toggle-on" : ""}`}
                disabled={isRunning}
                onClick={() => {
                  updateConfig((previous) => ({
                    ...previous,
                    autoStopEnabled: !previous.autoStopEnabled
                  }));
                }}
              >
                {config.autoStopEnabled ? "Enabled" : "Disabled"}
              </button>
            </label>

            <label>
              Breakout buffer levels
              <input
                type="number"
                min="1"
                max="6"
                step="1"
                value={config.breakoutBufferSteps}
                disabled={isRunning || !config.autoStopEnabled}
                onChange={(event) => {
                  updateConfig((previous) => ({
                    ...previous,
                    breakoutBufferSteps: Number(event.target.value)
                  }));
                }}
              />
            </label>
          </div>

          <div className="metric-grid grid-metric-grid">
            <article className="metric-card">
              <span>Live calibrated range</span>
              <strong>
                {config.lowerPrice > 0 && config.upperPrice > 0
                  ? `${formatPrice(config.lowerPrice, config.symbol)} - ${formatPrice(config.upperPrice, config.symbol)}`
                  : "Waiting for real price"}
              </strong>
              <p>{hasRuntimePrice ? "because of Binance Latest Real Price, can Continue Manual fine tuning. " : activePreset.trigger}</p>
            </article>
            <article className="metric-card">
              <span>Support / Resistance</span>
              <strong>{config.lowerPrice > 0 ? formatPrice(config.lowerPrice, config.symbol) : "Waiting for lower bound"}</strong>
              <p>{config.upperPrice > 0 ? formatPrice(config.upperPrice, config.symbol) : "Waiting for upper bound"}</p>
            </article>
            <article className="metric-card">
              <span>Volatility note</span>
              <strong>template width +/-{(activePreset.defaultRangePercent / 2).toFixed(1)}%</strong>
              <p>{marketState.change24h != null ? `24H ${formatPercent(marketState.change24h)}` : "Waiting Binance 24H Real market data"}</p>
            </article>
          </div>

          <div className="action-button-row grid-action-row">
            <button
              type="button"
              className={isRunning ? "action-button action-button-ghost" : "action-button action-button-primary"}
              disabled={!isRunning && !!startGuardError}
              onClick={toggleStrategy}
            >
              {isRunning ? "⏸ Stop grid" : "🚀 Start grid"}
            </button>
            <button type="button" className="action-button action-button-ghost" onClick={resetStrategy}>
              Reset strategy
            </button>
          </div>

          <div className="alert-chip-banner grid-risk-banner">
            Current Range {formatPrice(config.lowerPrice, config.symbol)} - {formatPrice(config.upperPrice, config.symbol)}  | 
            {config.autoStopEnabled
              ? ` Auto stop upper bound ${formatPrice(upperBreakoutPrice, config.symbol)}  |  Auto stop lower bound ${formatPrice(invalidationPrice, config.symbol)}  |  buffer ${config.breakoutBufferSteps} level`
              : " Auto stop disabled, Breakout range after only keep Alert not Auto stop"}
          </div>
          {startGuardError ? <p className="grid-runtime-note grid-runtime-bearish">{startGuardError}</p> : null}
        </section>

        <section className="panel grid-chart-panel">
          <SectionHeader
            eyebrow="Grid Visualization"
            title="Grid visualization and strategy status"
            description="use simplify SVG express Real Price locus and Grid line, at the same time list each item Price thread Current be in what? Status. "
          />

          <GridRangeChart
            symbol={config.symbol}
            lowerPrice={config.lowerPrice}
            upperPrice={config.upperPrice}
            gridCount={config.gridCount}
            currentPrice={runtime.currentPrice}
            levels={gridLevels}
            openSlots={runtime.openSlots}
            priceTrail={runtime.priceTrail}
            formatPrice={formatPrice}
          />

          <div className="grid-ladder-list">
            {levelStates.map((item) => (
              <article key={`${item.level}-${item.index}`} className={`grid-ladder-item grid-ladder-${item.tone}`}>
                <div>
                  <strong>{formatPrice(item.level, config.symbol)}</strong>
                  <p className="muted">grades in which successful candidates in the imperial examinations were placed {item.index + 1} item Grid line</p>
                </div>
                <span className="pill">{item.state}</span>
              </article>
            ))}
          </div>
        </section>
      </div>

      <div className="content-grid two-columns">
        <section className="panel">
          <SectionHeader
            eyebrow="Pair Ranking"
            title="Candidate symbols and live calibration templates"
            description="no more reveal static Buy Range; Select Symbol after will Waiting Binance Live Price, and press template width Auto generate initial Grid. "
          />

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Data status</th>
                  <th>Recommended mode</th>
                  <th>Calibrate Rule</th>
                  <th>Parameter source</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {gridPresets.map((preset) => (
                  <tr key={preset.symbol}>
                    <td>{preset.symbol}</td>
                    <td>{preset.symbol === config.symbol ? marketStatusLabel : "Connect to Binance after selection"}</td>
                    <td>{preset.mode}</td>
                    <td>Live particle used between an adverb and a verb or adjective +/-{(preset.defaultRangePercent / 2).toFixed(1)}%</td>
                    <td>template parameter + Real Price</td>
                    <td>
                      <button
                        type="button"
                        className="action-button action-button-ghost grid-inline-button"
                        disabled={isRunning}
                        onClick={() => {
                          handlePresetApply(preset);
                        }}
                      >
                        Apply parameters
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel accent-panel">
          <SectionHeader
            eyebrow="Execution Map"
            title="Current deployment structure"
            description="put head barn, increase one's position and Invalidate withdraw shine on to you Current set of Real Price Range. "
          />

          <div className="execution-map">
            <article className="execution-step">
              <span>Step 01</span>
              <strong>head barn boot sector</strong>
              <p>
                Price Pullback to {formatPrice(config.lowerPrice + gridSpacing * 2, config.symbol)} place above when, can beforehand let upper layer two level participate Paper trading. 
              </p>
            </article>
            <article className="execution-step">
              <span>Step 02</span>
              <strong>middle section increase one's position area</strong>
              <p>
                if Continue Pullback to {formatPrice((config.lowerPrice + config.upperPrice) / 2, config.symbol)} region, Grid will nature pursue level repair bill. 
              </p>
            </article>
            <article className="execution-step">
              <span>Step 03</span>
              <strong>Invalidation exit zone</strong>
              <p>
                {config.autoStopEnabled
                  ? `in case Break below ${formatPrice(invalidationPrice, config.symbol)} or Breakout ${formatPrice(upperBreakoutPrice, config.symbol)}, system will Auto stop and Hint again Calibrate Range. `
                  : `Current Auto stop disabled, even if Break below ${formatPrice(invalidationPrice, config.symbol)} or Breakout ${formatPrice(upperBreakoutPrice, config.symbol)} also only will Hint Risk, improbable Auto stop. `}
              </p>
            </article>
          </div>
        </section>
      </div>

      <div className="content-grid two-columns">
        <section className="panel">
          <SectionHeader
            eyebrow="Order History"
            title="Recent executions"
            description="Paper trading mode under will record every time by Real market data Trigger of Grid Hit, convenient Watch whether really at low buy high sell. "
          />

          <div className="grid-history-list">
            {runtime.history.length > 0 ? (
              runtime.history.map((item) => (
                <article key={item.id} className={item.side === "BUY" ? "grid-history-item grid-history-buy" : "grid-history-item grid-history-sell"}>
                  <div>
                    <div className="grid-history-title-row">
                      <strong>{item.side === "BUY" ? "Buy filled" : "Sell take profit"}</strong>
                      <span className="pill">
                        {formatTime(item.timestamp)}  |  {item.source === "live" ? "Live" : "Sim"}
                      </span>
                    </div>
                    <p className="muted">{item.summary}</p>
                  </div>
                  <div className="grid-history-value-block">
                    <strong>{formatPrice(item.price, config.symbol)}</strong>
                    <small>
                      <span>
                        amount {item.quantity.toLocaleString("en-US", { maximumFractionDigits: 6 })}
                        {`  |  Turnover ${formatUsd(item.turnover)}`}
                        {`  |  Fee ${formatUsd(item.fees)}`}
                        {`  |  Slippage ${formatUsd(item.slippage)}`}
                      </span>
                      {item.netPnl !== undefined ? (
                        <span className={getSignedTrendTextClass(item.grossPnl ?? 0)}>
                          {`  |  Gross P&L ${formatSignedExactUsd(item.grossPnl ?? 0)}`}
                        </span>
                      ) : null}
                      {item.netPnl !== undefined ? (
                        <span className={getSignedTrendTextClass(item.netPnl)}>
                          {`  |  Net P&L ${formatSignedExactUsd(item.netPnl)}`}
                        </span>
                      ) : null}
                    </small>
                  </div>
                </article>
              ))
            ) : (
              <div className="grid-empty-state">
                <strong>still No Trade record</strong>
                <p className="muted">Start paper trading after, Real Price Hit Grid line then will at here generate Buy or Sell journal. </p>
              </div>
            )}
          </div>

          <p className={`grid-runtime-note grid-runtime-${runtime.lastSignalTone}`}>Strategy engine: {runtime.lastSignal}</p>
        </section>

        <section className="panel">
          <SectionHeader
            eyebrow="Methods & Guardrails"
            title="Implementation and risk notes"
            description="put Uses premise, Run procedure and actually do Boundary same place reveal come out. "
          />

          <div className="heat-grid grid-method-grid">
            {gridMethodCards.map((item) => (
              <article key={item.id} className={`heat-cell ${item.tone}`}>
                <div>
                  <span>{item.title}</span>
                  <strong>{item.emphasis}</strong>
                </div>
                <p className="muted">{item.description}</p>
              </article>
            ))}
          </div>

          <div className="rule-list grid-checklist-list">
            {gridChecklist.map((item) => (
              <article key={item} className="rule-item">
                <span className="rule-index" />
                <p>{item}</p>
              </article>
            ))}
          </div>

          <div className="rule-list grid-checklist-list">
            {gridBestPractices.map((item) => (
              <article key={item} className="rule-item">
                <span className="rule-index" />
                <p>{item}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
