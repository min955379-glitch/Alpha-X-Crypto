import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  OverviewOrderBookDepthChart,
  OverviewRealtimeCanvas,
  OverviewSignalRadar
} from "../components/charts/OverviewCharts";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard } from "../components/StatCard";
import { useLiveMarketOverview } from "../hooks/useLiveMarketOverview";
import { gridPresets, type GridSymbol } from "../data/gridStrategyData";
import {
  marketSymbolConfigs,
  marketSymbolKeys,
  type MarketDimension,
  type RealtimeCanvasInterval,
  type SignalHistoryItem,
  type Sentiment
} from "../data/marketOverviewData";
import { whaleSymbols, type WhaleSymbol } from "../data/whaleTrackerData";
import { getBaselineOverview } from "../services/binance";
import {
  applyManualContextOverlay,
  type ManualContextMetrics
} from "../services/marketAnalysis";
import {
  appendAlertEvent,
  clearManualContext,
  clearAlertEvents,
  clearReadAlertEvents,
  loadAlertEvents,
  loadManualContext,
  loadAlertRules,
  loadScopedSignalHistory,
  markAlertEventsAsRead,
  removeAlertRule,
  saveAlertRule,
  saveManualContext,
  type StoredAlertEvent,
  type StoredManualContext,
  type StoredAlertRule
} from "../services/persistence";

type DimensionControls = Record<
  string,
  {
    enabled: boolean;
    weight: number;
  }
>;

type AlertDirection = "above" | "below";

type SignalTone = "bullish" | "bearish" | "neutral";
type HistorySignalFilter = "all" | SignalTone;
type HistoryOutcomeFilter = "all" | "resolved" | "pending" | "correct" | "incorrect";
type HistorySymbolScope = "active" | "all";
type HistoryTimeRange = "24h" | "7d" | "all";
type HistoryConfidenceFilter = "all" | "high" | "medium" | "low";
type HistoryPnlFilter = "all" | "gt2" | "0to2" | "neg2to0" | "ltNeg2";
type HistoryMarketPnlFilter = HistoryPnlFilter;
type ManualContextFormState = Omit<StoredManualContext, "symbol" | "updatedAt">;
type ManualContextField = keyof ManualContextFormState;
type OverviewSymbol = keyof typeof marketSymbolConfigs;
type OverviewRouteSeed = {
  symbol: OverviewSymbol;
  note: string | null;
  focus: "strategy-router" | null;
};
type StrategyPlaybook = {
  id: "trend" | "whale" | "grid";
  title: string;
  score: number;
  tone: SignalTone;
  tag: string;
  summary: string;
  setup: string;
  caution: string;
  cta: string;
  to: "/" | "/whale-tracker" | "/grid-signals";
  search: string;
};

const symbolKeys = marketSymbolKeys as OverviewSymbol[];
const MAX_HISTORY_ITEMS = symbolKeys.length * 48;
const HISTORY_RANGE_MS: Record<Exclude<HistoryTimeRange, "all">, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000
};

const sentimentLabelMap: Record<Sentiment, string> = {
  bullish: "Bullish",
  bearish: "Bearish",
  neutral: "Neutral"
};
const whaleSymbolValues = new Set<WhaleSymbol>(whaleSymbols.map((item) => item.symbol));
const gridPresetMap = new Map<GridSymbol, (typeof gridPresets)[number]>(
  gridPresets.map((preset) => [preset.symbol, preset])
);
const overviewSymbolSet = new Set<string>(symbolKeys);

function createEmptyManualContextState(): ManualContextFormState {
  return {
    exchangeReserveChange: "",
    longTermHolderChange: "",
    activeAddressChange: "",
    dxyChange: "",
    equityFuturesChange: "",
    fearGreedIndex: ""
  };
}

function createDimensionControls(dimensions: MarketDimension[]): DimensionControls {
  return dimensions.reduce<DimensionControls>((accumulator, dimension) => {
    accumulator[dimension.id] = {
      enabled: dimension.enabled,
      weight: dimension.weight
    };
    return accumulator;
  }, {});
}

function formatPrice(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return "--";
  }

  const digits = value >= 10000 ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

function formatSignedPercent(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function formatScore(score: number): string {
  return score > 0 ? `+${score}` : `${score}`;
}

function formatUpdatedTime(timestamp: number | null): string {
  if (!timestamp) {
    return "--";
  }

  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour12: false
  });
}

function formatCompactQuantity(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: value >= 100 ? 1 : 2
  }).format(value);
}

function getNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }

  return Notification.permission;
}

async function requestNotificationPermission():
  Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }

  if (Notification.permission !== "default") {
    return Notification.permission;
  }

  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

function getHistorySignalTone(item: { signalTone?: SignalTone; signal: string }): SignalTone {
  if (item.signalTone) {
    return item.signalTone;
  }

  if (item.signal.includes("Buy")) {
    return "bullish";
  }

  if (item.signal.includes("Sell")) {
    return "bearish";
  }

  return "neutral";
}

function getHistoryOutcome(
  item: { outcome?: "correct" | "incorrect" | "warning" | "pending"; accuracy: string }
): "correct" | "incorrect" | "warning" | "pending" {
  if (item.outcome) {
    return item.outcome;
  }

  if (item.accuracy === "✅") {
    return "correct";
  }

  if (item.accuracy === "❌") {
    return "incorrect";
  }

  if (item.accuracy === "🟡" || item.accuracy === "⚪") {
    return "pending";
  }

  return "warning";
}

function getHistoryResolved(item: { resolved?: boolean; after1hPrice: string }): boolean {
  if (typeof item.resolved === "boolean") {
    return item.resolved;
  }

  return item.after1hPrice !== "Pending tracking";
}

function getHistoryPnlValue(item: { pnlValue?: number | null; pnl: string }): number | null {
  if (typeof item.pnlValue === "number") {
    return item.pnlValue;
  }

  const parsed = Number(item.pnl.replace("%", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function getHistoryMarketPnlValue(
  item: {
    marketPnl?: string;
    marketPnlValue?: number | null;
    pnlValue?: number | null;
    pnl: string;
    signalTone?: SignalTone;
    signal: string;
  }
): number | null {
  if (typeof item.marketPnlValue === "number") {
    return item.marketPnlValue;
  }

  if (item.marketPnl) {
    const parsed = Number(item.marketPnl.replace("%", ""));
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  const strategyPnlValue = getHistoryPnlValue(item);
  if (strategyPnlValue == null) {
    return null;
  }

  return getHistorySignalTone(item) === "bearish" ? -strategyPnlValue : strategyPnlValue;
}

function getHistoryMarketPnl(
  item: {
    marketPnl?: string;
    marketPnlValue?: number | null;
    pnlValue?: number | null;
    pnl: string;
    signalTone?: SignalTone;
    signal: string;
  }
): string {
  const marketPnlValue = getHistoryMarketPnlValue(item);

  if (marketPnlValue == null) {
    return item.marketPnl ?? "Pending settlement";
  }

  return formatSignedPercent(marketPnlValue);
}

function getSignedTrendTextClass(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "trend-text-neutral";
  }

  return value >= 0 ? "trend-text-up trend-text-emphasis" : "trend-text-down trend-text-emphasis";
}

function getSignalToneTextClass(tone: SignalTone): string {
  if (tone === "bullish") {
    return "history-signal-bullish";
  }

  if (tone === "bearish") {
    return "history-signal-bearish";
  }

  return "history-signal-neutral";
}

function getHistoryOutcomeTextClass(outcome: "correct" | "incorrect" | "warning" | "pending"): string {
  if (outcome === "correct") {
    return "history-outcome-correct trend-text-emphasis";
  }

  if (outcome === "incorrect") {
    return "history-outcome-incorrect trend-text-emphasis";
  }

  return "history-outcome-pending";
}

function getHistoryConfidence(item: { confidence?: number | null; signal: string }): number | null {
  if (typeof item.confidence === "number") {
    return item.confidence;
  }

  const matchedConfidence = item.signal.match(/\((\d+)%\)/);
  if (matchedConfidence) {
    const parsed = Number(matchedConfidence[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (item.signal.includes("Strong")) {
    return 80;
  }

  if (item.signal.includes("Caution")) {
    return 60;
  }

  if (item.signal.includes("Neutral")) {
    return 35;
  }

  return null;
}

function formatAlertTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString("en-US", {
    hour12: false
  });
}

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function clampScore(value: number): number {
  return Math.round(Math.min(Math.max(value, 0), 99));
}

function isWhaleSymbol(value: string): value is WhaleSymbol {
  return whaleSymbolValues.has(value as WhaleSymbol);
}

function isGridSymbol(value: string): value is GridSymbol {
  return gridPresetMap.has(value as GridSymbol);
}

function parseOverviewRouteSeed(search: string): OverviewRouteSeed | null {
  const params = new URLSearchParams(search);
  if (params.get("source") !== "execution-page") {
    return null;
  }

  const symbolParam = params.get("symbol");
  if (!symbolParam || !overviewSymbolSet.has(symbolParam)) {
    return null;
  }

  return {
    symbol: symbolParam as OverviewSymbol,
    note: params.get("note"),
    focus: params.get("focus") === "strategy-router" ? "strategy-router" : null
  };
}

function getHistorySince(range: HistoryTimeRange): number | undefined {
  if (range === "all") {
    return undefined;
  }

  return Date.now() - HISTORY_RANGE_MS[range];
}

export function OverviewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const routeSeed = useMemo(() => parseOverviewRouteSeed(location.search), [location.search]);
  const strategyRouterRef = useRef<HTMLElement | null>(null);
  const [activeSymbol, setActiveSymbol] = useState<OverviewSymbol>(() => routeSeed?.symbol ?? symbolKeys[0]);
  const [overviewRouteNote, setOverviewRouteNote] = useState<string | null>(() => routeSeed?.note ?? null);
  const [shouldFocusStrategyRouter, setShouldFocusStrategyRouter] = useState(
    () => routeSeed?.focus === "strategy-router"
  );
  const [realtimeCanvasInterval, setRealtimeCanvasInterval] = useState<RealtimeCanvasInterval>("5m");
  const [isStrategyRouterHighlighted, setIsStrategyRouterHighlighted] = useState(false);
  const {
    overview: market,
    connectionState,
    statusNote,
    lastUpdatedAt,
    lastRecomputedAt,
    isRecomputing,
    signalHistory
  } = useLiveMarketOverview(activeSymbol);
  const [dimensionControls, setDimensionControls] = useState<DimensionControls>(() =>
    createDimensionControls(getBaselineOverview(symbolKeys[0]).dimensions)
  );
  const [selectedDimensionId, setSelectedDimensionId] = useState(
    getBaselineOverview(symbolKeys[0]).dimensions[0].id
  );
  const [alertPrice, setAlertPrice] = useState("");
  const [alertDirection, setAlertDirection] = useState<AlertDirection>("above");
  const [actionFeedback, setActionFeedback] = useState(
    "This is a pure front-end implementation: supports copying signals, browser PDF printing, and persists alert configuration to IndexedDB. "
  );
  const [manualContextInputs, setManualContextInputs] = useState<ManualContextFormState>(() =>
    createEmptyManualContextState()
  );
  const [manualContextUpdatedAt, setManualContextUpdatedAt] = useState<number | null>(null);
  const [contextFeedback, setContextFeedback] = useState(
    "leave blank space in a document then Keep Current Live outcome or Neutral baseline; Fill after will immediate revise On-chain / Macro Dimension. "
  );
  const [alertRules, setAlertRules] = useState<StoredAlertRule[]>([]);
  const [alertEvents, setAlertEvents] = useState<StoredAlertEvent[]>([]);
  const [isAlertFormDirty, setIsAlertFormDirty] = useState(false);
  const [persistedHistory, setPersistedHistory] = useState<SignalHistoryItem[]>([]);
  const [historySymbolScope, setHistorySymbolScope] = useState<HistorySymbolScope>("active");
  const [historyTimeRange, setHistoryTimeRange] = useState<HistoryTimeRange>("all");
  const [historySignalFilter, setHistorySignalFilter] = useState<HistorySignalFilter>("all");
  const [historyOutcomeFilter, setHistoryOutcomeFilter] = useState<HistoryOutcomeFilter>("all");
  const [historyConfidenceFilter, setHistoryConfidenceFilter] =
    useState<HistoryConfidenceFilter>("all");
  const [historyMarketPnlFilter, setHistoryMarketPnlFilter] =
    useState<HistoryMarketPnlFilter>("all");
  const [historyPnlFilter, setHistoryPnlFilter] = useState<HistoryPnlFilter>("all");
  const triggeredAlertIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!routeSeed) {
      return;
    }

    setActiveSymbol(routeSeed.symbol);
    setOverviewRouteNote(routeSeed.note);
    setShouldFocusStrategyRouter(routeSeed.focus === "strategy-router");
    setRealtimeCanvasInterval("5m");
    navigate(
      {
        pathname: location.pathname,
        hash: location.hash
      },
      { replace: true }
    );
  }, [location.hash, location.pathname, navigate, routeSeed]);

  useEffect(() => {
    if (!shouldFocusStrategyRouter) {
      return;
    }

    const focusTimer = window.setTimeout(() => {
      const panel = strategyRouterRef.current;
      if (!panel) {
        return;
      }

      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      panel.focus({ preventScroll: true });
      setIsStrategyRouterHighlighted(true);
      setShouldFocusStrategyRouter(false);
    }, 140);
    const highlightTimer = window.setTimeout(() => {
      setIsStrategyRouterHighlighted(false);
    }, 2800);

    return () => {
      window.clearTimeout(focusTimer);
      window.clearTimeout(highlightTimer);
    };
  }, [activeSymbol, shouldFocusStrategyRouter]);

  useEffect(() => {
    const baseOverview = getBaselineOverview(activeSymbol);
    setDimensionControls(createDimensionControls(baseOverview.dimensions));
    setSelectedDimensionId(baseOverview.dimensions[0].id);
    setAlertPrice("");
    setAlertDirection("above");
    setManualContextInputs(createEmptyManualContextState());
    setManualContextUpdatedAt(null);
    setContextFeedback("leave blank space in a document then Keep Current Live outcome or Neutral baseline; Fill after will immediate revise On-chain / Macro Dimension. ");
    setAlertRules([]);
    setAlertEvents([]);
    setIsAlertFormDirty(false);
    setPersistedHistory([]);
    setHistorySymbolScope("active");
    setHistoryTimeRange("all");
    setHistorySignalFilter("all");
    setHistoryOutcomeFilter("all");
    setHistoryConfidenceFilter("all");
    setHistoryMarketPnlFilter("all");
    setHistoryPnlFilter("all");
    setRealtimeCanvasInterval("5m");
    triggeredAlertIdsRef.current = new Set();
    setActionFeedback("already Switch Symbol, Composite signal already press Default weight again calculate. ");
  }, [activeSymbol]);

  useEffect(() => {
    let ignore = false;

    const hydrateAlertState = async () => {
      try {
        const [persistedRules, persistedEvents] = await Promise.all([
          loadAlertRules(activeSymbol),
          loadAlertEvents(activeSymbol)
        ]);
        if (ignore) {
          return;
        }

        setAlertRules(persistedRules);
        setAlertEvents(persistedEvents);
        if (persistedRules.length > 0) {
          setActionFeedback(`already Load the Symbol of ${persistedRules.length} item Local Alert Rule. `);
        }
      } catch {
        if (ignore) {
          return;
        }
      }
    };

    void hydrateAlertState();

    return () => {
      ignore = true;
    };
  }, [activeSymbol]);

  useEffect(() => {
    let ignore = false;

    const hydrateManualContext = async () => {
      try {
        const storedContext = await loadManualContext(activeSymbol);
        if (ignore || !storedContext) {
          return;
        }

        setManualContextInputs({
          exchangeReserveChange: storedContext.exchangeReserveChange,
          longTermHolderChange: storedContext.longTermHolderChange,
          activeAddressChange: storedContext.activeAddressChange,
          dxyChange: storedContext.dxyChange,
          equityFuturesChange: storedContext.equityFuturesChange,
          fearGreedIndex: storedContext.fearGreedIndex
        });
        setManualContextUpdatedAt(storedContext.updatedAt);
        setContextFeedback("already Load the Symbol of On-chain / Macro Local fill up, can Continue adjust. ");
      } catch {
        if (ignore) {
          return;
        }
      }
    };

    void hydrateManualContext();

    return () => {
      ignore = true;
    };
  }, [activeSymbol]);

  useEffect(() => {
    if (isAlertFormDirty) {
      return;
    }

    const liveAlertPrice = market.defaultAlertPrice > 0 ? String(market.defaultAlertPrice) : "";
    if (liveAlertPrice !== alertPrice) {
      setAlertPrice(liveAlertPrice);
    }
  }, [alertPrice, isAlertFormDirty, market.defaultAlertPrice]);

  const historySince = useMemo(() => getHistorySince(historyTimeRange), [historyTimeRange]);

  useEffect(() => {
    let ignore = false;

    const hydrateHistoryState = async () => {
      try {
        const scopedSymbol = historySymbolScope === "active" ? activeSymbol : undefined;
        const nextHistory = await loadScopedSignalHistory({
          symbol: scopedSymbol,
          since: historySince,
          limit: MAX_HISTORY_ITEMS
        });

        if (ignore) {
          return;
        }

        setPersistedHistory(nextHistory);
      } catch {
        if (ignore) {
          return;
        }

        setPersistedHistory([]);
      }
    };

    void hydrateHistoryState();

    return () => {
      ignore = true;
    };
  }, [activeSymbol, historySince, historySymbolScope, signalHistory]);

  const manualContextMetrics = useMemo<ManualContextMetrics>(
    () => ({
      exchangeReserveChange: parseOptionalNumber(manualContextInputs.exchangeReserveChange),
      longTermHolderChange: parseOptionalNumber(manualContextInputs.longTermHolderChange),
      activeAddressChange: parseOptionalNumber(manualContextInputs.activeAddressChange),
      dxyChange: parseOptionalNumber(manualContextInputs.dxyChange),
      equityFuturesChange: parseOptionalNumber(manualContextInputs.equityFuturesChange),
      fearGreedIndex: parseOptionalNumber(manualContextInputs.fearGreedIndex)
    }),
    [manualContextInputs]
  );

  const displayMarket = useMemo(
    () => applyManualContextOverlay(market, manualContextMetrics),
    [manualContextMetrics, market]
  );

  const filledManualContextCount = useMemo(
    () => Object.values(manualContextInputs).filter((value) => value.trim().length > 0).length,
    [manualContextInputs]
  );

  const dimensions = useMemo(
    () =>
      displayMarket.dimensions.map((dimension) => ({
        ...dimension,
        enabled: dimensionControls[dimension.id]?.enabled ?? dimension.enabled,
        weight: dimensionControls[dimension.id]?.weight ?? dimension.weight
      })),
    [dimensionControls, displayMarket.dimensions]
  );

  const activeDimensions = useMemo(
    () => dimensions.filter((dimension) => dimension.enabled),
    [dimensions]
  );

  const selectedDimension =
    dimensions.find((dimension) => dimension.id === selectedDimensionId) ?? dimensions[0];
  const onChainDimension =
    dimensions.find((dimension) => dimension.id === "on-chain") ?? selectedDimension;
  const macroDimension =
    dimensions.find((dimension) => dimension.id === "macro") ?? selectedDimension;

  const bullishScore = activeDimensions.reduce(
    (sum, dimension) => sum + Math.max(dimension.score, 0) * dimension.weight,
    0
  );
  const bearishScore = activeDimensions.reduce(
    (sum, dimension) => sum + Math.max(-dimension.score, 0) * dimension.weight,
    0
  );
  const scaleBase =
    activeDimensions.reduce((sum, dimension) => sum + dimension.weight * 10, 0) || 1;
  const bullishCount = activeDimensions.filter((dimension) => dimension.score > 1).length;
  const bearishCount = activeDimensions.filter((dimension) => dimension.score < -1).length;
  const neutralCount = Math.max(activeDimensions.length - bullishCount - bearishCount, 0);
  const buyStrength = bullishScore / scaleBase;
  const sellStrength = bearishScore / scaleBase;
  const neutralStrength = activeDimensions.length
    ? neutralCount / activeDimensions.length
    : 0;
  const compositeBias = Math.round(((bullishScore - bearishScore) / scaleBase) * 100);
  const confidence = Math.round(Math.max(buyStrength, sellStrength) * 100);

  const signalState = useMemo(() => {
    let label = "Neutral wait";
    let tone: SignalTone = "neutral";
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
      position,
      stopLoss
    };
  }, [buyStrength, sellStrength]);

  const reportText = useMemo(() => {
    const timestamp = new Date().toLocaleString("en-US", {
      hour12: false
    });
    const hasUsableMarketSnapshot = displayMarket.price > 0;
    const dataSourceLabel =
      connectionState === "live"
        ? "Binance Live"
        : connectionState === "connecting"
          ? "Connecting"
          : hasUsableMarketSnapshot
            ? "Local snapshot"
            : "Neutral baseline";

    return [
      `[Alpha X Crypto Signal Report]${timestamp}`,
      `Symbol: ${displayMarket.symbol} Current price: ${formatPrice(displayMarket.price)}`,
      `Composite signal: ${signalState.label} | Confidence: ${confidence}%`,
      `Data source: ${dataSourceLabel}`,
      `Composite bias: ${compositeBias >= 0 ? `Bulls ${compositeBias}` : `Bears ${Math.abs(compositeBias)}`}`,
      `Suggested position: ${signalState.position} | stop-loss: ${signalState.stopLoss}`,
      "Main reasons:",
      ...displayMarket.reportHighlights.map((item, index) => `${index + 1}. ${item}`),
      `Risk note: ${displayMarket.riskNote}`,
      `Alert condition: Price${alertDirection === "above" ? "Break above" : "Break below"} ${formatPrice(Number(alertPrice) || displayMarket.defaultAlertPrice)}`
    ].join("\n");
  }, [alertDirection, alertPrice, compositeBias, confidence, connectionState, displayMarket, signalState]);
  const hasUsableMarketSnapshot = displayMarket.price > 0;
  const fallbackSourceLabel = hasUsableMarketSnapshot ? "Local snapshot" : "Neutral baseline";

  const unreadAlertCount = useMemo(
    () => alertEvents.filter((event) => !event.readAt).length,
    [alertEvents]
  );
  const readAlertCount = useMemo(
    () => alertEvents.filter((event) => Boolean(event.readAt)).length,
    [alertEvents]
  );
  const displayedHistory = useMemo(() => {
    return persistedHistory;
  }, [persistedHistory]);
  const filteredHistory = useMemo(
    () =>
      displayedHistory.filter((item) => {
        const matchesSignal =
          historySignalFilter === "all" || getHistorySignalTone(item) === historySignalFilter;
        const outcome = getHistoryOutcome(item);
        const isResolved = getHistoryResolved(item);
        const confidenceValue = getHistoryConfidence(item);
        const marketPnlValue = getHistoryMarketPnlValue(item);
        const pnlValue = getHistoryPnlValue(item);
        const matchesOutcome =
          historyOutcomeFilter === "all" ||
          (historyOutcomeFilter === "resolved" && isResolved) ||
          (historyOutcomeFilter === "pending" && !isResolved) ||
          (historyOutcomeFilter === "correct" && outcome === "correct") ||
          (historyOutcomeFilter === "incorrect" && outcome === "incorrect");
        const matchesConfidence =
          historyConfidenceFilter === "all" ||
          (confidenceValue != null &&
            ((historyConfidenceFilter === "high" && confidenceValue >= 70) ||
              (historyConfidenceFilter === "medium" &&
                confidenceValue >= 40 &&
                confidenceValue < 70) ||
              (historyConfidenceFilter === "low" && confidenceValue < 40)));
        const matchesMarketPnl =
          historyMarketPnlFilter === "all" ||
          (marketPnlValue != null &&
            ((historyMarketPnlFilter === "gt2" && marketPnlValue >= 2) ||
              (historyMarketPnlFilter === "0to2" &&
                marketPnlValue >= 0 &&
                marketPnlValue < 2) ||
              (historyMarketPnlFilter === "neg2to0" &&
                marketPnlValue > -2 &&
                marketPnlValue < 0) ||
              (historyMarketPnlFilter === "ltNeg2" && marketPnlValue <= -2)));
        const matchesPnl =
          historyPnlFilter === "all" ||
          (pnlValue != null &&
            ((historyPnlFilter === "gt2" && pnlValue >= 2) ||
              (historyPnlFilter === "0to2" && pnlValue >= 0 && pnlValue < 2) ||
              (historyPnlFilter === "neg2to0" && pnlValue > -2 && pnlValue < 0) ||
              (historyPnlFilter === "ltNeg2" && pnlValue <= -2)));

        return (
          matchesSignal &&
          matchesOutcome &&
          matchesConfidence &&
          matchesMarketPnl &&
          matchesPnl
        );
      }),
    [
      displayedHistory,
      historyConfidenceFilter,
      historyMarketPnlFilter,
      historyOutcomeFilter,
      historyPnlFilter,
      historySignalFilter
    ]
  );
  const historyStats = useMemo(() => {
    const resolvedItems = filteredHistory.filter((item) => getHistoryResolved(item));
    const correctCount = resolvedItems.filter((item) => getHistoryOutcome(item) === "correct").length;
    const incorrectCount = resolvedItems.filter((item) => getHistoryOutcome(item) === "incorrect").length;
    const avgMarketPnl =
      resolvedItems.reduce((sum, item) => sum + (getHistoryMarketPnlValue(item) ?? 0), 0) /
      Math.max(resolvedItems.length, 1);
    const avgPnl =
      resolvedItems.reduce((sum, item) => sum + (getHistoryPnlValue(item) ?? 0), 0) /
      Math.max(resolvedItems.length, 1);

    return {
      total: filteredHistory.length,
      resolved: resolvedItems.length,
      winRate: resolvedItems.length > 0 ? Math.round((correctCount / resolvedItems.length) * 100) : 0,
      avgMarketPnl,
      avgPnl,
      correctCount,
      incorrectCount
    };
  }, [filteredHistory]);
  const activeRealtimeCanvas =
    displayMarket.realtimeCanvas?.intervals[realtimeCanvasInterval] ??
    displayMarket.realtimeCanvas?.intervals[displayMarket.realtimeCanvas?.defaultInterval ?? "5m"] ??
    null;
  const volatilityRangePercent = useMemo(() => {
    if (activeRealtimeCanvas) {
      return activeRealtimeCanvas.volatilityPercent;
    }

    const high = Math.max(...displayMarket.sparkline);
    const low = Math.min(...displayMarket.sparkline);
    return ((high - low) / Math.max(displayMarket.price, 1)) * 100;
  }, [activeRealtimeCanvas, displayMarket.price, displayMarket.sparkline]);
  const orderBookImbalance = displayMarket.orderBookDepth?.imbalance ?? 0;
  const radarSummary = useMemo(() => {
    const enabledDimensions = dimensions.filter((dimension) => dimension.enabled);
    const strongestBull =
      enabledDimensions
        .filter((dimension) => dimension.score > 0)
        .sort((left, right) => right.score - left.score)[0] ?? null;
    const strongestBear =
      enabledDimensions
        .filter((dimension) => dimension.score < 0)
        .sort((left, right) => left.score - right.score)[0] ?? null;

    return {
      enabledCount: enabledDimensions.length,
      totalCount: dimensions.length,
      strongestBull,
      strongestBear
    };
  }, [dimensions]);
  const orderBookDimension =
    dimensions.find((dimension) => dimension.id === "order-book") ?? selectedDimension;
  const moneyFlowDimension =
    dimensions.find((dimension) => dimension.id === "money-flow") ?? selectedDimension;
  const volatilityDimension =
    dimensions.find((dimension) => dimension.id === "volatility") ?? selectedDimension;
  const strategyPlaybooks = useMemo<StrategyPlaybook[]>(() => {
    const directionalTone: SignalTone =
      compositeBias >= 18 ? "bullish" : compositeBias <= -18 ? "bearish" : "neutral";
    const whaleTone: SignalTone =
      moneyFlowDimension.sentiment === "bullish" || moneyFlowDimension.sentiment === "bearish"
        ? moneyFlowDimension.sentiment
        : onChainDimension.sentiment;
    const routeSymbol = displayMarket.symbol;
    const whaleRouteSymbol = isWhaleSymbol(routeSymbol) ? routeSymbol : "BTCUSDT";
    const gridRouteSymbol = isGridSymbol(routeSymbol) ? routeSymbol : gridPresets[0].symbol;
    const gridPreset = gridPresetMap.get(gridRouteSymbol) ?? gridPresets[0];
    const templateHalfRangeRatio = gridPreset.defaultRangePercent / 200;
    const rangePaddingRatio = Math.max(volatilityRangePercent / 100 / 3, 0.006);
    const gridLowerPrice = Number(
      (displayMarket.price * (1 - templateHalfRangeRatio - rangePaddingRatio)).toFixed(
        gridRouteSymbol === "BNBUSDT" ? 2 : 2
      )
    );
    const gridUpperPrice = Number(
      (displayMarket.price * (1 + templateHalfRangeRatio + rangePaddingRatio)).toFixed(
        gridRouteSymbol === "BNBUSDT" ? 2 : 2
      )
    );
    const trendScore = clampScore(
      Math.abs(compositeBias) * 0.58 +
        confidence * 0.34 +
        Math.abs(displayMarket.change24h) * 6 +
        Math.abs(orderBookImbalance) * 38 +
        Math.max(Math.abs(volatilityDimension.score) - 3, 0) * 4.5
    );
    const whaleScore = clampScore(
      confidence * 0.18 +
        Math.max(
          Math.abs(moneyFlowDimension.score),
          Math.abs(onChainDimension.score),
          Math.abs(orderBookDimension.score)
        ) *
          5.4 +
        Math.abs(orderBookImbalance) * 24 +
        Math.abs(displayMarket.change24h) * 6 +
        (Math.abs(moneyFlowDimension.score) >= 6 && Math.abs(orderBookDimension.score) >= 5 ? 6 : 0) +
        (Math.abs(onChainDimension.score) >= 5 ? 4 : 0)
    );
    const gridScore = clampScore(
      76 -
        Math.abs(compositeBias) * 0.36 -
        Math.abs(displayMarket.change24h) * 9 -
        Math.abs(orderBookImbalance) * 72 +
        neutralStrength * 26 +
        (historyStats.winRate >= 55 ? 8 : 0) -
        Math.max(Math.abs(volatilityDimension.score) - 5, 0) * 3.8
    );
    const whaleWindow: 3 | 10 = whaleScore >= 80 ? 3 : 10;
    const whaleMinTradeValue = whaleScore >= 82 ? 1000000 : 500000;
    const whaleConfidenceFilter = whaleScore >= 88 ? "High" : "Medium-high";
    const whaleAggressiveOnly = whaleTone !== "bearish";
    const whaleSearch = new URLSearchParams({
      source: "strategy-router",
      symbol: whaleRouteSymbol,
      window: String(whaleWindow),
      minTradeValue: String(whaleMinTradeValue),
      confidence: whaleConfidenceFilter,
      aggressiveOnly: whaleAggressiveOnly ? "1" : "0",
      note: `already from Composite signal board band enter ${whaleRouteSymbol} of see bill Track parameter. `
    }).toString();
    const gridSearch = new URLSearchParams({
      source: "strategy-router",
      symbol: gridRouteSymbol,
      lowerPrice: String(gridLowerPrice),
      upperPrice: String(gridUpperPrice),
      gridCount: String(gridPreset.gridCount),
      investPerGrid: String(gridPreset.investPerGrid),
      currentPrice: displayMarket.price.toFixed(2),
      note: `already from Composite signal board because of Binance Current price generate ${gridRouteSymbol} Grid range. `
    }).toString();

    const playbooks: StrategyPlaybook[] = [
      {
        id: "trend",
        title: "Trend follow / direction barn",
        score: trendScore,
        tone: directionalTone,
        tag: trendScore >= 70 ? "Trend impel" : trendScore >= 55 ? "Try" : "Not a priority",
        summary:
          directionalTone === "bullish"
            ? "Composite bias clear station at Bulls one lean on one side, Suitable put owner energy put at Breakout after of take advantage impel. "
            : directionalTone === "bearish"
              ? "Bears Resistance and Order book imbalance at enlarge, directionality deal priority level Above Range deal. "
              : "Current direction signal still not enough concentrate, Trend bill only Suitable light barn trial and error. ",
        setup:
          directionalTone === "bearish"
            ? "Waiting Rebound bear used in | after do sth in batches or groups lower barn or make hedging"
            : "Waiting put capacity Breakout after take advantage follow, Position use Confidence increase by degrees",
        caution: `that very day Volatility ${volatilityRangePercent.toFixed(2)}%  |  borrow Breakout when need return to Composite signal board reconsider`,
        cta: "Back to overview for direction",
        to: "/",
        search: ""
      },
      {
        id: "whale",
        title: "whale follow / incident drive",
        score: whaleScore,
        tone: whaleTone,
        tag: whaleScore >= 70 ? "Large trades first" : whaleScore >= 55 ? "Worth watching" : "Watch only",
        summary:
          "at or in the very same Money flow, On-chain and Order book at the same time enlarge when, short when Large-order drivers of deal priority level will clear Above common Trend Judgment. ",
        setup: "Prefer watch attentively Taker trade, Order book hang wall and address transfer whether Continue Confluence",
        caution: `Money flow score ${formatScore(moneyFlowDimension.score)}  |  On-chain grade ${formatScore(onChainDimension.score)}`,
        cta: "Go to Whale Tracker",
        to: "/whale-tracker",
        search: `?${whaleSearch}`
      },
      {
        id: "grid",
        title: "Grid vibrate / average value return to",
        score: gridScore,
        tone: gridScore >= 62 ? "neutral" : "bearish",
        tag: gridScore >= 70 ? "most Suitable Grid" : gridScore >= 55 ? "Small position acceptable" : "Enable cautiously",
        summary:
          gridScore >= 60
            ? "Current more resemble Range vibrate, Grid strategy have condition Through repeatedly eat curve remove and Rebound obtain Stable Return. "
            : "directionality or fluctuation bias strong, Grid more easy sheet suffix of a noun of locality Market repeatedly penetrate. ",
        setup: "Keep Range Boundary stick close to Support/Resistance, and control each level Capital expose",
        caution: `Order book imbalance ${(orderBookImbalance * 100).toFixed(1)}%  |  Win rate ${historyStats.winRate}%`,
        cta: "Go to Grid Signals",
        to: "/grid-signals",
        search: `?${gridSearch}`
      }
    ];

    return playbooks.sort((left, right) => right.score - left.score);
  }, [
    compositeBias,
    confidence,
    displayMarket.change24h,
    historyStats.winRate,
    moneyFlowDimension.score,
    moneyFlowDimension.sentiment,
    neutralStrength,
    onChainDimension.score,
    onChainDimension.sentiment,
    orderBookDimension.score,
    orderBookImbalance,
    volatilityDimension.score,
    volatilityRangePercent
  ]);
  const leadStrategy = strategyPlaybooks[0];
  const leadStrategyReady = leadStrategy.score >= 55;
  const activeAlertRules = useMemo(
    () => alertRules.filter((rule) => rule.armed),
    [alertRules]
  );

  function updateWeight(id: string, nextWeight: number) {
    setDimensionControls((current) => ({
      ...current,
      [id]: {
        ...current[id],
        weight: nextWeight
      }
    }));
  }

  function toggleDimension(id: string) {
    setDimensionControls((current) => {
      const enabledCount = Object.values(current).filter((item) => item.enabled).length;
      const target = current[id];

      if (target.enabled && enabledCount === 1) {
        setActionFeedback("At least keep a Enabled dimensions, talent Continue calculate Composite signal. ");
        return current;
      }

      return {
        ...current,
        [id]: {
          ...target,
          enabled: !target.enabled
        }
      };
    });
  }

  function handleManualContextInputChange(field: ManualContextField, value: string) {
    setManualContextInputs((current) => ({
      ...current,
      [field]: value
    }));
    setContextFeedback("already press Current Input immediate Recalculate On-chain / Macro Dimension, Click Save after will Write IndexedDB. ");
  }

  async function handleSaveManualContext() {
    const updatedAt = Date.now();

    try {
      if (filledManualContextCount > 0) {
        const payload: StoredManualContext = {
          symbol: activeSymbol,
          ...manualContextInputs,
          updatedAt
        };
        await saveManualContext(payload);
        setManualContextUpdatedAt(updatedAt);
        setContextFeedback(`already Save ${filledManualContextCount} Manual fill up field, Refresh Page after still will keep. `);
      } else {
        await clearManualContext(activeSymbol);
        setManualContextUpdatedAt(null);
        setContextFeedback("Current No Fill field, already synchronous Clear Local context. ");
      }
    } catch {
      setContextFeedback("On-chain / Macro Manual fill up Save Failed, root wheel Input still keep at Current Page. ");
    }
  }

  async function handleResetManualContext() {
    setManualContextInputs(createEmptyManualContextState());
    setManualContextUpdatedAt(null);

    try {
      await clearManualContext(activeSymbol);
      setContextFeedback("already Clear the Symbol of On-chain / Macro Manual fill up, Dimension Restore for Current Live outcome or Neutral baseline. ");
    } catch {
      setContextFeedback("Local Manual fill up Clear Failed, but Current Page already beforehand Restore to Current Live outcome or Neutral baseline. ");
    }
  }

  async function handleCopySignal() {
    try {
      await navigator.clipboard.writeText(reportText);
      setActionFeedback("already Copy Composite signal inform, can direct hair to group or stick to replay the game file. ");
    } catch {
      setActionFeedback("Copy Failed, Current Environment might be unable to endure hold clipboard Write. ask Manual Copy right side inform Preview. ");
    }
  }

  function handleExportReport() {
    window.print();
    setActionFeedback("already Trigger Browser Print board for making noodles or kneading bread dough, can direct Save As PDF. follow-up can receive special Export type. ");
  }

  async function handleSetAlert() {
    const nextPrice = Number(alertPrice);

    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setActionFeedback("ask Input effective of Alert price. ");
      return;
    }

    if (alertDirection === "above" && market.price >= nextPrice) {
      setActionFeedback("Current price already Above Alert Threshold, ask set up more high of Price breaks above Alert. ");
      return;
    }

    if (alertDirection === "below" && market.price <= nextPrice) {
      setActionFeedback("Current price already Below Alert Threshold, ask set up more low of Price breaks below Alert. ");
      return;
    }

    const notificationPermission = await requestNotificationPermission();
    const nextRule: StoredAlertRule = {
      id: `${market.symbol}-${Date.now()}`,
      symbol: market.symbol,
      price: alertPrice,
      direction: alertDirection,
      armed: true,
      updatedAt: Date.now()
    };

    triggeredAlertIdsRef.current.delete(nextRule.id);
    void saveAlertRule(nextRule);
    setAlertRules((current) =>
      [nextRule, ...current].sort((left, right) => right.updatedAt - left.updatedAt)
    );
    setIsAlertFormDirty(false);

    const baseMessage = `${market.symbol} already Set price alert: ${
      alertDirection === "above" ? "Break above" : "Break below"
    } ${formatPrice(nextPrice)}`;

    if (notificationPermission === "granted") {
      setActionFeedback(`${baseMessage}, Hit after will eject Browser notification. `);
      return;
    }

    if (notificationPermission === "denied") {
      setActionFeedback(`${baseMessage}, but Browser notification permission is not enabled, Current only will Save at Local. `);
      return;
    }

    if (notificationPermission === "unsupported") {
      setActionFeedback(`${baseMessage}, Current Browser Environment be unable to endure hold system notify, already Save at Local. `);
      return;
    }

    setActionFeedback(`${baseMessage}, if in a little while permit notify Permission, desire Auto eject Browser Alert. `);
  }

  function handleRemoveAlertRule(ruleId: string) {
    setAlertRules((current) => current.filter((rule) => rule.id !== ruleId));
    triggeredAlertIdsRef.current.delete(ruleId);
    void removeAlertRule(ruleId);
    setActionFeedback("already Delete this item Price Alert Rule. ");
  }

  async function handleMarkAlertEventRead(eventId: string) {
    const targetEvent = alertEvents.find((event) => event.id === eventId);

    if (!targetEvent || targetEvent.readAt) {
      return;
    }

    const readAt = Date.now();
    const currentSymbol = activeSymbol;
    setAlertEvents((current) =>
      current.map((event) => (event.id === eventId ? { ...event, readAt } : event))
    );

    try {
      await markAlertEventsAsRead(currentSymbol, [eventId], readAt);
      setActionFeedback("already desire the item Alert log sign for Read. ");
    } catch {
      const restoredEvents = await loadAlertEvents(currentSymbol);
      setAlertEvents(restoredEvents);
      setActionFeedback("Alert log Read Status Save Failed, already roll back Local show. ");
    }
  }

  async function handleMarkAllAlertEventsRead() {
    if (unreadAlertCount === 0) {
      setActionFeedback("Current No Unread Alert log. ");
      return;
    }

    const readAt = Date.now();
    const currentSymbol = activeSymbol;
    setAlertEvents((current) => current.map((event) => ({ ...event, readAt: event.readAt ?? readAt })));

    try {
      const updatedCount = await markAlertEventsAsRead(currentSymbol, undefined, readAt);
      setActionFeedback(`already desire ${updatedCount} item Alert log sign for Read. `);
    } catch {
      const restoredEvents = await loadAlertEvents(currentSymbol);
      setAlertEvents(restoredEvents);
      setActionFeedback("batch Update Alert log Failed, already Restore first Status. ");
    }
  }

  async function handleClearAlertEvents() {
    if (alertEvents.length === 0) {
      setActionFeedback("Current No can Clear of Alert log. ");
      return;
    }

    const previousEvents = alertEvents;
    const currentSymbol = activeSymbol;
    setAlertEvents([]);

    try {
      const clearedCount = await clearAlertEvents(currentSymbol);
      setActionFeedback(`already Clear ${clearedCount} item Alert Trigger journal. `);
    } catch {
      setAlertEvents(previousEvents);
      setActionFeedback("Alert log Clear Failed, already Restore first tabulate. ");
    }
  }

  async function handleClearReadAlertEvents() {
    if (readAlertCount === 0) {
      setActionFeedback("Current No Read Alert log can clear up. ");
      return;
    }

    const previousEvents = alertEvents;
    const currentSymbol = activeSymbol;
    setAlertEvents((current) => current.filter((event) => !event.readAt));

    try {
      const clearedCount = await clearReadAlertEvents(currentSymbol);
      setActionFeedback(`already Clear ${clearedCount} item Read Alert log, Unread record already keep. `);
    } catch {
      setAlertEvents(previousEvents);
      setActionFeedback("Clear Read Alert log Failed, already Restore first tabulate. ");
    }
  }

  useEffect(() => {
    const triggeredRules = alertRules.filter((rule) => {
      if (!rule.armed || triggeredAlertIdsRef.current.has(rule.id)) {
        return false;
      }

      const targetPrice = Number(rule.price);
      if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
        return false;
      }

      return rule.direction === "above" ? market.price >= targetPrice : market.price <= targetPrice;
    });

    if (triggeredRules.length === 0) {
      return;
    }

    const triggeredRuleIds = new Set(triggeredRules.map((rule) => rule.id));
    const triggeredAt = Date.now();
    triggeredRules.forEach((rule) => triggeredAlertIdsRef.current.add(rule.id));

    const updatedRules = alertRules.map((rule) =>
      triggeredRuleIds.has(rule.id)
        ? {
            ...rule,
            armed: false,
            updatedAt: triggeredAt
          }
        : rule
    );
    const nextEvents = triggeredRules.map<StoredAlertEvent>((rule) => ({
      id: `${rule.id}-${triggeredAt}`,
      ruleId: rule.id,
      symbol: rule.symbol,
      price: rule.price,
      direction: rule.direction,
      triggeredPrice: market.price,
      triggeredAt,
      readAt: null
    }));

    setAlertRules(updatedRules.sort((left, right) => right.updatedAt - left.updatedAt));
    setAlertEvents((current) => [...nextEvents, ...current].slice(0, 8));

    void Promise.all([
      ...updatedRules
        .filter((rule) => triggeredRuleIds.has(rule.id))
        .map((rule) => saveAlertRule(rule)),
      ...nextEvents.map((event) => appendAlertEvent(event))
    ]);

    const latestTriggeredRule = triggeredRules[0];
    const latestTargetPrice = Number(latestTriggeredRule.price);
    const triggerMessage = `${latestTriggeredRule.symbol} ${
      latestTriggeredRule.direction === "above" ? "Broken above" : "Broken below"
    } ${formatPrice(latestTargetPrice)}, Current price ${formatPrice(market.price)}. `;

    setActionFeedback(
      triggeredRules.length === 1
        ? `Price Alert already Trigger: ${triggerMessage}`
        : `${triggeredRules.length} item Price Alert already Trigger, Latest one item: ${triggerMessage}`
    );

    if (getNotificationPermission() === "granted") {
      triggeredRules.forEach((rule) => {
        new Notification("Alpha X Crypto Price Alert", {
          body: `${rule.symbol} ${rule.direction === "above" ? "Broken above" : "Broken below"} ${formatPrice(
            Number(rule.price)
          )}, Current price ${formatPrice(market.price)}. `,
          tag: `alpha-x-crypto-alert-${rule.id}`
        });
      });
    }
  }, [alertRules, market.price]);

  return (
    <section className="page-content overview-page crypto-market-theme">
      <div className="hero-panel overview-hero-panel">
        <div>

          <div className="symbol-switch" role="tablist" aria-label="Switch symbol">
            {symbolKeys.map((symbol) => {
              const item = marketSymbolConfigs[symbol];
              return (
                <button
                  key={symbol}
                  type="button"
                  className={symbol === activeSymbol ? "symbol-chip symbol-chip-active" : "symbol-chip"}
                  onClick={() => {
                    setOverviewRouteNote(null);
                    setShouldFocusStrategyRouter(false);
                    setIsStrategyRouterHighlighted(false);
                    setActiveSymbol(symbol);
                  }}
                >
                  <strong>{item.symbol}</strong>
                  <span>{item.displayName}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={`hero-badge signal-hero-badge tone-${signalState.tone}`}>
          <span>Composite Signal</span>
          <strong>{signalState.label}</strong>
          <small>
            Confidence {confidence}%  |  {compositeBias >= 0 ? `Bulls ${compositeBias}` : `Bears ${Math.abs(compositeBias)}`}
          </small>
        </div>
      </div>

      <div className="live-status-row">
        <div
          className={
            connectionState === "live"
              ? "live-status-pill live-status-live"
              : connectionState === "connecting"
                ? "live-status-pill live-status-connecting"
                : "live-status-pill live-status-fallback"
          }
        >
          {connectionState === "live"
            ? "Binance Live"
            : connectionState === "connecting"
              ? "Connecting"
              : fallbackSourceLabel}
        </div>
        <p className="live-status-copy live-status-copy-grid">
          <span className="live-status-copy-segment">{statusNote}</span>
          <span className="live-status-copy-segment live-status-copy-segment-time">
            flow Updated at <strong>{formatUpdatedTime(lastUpdatedAt)}</strong>
          </span>
          <span className="live-status-copy-segment live-status-copy-segment-time">
            Full recalculation <strong>{formatUpdatedTime(lastRecomputedAt)}</strong>
          </span>
        </p>
        {isRecomputing ? <span className="live-refresh-chip">Recalculating dimensions</span> : null}
      </div>
      {overviewRouteNote ? (
        <div className="alert-chip-banner strategy-return-banner">{overviewRouteNote}</div>
      ) : null}

      <div className="stats-grid market-stats-grid">
        <StatCard
          label="Current price"
          value={formatPrice(displayMarket.price)}
          detail={`${displayMarket.displayName} | ${displayMarket.support}`}
          trend={hasUsableMarketSnapshot ? (displayMarket.change24h >= 0 ? "up" : "down") : "neutral"}
        />
        <StatCard
          label="24h change"
          value={hasUsableMarketSnapshot ? formatSignedPercent(displayMarket.change24h) : "--"}
          detail={`Resistance level: ${displayMarket.resistance}`}
          trend={hasUsableMarketSnapshot ? (displayMarket.change24h >= 0 ? "up" : "down") : "neutral"}
        />
        <StatCard
          label="Funding rate"
          value={hasUsableMarketSnapshot ? displayMarket.fundingRate : "--"}
          detail={`Open interest: ${displayMarket.openInterest}`}
          trend={
            hasUsableMarketSnapshot
              ? displayMarket.fundingRate.startsWith("-")
                ? "up"
                : "down"
              : "neutral"
          }
        />
        <StatCard
          label="Long/short ratio"
          value={hasUsableMarketSnapshot ? displayMarket.longShortRatio : "--"}
          detail={`Signal validity: ${displayMarket.validity}`}
          trend={
            hasUsableMarketSnapshot
              ? Number(displayMarket.longShortRatio) < 1
                ? "up"
                : "neutral"
              : "neutral"
          }
        />
      </div>

      <div className="content-grid two-columns overview-primary-grid">
        <section className="panel signal-board-panel">
          <SectionHeader
            eyebrow="Signal Board"
            title="Composite signal board"
            description="according to Enabled dimensions and user weight Live Recalculate, concentrate reveal Current owner signal and Execute trend. "
          />

          <div className={`signal-board tone-${signalState.tone}`}>
            <div className="signal-board-heading">
              <div>
                <p className="eyebrow">Composite Recommendation</p>
                <h4>{signalState.label}</h4>
              </div>
              <div className="confidence-pill">Confidence {confidence}%</div>
            </div>

            <div className="signal-board-meta">
              <div>
                <span>Suggested position</span>
                <strong>{signalState.position}</strong>
              </div>
              <div>
                <span>Stop-loss reference</span>
                <strong>{signalState.stopLoss}</strong>
              </div>
              <div>
                <span>Validity</span>
                <strong>{displayMarket.validity}</strong>
              </div>
            </div>

            <div className="score-bar-list">
              <div className="score-bar-item">
                <div>
                  <span>Bullish dimension share</span>
                  <strong>
                    {bullishCount}/{activeDimensions.length || 1}
                  </strong>
                </div>
                <div className="score-bar-track">
                  <div className="score-bar-fill is-bull" style={{ width: `${buyStrength * 100}%` }} />
                </div>
              </div>

              <div className="score-bar-item">
                <div>
                  <span>Bearish dimension share</span>
                  <strong>
                    {bearishCount}/{activeDimensions.length || 1}
                  </strong>
                </div>
                <div className="score-bar-track">
                  <div className="score-bar-fill is-bear" style={{ width: `${sellStrength * 100}%` }} />
                </div>
              </div>

              <div className="score-bar-item">
                <div>
                  <span>Neutral dimension share</span>
                  <strong>
                    {neutralCount}/{activeDimensions.length || 1}
                  </strong>
                </div>
                <div className="score-bar-track">
                  <div
                    className="score-bar-fill is-neutral"
                    style={{ width: `${neutralStrength * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="signal-warning">⚠️ Risk note: {displayMarket.riskNote}</p>
          </div>
        </section>

        <section className="panel weight-panel">
          <SectionHeader
            eyebrow="Weight Studio"
            title="custom weight and power switch"
            description="be in favor of each Dimension 1-10 weight adjust, and can Manual Enable / Close. "
          />

          <div className="weight-list">
            {dimensions.map((dimension) => (
              <article
                key={dimension.id}
                className={dimension.enabled ? "weight-item" : "weight-item weight-item-disabled"}
              >
                <div className="weight-item-header">
                  <button
                    type="button"
                    className={dimension.enabled ? "mini-toggle mini-toggle-on" : "mini-toggle"}
                    onClick={() => toggleDimension(dimension.id)}
                  >
                    {dimension.enabled ? "Enable" : "Close"}
                  </button>
                  <button
                    type="button"
                    className="weight-link"
                    onClick={() => setSelectedDimensionId(dimension.id)}
                  >
                    {dimension.name}
                  </button>
                  <span className="pill">{dimension.weight}</span>
                </div>

                <input
                  type="range"
                  min="1"
                  max="10"
                  value={dimension.weight}
                  disabled={!dimension.enabled}
                  onChange={(event) => updateWeight(dimension.id, Number(event.target.value))}
                />

                <div className="weight-item-footer">
                  <span className="muted">{dimension.signal}</span>
                  <strong className={`score-mark score-${dimension.sentiment}`}>{formatScore(dimension.score)}</strong>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>

      <div className="content-grid two-columns overview-secondary-grid">
        <section className="panel chart-preview-panel">
          <SectionHeader
            eyebrow="Realtime Canvas"
            title={`${displayMarket.symbol} Live Price and crucial point position`}
            description="use SVG at the same time Absorption Price Preview and Order book Depth diagram, convenient put tendency and Order book Support Resistance same place see. "
          />

          <div className="chart-card chart-card-highlight">
            <OverviewRealtimeCanvas
              canvas={displayMarket.realtimeCanvas}
              depth={displayMarket.orderBookDepth}
              activeInterval={realtimeCanvasInterval}
              onIntervalChange={setRealtimeCanvasInterval}
              currentPrice={displayMarket.price}
              formatPrice={formatPrice}
            />
          </div>

          <OverviewOrderBookDepthChart
            depth={displayMarket.orderBookDepth}
            currentPrice={displayMarket.price}
            formatPrice={formatPrice}
            formatCompactQuantity={formatCompactQuantity}
          />

          <div className="execution-map overview-level-grid">
            <article className="execution-step">
              <span>Support</span>
              <strong>{displayMarket.support}</strong>
              <p className="muted">Pullback Absorption Watch area, Suitable matching Order book and Volume energy Judgment. </p>
            </article>
            <article className="execution-step">
              <span>Resistance</span>
              <strong>{displayMarket.resistance}</strong>
              <p className="muted">if put capacity Breakout, Composite signal organic will go a step further lift ascend. </p>
            </article>
            <article className="execution-step">
              <span>Open Interest</span>
              <strong>{displayMarket.openInterest}</strong>
              <p className="muted">use in Judgment Current Trend whether have add Leverage Capital participate. </p>
            </article>
          </div>
        </section>

        <section className="panel radar-panel-section">
          <SectionHeader
            eyebrow="Radar Map"
            title="Long / Short grade Radar chart"
            description="green representative Bullish support, red representative Bearish pressure, glance make out Dimension scatter. "
          />

          <OverviewSignalRadar dimensions={dimensions} />

          <div className="radar-summary-strip">
            <article className="radar-summary-card">
              <span>Strongest bullish dimension</span>
              <strong>{radarSummary.strongestBull?.shortLabel ?? "No concentrated longs"}</strong>
              <p className="muted">
                {radarSummary.strongestBull
                  ? `${radarSummary.strongestBull.name}  |  ${formatScore(radarSummary.strongestBull.score)}`
                  : "Current No outstanding lead of Long Dimension. "}
              </p>
            </article>
            <article className="radar-summary-card">
              <span>Strongest bearish dimension</span>
              <strong>{radarSummary.strongestBear?.shortLabel ?? "No concentrated shorts"}</strong>
              <p className="muted">
                {radarSummary.strongestBear
                  ? `${radarSummary.strongestBear.name}  |  ${formatScore(radarSummary.strongestBear.score)}`
                  : "Current No outstanding lead of Short Dimension. "}
              </p>
            </article>
            <article className="radar-summary-card">
              <span>Enabled dimensions</span>
              <strong>
                {radarSummary.enabledCount} / {radarSummary.totalCount}
              </strong>
              <p className="muted">Close Dimension improbable calculate enter Current Long / Short radar outline. </p>
            </article>
          </div>

          <div className="highlight-list">
            {displayMarket.reportHighlights.map((highlight) => (
              <article key={highlight} className="highlight-item">
                <span>Core view</span>
                <p>{highlight}</p>
              </article>
            ))}
          </div>
        </section>
      </div>

      <section className="panel dimension-matrix-panel">
        <SectionHeader
          eyebrow="Dimension Matrix"
          title="Ten analysis dimension cards"
          description="Click card equivalent to look over Current noun suffix target first value, explanation sum according to Source. "
        />

        <div className="dimension-grid">
          {dimensions.map((dimension) => (
            <button
              key={dimension.id}
              type="button"
              className={
                dimension.id === selectedDimension.id
                  ? `dimension-card dimension-card-active sentiment-${dimension.sentiment}`
                  : `dimension-card sentiment-${dimension.sentiment}`
              }
              onClick={() => setSelectedDimensionId(dimension.id)}
            >
              <div className="dimension-card-head">
                <span>{dimension.shortLabel}</span>
                <strong>{dimension.name}</strong>
              </div>
              <div className="dimension-card-meta">
                <b className={`score-mark score-${dimension.sentiment}`}>{formatScore(dimension.score)}</b>
                <span className="pill">{dimension.enabled ? `weight ${dimension.weight}` : "Disabled"}</span>
              </div>
              <p>{dimension.summary}</p>
              <small>{dimension.signal}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="content-grid two-columns overview-action-grid">
        <section className="panel drilldown-panel">
          <SectionHeader
            eyebrow="Drilldown"
            title={`${selectedDimension.name} Detailed calculation`}
            description={`${sentimentLabelMap[selectedDimension.sentiment]}  |  ${selectedDimension.signal}`}
          />

          <div className="metric-grid">
            {selectedDimension.details.map((detail) => (
              <article key={detail.label} className="metric-card">
                <span>{detail.label}</span>
                <strong>{detail.value}</strong>
                <p>{detail.insight}</p>
              </article>
            ))}
          </div>

          <div className="detail-note-box">
            <p>{selectedDimension.summary}</p>
            <small>{selectedDimension.note}</small>
          </div>
        </section>

        <section className="panel action-panel">
          <SectionHeader
            eyebrow="Action Bar"
            title="Copy inform, Export PDF, set up Alert"
            description="movement pile on top of one another because of Browser Capability achieve, and persists alert configuration to IndexedDB. "
          />

          <div className="action-button-row">
            <button type="button" className="action-button action-button-primary" onClick={handleCopySignal}>
              Copy signal to clipboard
            </button>
            <button type="button" className="action-button" onClick={handleExportReport}>
              Export analysis report PDF
            </button>
            <button type="button" className="action-button" onClick={handleSetAlert}>
              Set price alert
            </button>
          </div>

          <div className="alert-form-grid">
            <label>
              Alert price
              <input
                type="number"
                min="0"
                value={alertPrice}
                onChange={(event) => {
                  setAlertPrice(event.target.value);
                  setIsAlertFormDirty(true);
                }}
              />
            </label>
            <label>
              Trigger direction
              <select
                value={alertDirection}
                onChange={(event) => {
                  setAlertDirection(event.target.value as AlertDirection);
                  setIsAlertFormDirty(true);
                }}
              >
                <option value="above">Price breaks above</option>
                <option value="below">Price breaks below</option>
              </select>
            </label>
          </div>

          {activeAlertRules.length > 0 ? (
            <div className="alert-chip-banner">
              Current in total there are {activeAlertRules.length} item Monitor hit the target Price Alert
            </div>
          ) : null}

          <div className="alert-rule-list">
            {alertRules.length > 0 ? (
              alertRules.map((rule) => (
                <article key={rule.id} className="alert-rule-item">
                  <div>
                    <strong>
                      {rule.direction === "above" ? "Break above" : "Break below"} {formatPrice(Number(rule.price))}
                    </strong>
                    <p className="muted">
                      {rule.armed ? "Monitor in" : "already Trigger/already stop using"}  |  Updated at {formatAlertTime(rule.updatedAt)}
                    </p>
                  </div>
                  <button type="button" className="action-button action-button-ghost" onClick={() => handleRemoveAlertRule(rule.id)}>
                    Delete
                  </button>
                </article>
              ))
            ) : (
              <p className="muted">Current symbol still No Local Alert Rule, Add after will Persistence to IndexedDB. </p>
            )}
          </div>

          <div className="alert-log-list">
            <div className="alert-log-header">
              <div>
                <h5>Recent Trigger journal</h5>
                <p className="muted">Unread {unreadAlertCount} item</p>
              </div>
              <div className="alert-log-actions">
                <button
                  type="button"
                  className="action-button action-button-ghost"
                  onClick={handleMarkAllAlertEventsRead}
                  disabled={unreadAlertCount === 0}
                >
                  Mark all as read
                </button>
                <button
                  type="button"
                  className="action-button action-button-ghost"
                  onClick={handleClearReadAlertEvents}
                  disabled={readAlertCount === 0}
                >
                  Clear read only
                </button>
                <button
                  type="button"
                  className="action-button action-button-ghost"
                  onClick={handleClearAlertEvents}
                  disabled={alertEvents.length === 0}
                >
                  Clear log
                </button>
              </div>
            </div>
            {alertEvents.length > 0 ? (
              alertEvents.map((event) => (
                <article
                  key={event.id}
                  className={event.readAt ? "alert-log-item" : "alert-log-item alert-log-item-unread"}
                >
                  <div>
                    <div className="alert-log-title-row">
                      <strong>
                        {event.direction === "above" ? "Break above" : "Break below"} {formatPrice(Number(event.price))}
                      </strong>
                      <span
                        className={
                          event.readAt
                            ? "alert-log-badge"
                            : "alert-log-badge alert-log-badge-unread"
                        }
                      >
                        {event.readAt ? "Read" : "Unread"}
                      </span>
                    </div>
                    <p className="muted">
                      Hit price {formatPrice(event.triggeredPrice)}  |  {formatAlertTime(event.triggeredAt)}
                      {event.readAt ? `  |  Read in ${formatAlertTime(event.readAt)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="action-button action-button-ghost"
                    onClick={() => handleMarkAlertEventRead(event.id)}
                    disabled={Boolean(event.readAt)}
                  >
                    {event.readAt ? "Read" : "Mark as read"}
                  </button>
                </article>
              ))
            ) : (
              <p className="muted">Alert Trigger after will at here keep Recent journal. </p>
            )}
          </div>

          <p className="action-feedback">{actionFeedback}</p>
          <pre className="report-preview">{reportText}</pre>
        </section>
      </div>

      <section className="panel context-panel">
        <SectionHeader
          eyebrow="Context Studio"
          title="On-chain / Macro Manual fill up"
          description="be in favor of user replenish On-chain and Macro context: leave blank space in a document when keep Current outcome or Neutral baseline, Fill after immediate revise Dimension Judgment. "
        />

        <div className="context-grid">
          <article className="context-card">
            <div className="context-card-header">
              <div>
                <h4>On-chain data dimension</h4>
                <p className="muted">Suitable Manual input Exchange reserves, long term hold a portfolio of shares and Active address change. </p>
              </div>
              <div className="context-impact">
                <b className={`score-mark score-${onChainDimension.sentiment}`}>
                  {formatScore(onChainDimension.score)}
                </b>
                <span className="pill">{onChainDimension.signal}</span>
              </div>
            </div>

            <div className="context-form-grid">
              <label>
                Exchange reserves change (%)
                <input
                  type="number"
                  step="0.1"
                  placeholder="-1.2"
                  value={manualContextInputs.exchangeReserveChange}
                  onChange={(event) =>
                    handleManualContextInputChange("exchangeReserveChange", event.target.value)
                  }
                />
              </label>
              <label>
                Long-term holder change (%)
                <input
                  type="number"
                  step="0.1"
                  placeholder="+0.8"
                  value={manualContextInputs.longTermHolderChange}
                  onChange={(event) =>
                    handleManualContextInputChange("longTermHolderChange", event.target.value)
                  }
                />
              </label>
              <label>
                Active address change (%)
                <input
                  type="number"
                  step="0.1"
                  placeholder="+4.6"
                  value={manualContextInputs.activeAddressChange}
                  onChange={(event) =>
                    handleManualContextInputChange("activeAddressChange", event.target.value)
                  }
                />
              </label>
            </div>

            <p className="context-card-note">{onChainDimension.summary}</p>
          </article>

          <article className="context-card">
            <div className="context-card-header">
              <div>
                <h4>Macro correlation dimension</h4>
                <p className="muted">Suitable replenish DXY, Equity index futures and Fear and Greed Index wait for outside Reference. </p>
              </div>
              <div className="context-impact">
                <b className={`score-mark score-${macroDimension.sentiment}`}>
                  {formatScore(macroDimension.score)}
                </b>
                <span className="pill">{macroDimension.signal}</span>
              </div>
            </div>

            <div className="context-form-grid">
              <label>
                DXY daily change (%)
                <input
                  type="number"
                  step="0.1"
                  placeholder="-0.4"
                  value={manualContextInputs.dxyChange}
                  onChange={(event) => handleManualContextInputChange("dxyChange", event.target.value)}
                />
              </label>
              <label>
                Equity index futures change (%)
                <input
                  type="number"
                  step="0.1"
                  placeholder="+0.5"
                  value={manualContextInputs.equityFuturesChange}
                  onChange={(event) =>
                    handleManualContextInputChange("equityFuturesChange", event.target.value)
                  }
                />
              </label>
              <label>
                Fear and Greed Index
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  placeholder="32"
                  value={manualContextInputs.fearGreedIndex}
                  onChange={(event) =>
                    handleManualContextInputChange("fearGreedIndex", event.target.value)
                  }
                />
              </label>
            </div>

            <p className="context-card-note">{macroDimension.summary}</p>
          </article>
        </div>

        <div className="context-toolbar">
          <div className="context-toolbar-meta">
            <span className="pill">already Fill {filledManualContextCount} / 6 field</span>
            <span className="muted">
              {manualContextUpdatedAt
                ? `Last Save: ${formatAlertTime(manualContextUpdatedAt)}`
                : "Not saved locally yet"}
            </span>
          </div>

          <div className="action-button-row">
            <button
              type="button"
              className="action-button action-button-primary"
              onClick={handleSaveManualContext}
            >
              Save to IndexedDB
            </button>
            <button
              type="button"
              className="action-button action-button-ghost"
              onClick={handleResetManualContext}
            >
              Clear input
            </button>
          </div>
        </div>

        <p className="action-feedback">{contextFeedback}</p>
      </section>

      <section className="panel">
        <SectionHeader
          eyebrow="Backtest Log"
          title="Signal history and backtest win rate"
          description="Prefer reveal IndexedDB hit the target signal history; at the same time side by side reveal Market change and Strategy P&L, easy to distinguish Short signal show. "
        />

        <div className="stats-grid history-stats-grid">
          <StatCard
            label="filter epilogue diary"
            value={`${historyStats.total}`}
            detail={`Correct ${historyStats.correctCount} / Miss ${historyStats.incorrectCount}`}
            trend="neutral"
          />
          <StatCard
            label="Settled"
            value={`${historyStats.resolved}`}
            detail={`Pending settlement ${Math.max(historyStats.total - historyStats.resolved, 0)}`}
            trend={historyStats.resolved > 0 ? "up" : "neutral"}
          />
          <StatCard
            label="Win rate"
            value={`${historyStats.winRate}%`}
            detail="Based on settled records"
            trend={historyStats.winRate >= 50 ? "up" : "down"}
          />
          <StatCard
            label="Average market change"
            value={`${historyStats.avgMarketPnl >= 0 ? "+" : ""}${historyStats.avgMarketPnl.toFixed(2)}%`}
            detail="Average settled market change"
            trend={historyStats.avgMarketPnl >= 0 ? "up" : "down"}
          />
          <StatCard
            label="Average strategy return"
            value={`${historyStats.avgPnl >= 0 ? "+" : ""}${historyStats.avgPnl.toFixed(2)}%`}
            detail="Average settled strategy return"
            trend={historyStats.avgPnl >= 0 ? "up" : "down"}
          />
        </div>

        <div className="history-filter-row">
          <div className="alert-form-grid history-filter-grid">
            <label>
              Statistics range
              <select
                value={historySymbolScope}
                onChange={(event) => setHistorySymbolScope(event.target.value as HistorySymbolScope)}
              >
                <option value="active">Current symbol</option>
                <option value="all">All symbols</option>
              </select>
            </label>
            <label>
              Time range
              <select
                value={historyTimeRange}
                onChange={(event) => setHistoryTimeRange(event.target.value as HistoryTimeRange)}
              >
                <option value="24h">Last 24 hours</option>
                <option value="7d">Last 7 days</option>
                <option value="all">All records</option>
              </select>
            </label>
            <label>
              Signal direction
              <select
                value={historySignalFilter}
                onChange={(event) => setHistorySignalFilter(event.target.value as HistorySignalFilter)}
              >
                <option value="all">All</option>
                <option value="bullish">Buy signals</option>
                <option value="bearish">Sell signals</option>
                <option value="neutral">Neutral</option>
              </select>
            </label>
            <label>
              recall Status
              <select
                value={historyOutcomeFilter}
                onChange={(event) => setHistoryOutcomeFilter(event.target.value as HistoryOutcomeFilter)}
              >
                <option value="all">All</option>
                <option value="resolved">Settled only</option>
                <option value="pending">Pending only</option>
                <option value="correct">Hits only</option>
                <option value="incorrect">Misses only</option>
              </select>
            </label>
            <label>
              Confidence range
              <select
                value={historyConfidenceFilter}
                onChange={(event) =>
                  setHistoryConfidenceFilter(event.target.value as HistoryConfidenceFilter)
                }
              >
                <option value="all">All</option>
                <option value="high">High confidence (70% or higher)</option>
                <option value="medium">Medium confidence (40-69%)</option>
                <option value="low">Low confidence (under 40%)</option>
              </select>
            </label>
            <label>
              Market change range
              <select
                value={historyMarketPnlFilter}
                onChange={(event) =>
                  setHistoryMarketPnlFilter(event.target.value as HistoryMarketPnlFilter)
                }
              >
                <option value="all">All</option>
                <option value="gt2">+2% or higher</option>
                <option value="0to2">0% ~ +2%</option>
                <option value="neg2to0">-2% ~ 0%</option>
                <option value="ltNeg2">&lt; -2%</option>
              </select>
            </label>
            <label>
              Strategy P&L range
              <select
                value={historyPnlFilter}
                onChange={(event) => setHistoryPnlFilter(event.target.value as HistoryPnlFilter)}
              >
                <option value="all">All</option>
                <option value="gt2">+2% or higher</option>
                <option value="0to2">0% ~ +2%</option>
                <option value="neg2to0">-2% ~ 0%</option>
                <option value="ltNeg2">&lt; -2%</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            className="action-button action-button-ghost"
            onClick={() => {
              setHistorySymbolScope("active");
              setHistoryTimeRange("all");
              setHistorySignalFilter("all");
              setHistoryOutcomeFilter("all");
              setHistoryConfidenceFilter("all");
              setHistoryMarketPnlFilter("all");
              setHistoryPnlFilter("all");
            }}
          >
            Reset filters
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Symbol</th>
                <th>Composite signal</th>
                <th>Trigger price</th>
                <th>1H after Price</th>
                <th>Market change</th>
                <th>Strategy P&L</th>
                <th>Correct</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.map((item) => {
                const signalTone = getHistorySignalTone(item);
                const outcome = getHistoryOutcome(item);
                const marketPnlValue = getHistoryMarketPnlValue(item);
                const strategyPnlValue = getHistoryPnlValue(item);

                return (
                  <tr key={item.id ?? `${item.time}-${item.signal}-${item.triggerPrice}`}>
                    <td>{item.time}</td>
                    <td>{item.symbol}</td>
                    <td className={getSignalToneTextClass(signalTone)}>{item.signal}</td>
                    <td>{item.triggerPrice}</td>
                    <td>{item.after1hPrice}</td>
                    <td className={getSignedTrendTextClass(marketPnlValue)}>{getHistoryMarketPnl(item)}</td>
                    <td className={getSignedTrendTextClass(strategyPnlValue)}>{item.pnl}</td>
                    <td className={getHistoryOutcomeTextClass(outcome)}>{item.accuracy}</td>
                  </tr>
                );
              })}
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="history-empty-cell">
                    No real historical records available yet
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section
        ref={strategyRouterRef}
        tabIndex={-1}
        className={`panel strategy-router-panel${isStrategyRouterHighlighted ? " strategy-router-panel-highlighted" : ""}`}
      >
        <SectionHeader
          eyebrow="Strategy Router"
          title="bottom strategy Judgment area"
          description="put Composite bias, Order book imbalance, Volatility and history show used in | succeed a Execute Conclusion: this moment more Suitable use which? plant strategy. "
        />

        <div className={`strategy-router-hero strategy-router-${leadStrategy.tone}`}>
          <div>
            <p className="eyebrow">Lead Verdict</p>
            <h4>{leadStrategyReady ? leadStrategy.title : "beforehand Wait, Waiting structure more clear"}</h4>
            <p className="strategy-router-copy">
              {leadStrategyReady
                ? leadStrategy.summary
                : "three kind strategy Current all No pull open clear superiority, Suitable beforehand watch attentively signal tray, Order book and see bill, again decide whether Start Execute page. "}
            </p>
          </div>

          <div className="strategy-router-score-card">
            <span>Match</span>
            <strong>{leadStrategy.score}</strong>
            <small>{leadStrategy.tag}</small>
          </div>
        </div>

        <div className="strategy-router-metrics">
          <span className="pill">
            Composite bias {compositeBias >= 0 ? `Bulls ${compositeBias}` : `Bears ${Math.abs(compositeBias)}`}
          </span>
          <span className="pill">Confidence {confidence}%</span>
          <span className="pill">Order book imbalance {(orderBookImbalance * 100).toFixed(1)}%</span>
          <span className="pill">Range Volatility {volatilityRangePercent.toFixed(2)}%</span>
          <span className="pill">Historical win rate {historyStats.winRate}%</span>
        </div>

        <div className="strategy-router-grid">
          {strategyPlaybooks.map((item) => (
            <article key={item.id} className={`strategy-playbook-card strategy-playbook-${item.tone}`}>
              <div className="strategy-playbook-head">
                <div>
                  <span>{item.title}</span>
                  <strong>{item.tag}</strong>
                </div>
                <b>{item.score}</b>
              </div>
              <p className="strategy-playbook-summary">{item.summary}</p>
              <div className="strategy-playbook-meta">
                <div>
                  <span>Execution action</span>
                  <strong>{item.setup}</strong>
                </div>
                <div>
                  <span>Risk boundary</span>
                  <strong>{item.caution}</strong>
                </div>
              </div>
              <Link
                to={item.search ? { pathname: item.to, search: item.search } : item.to}
                className="action-button action-button-ghost strategy-playbook-link"
              >
                {item.cta}
              </Link>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
