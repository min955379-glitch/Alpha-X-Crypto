import { useEffect, useRef, useState } from "react";
import { type MarketOverview, type SignalHistoryItem } from "../data/marketOverviewData";
import {
  connectBinanceMarketStream,
  fetchHistoricalClosePrice,
  fetchLiveMarketOverview,
  getBaselineOverview,
  type MarketConnectionState
} from "../services/binance";
import { deriveCompositeSignal } from "../services/marketAnalysis";
import {
  appendSignalHistory,
  loadLiveSnapshot,
  loadPendingSignalHistoryEntries,
  loadSignalHistory,
  resolveSignalHistoryEntries,
  saveLiveSnapshot,
  type StoredLiveSnapshot
} from "../services/persistence";

const FULL_RECOMPUTE_INTERVAL_MS = 60_000;
const SNAPSHOT_PERSIST_INTERVAL_MS = 2_000;
const SIGNAL_HISTORY_SETTLE_INTERVAL_MS = 60_000;
const SIGNAL_HISTORY_TARGET_DELAY_MS = 60 * 60 * 1000;

type MarketLiveState = {
  overview: MarketOverview;
  connectionState: MarketConnectionState;
  statusNote: string;
  lastUpdatedAt: number | null;
  lastRecomputedAt: number | null;
  isRecomputing: boolean;
  signalHistory: SignalHistoryItem[];
};

export function useLiveMarketOverview(symbol: string): MarketLiveState {
  const latestSnapshotRef = useRef<Omit<StoredLiveSnapshot, "storedAt"> | null>(null);
  const lastPersistedUpdatedAtRef = useRef<number | null>(null);
  const latestPriceRef = useRef<number | null>(null);
  const [state, setState] = useState<MarketLiveState>(() => ({
    overview: getBaselineOverview(symbol),
    connectionState: "connecting",
    statusNote: "In progress Preparing Neutral baseline...",
    lastUpdatedAt: null,
    lastRecomputedAt: null,
    isRecomputing: false,
    signalHistory: []
  }));

  useEffect(() => {
    let ignore = false;
    let isRefreshing = false;
    let cleanupStream: () => void = () => {};
    let refreshTimer = 0;
    const activeControllers = new Set<AbortController>();
    latestSnapshotRef.current = null;
    lastPersistedUpdatedAtRef.current = null;
    latestPriceRef.current = null;

    setState({
      overview: getBaselineOverview(symbol),
      connectionState: "connecting",
      statusNote: "Connecting Binance public REST Market...",
      lastUpdatedAt: null,
      lastRecomputedAt: null,
      isRecomputing: true,
      signalHistory: []
    });

    const hydrateFromIndexedDb = async () => {
      try {
        const [snapshot, history] = await Promise.all([
          loadLiveSnapshot(symbol),
          loadSignalHistory(symbol)
        ]);

        if (ignore) {
          return;
        }

        if (lastPersistedUpdatedAtRef.current === null) {
          lastPersistedUpdatedAtRef.current = snapshot?.updatedAt ?? null;
        }
        setState((current) => {
          const useSnapshot = snapshot && (current.lastUpdatedAt === null || (snapshot.updatedAt ?? 0) > current.lastUpdatedAt);
          return {
            ...current,
            overview: useSnapshot ? snapshot.overview : current.overview,
            statusNote: useSnapshot
              ? "already Load Local Recent first effective Snapshot, Connecting Binance Live market..."
              : current.statusNote,
            lastUpdatedAt: useSnapshot ? snapshot.updatedAt : current.lastUpdatedAt,
            lastRecomputedAt: useSnapshot ? snapshot.recomputedAt : current.lastRecomputedAt,
            signalHistory: current.signalHistory.length === 0 ? history : current.signalHistory
          };
        });
      } catch {
        if (ignore) {
          return;
        }

        setState((current) => ({
          ...current,
          statusNote: current.statusNote
        }));
      }
    };

    const buildFallbackNote = (current: MarketLiveState) => {
      if (current.lastUpdatedAt && current.overview.price > 0) {
        return "Binance public Market Temporarily unavailable, Current Continue reveal Local Recent first effective Snapshot. ";
      }

      return "Binance public Market Temporarily unavailable, Current only reveal Neutral baseline, no more revert Local borrow Data. ";
    };

    const persistSignalHistory = async (
      overview: MarketOverview,
      connectionState: MarketConnectionState,
      recordedAt: number
    ) => {
      const summary = deriveCompositeSignal(overview.dimensions);

      const didAppend = await appendSignalHistory({
        id: `${symbol}-${recordedAt}`,
        symbol,
        recordedAt,
        signal: summary.label,
        confidence: summary.confidence,
        compositeBias: summary.compositeBias,
        price: overview.price,
        connectionState
      });

      if (!didAppend) {
        return;
      }

      const history = await loadSignalHistory(symbol);
      if (ignore) {
        return;
      }

      setState((current) => ({
        ...current,
        signalHistory: history
      }));
    };

    const runFullRefresh = async (mode: "initial" | "scheduled") => {
      if (ignore || isRefreshing) {
        return;
      }

      isRefreshing = true;
      const controller = new AbortController();
      activeControllers.add(controller);

      if (mode === "scheduled") {
        setState((current) => ({
          ...current,
          isRecomputing: true,
          statusNote: "In progress Execute Binance Full recalculation, Update Trend / Momentum / Volume energy wait for Dimension..."
        }));
      }

      try {
        const response = await fetchLiveMarketOverview(symbol, controller.signal);
        const liveOverview = response.overview;
        if (ignore) {
          return;
        }

        if (mode === "initial" && response.status === "live" && liveOverview) {
          setState((current) => ({
            ...current,
            overview: liveOverview,
            connectionState: "live",
            statusNote: response.note,
            lastUpdatedAt: response.updatedAt,
            lastRecomputedAt: response.updatedAt,
            isRecomputing: false
          }));
        } else if (mode === "initial") {
          setState((current) => ({
            ...current,
            connectionState: "fallback",
            statusNote: buildFallbackNote(current),
            isRecomputing: false
          }));
        } else if (response.status === "live" && liveOverview) {
          setState((current) => ({
            ...current,
            overview: liveOverview,
            connectionState: "live",
            statusNote: "already Complete Binance Full recalculation, Trend / Momentum / Volume energy wait for Dimension already Refresh. ",
            lastUpdatedAt: response.updatedAt,
            lastRecomputedAt: response.updatedAt,
            isRecomputing: false
          }));
        } else {
          setState((current) => ({
            ...current,
            connectionState: current.connectionState === "live" ? "live" : "fallback",
            statusNote:
              current.connectionState === "live"
                ? "Binance increment flow still online, but root wheel Full recalculation not get complete Market, Continue keep Recent first effective outcome. "
                : buildFallbackNote(current),
            isRecomputing: false
          }));
        }

        if (response.status === "live" && liveOverview) {
          void persistSignalHistory(liveOverview, "live", response.updatedAt);
        }

        cleanupStream();
        cleanupStream = connectBinanceMarketStream(
          symbol,
          {
            onOverview: (updater, timestamp) => {
              if (ignore) {
                return;
              }

              setState((current) => ({
                ...current,
                overview: updater(current.overview),
                connectionState: "live",
                lastUpdatedAt: timestamp
              }));
            },
            onStatus: (message) => {
              if (ignore) {
                return;
              }

              const nextConnectionState =
                message.includes("Disconnected") || message.includes("Error") || message.includes("Connecting")
                  ? "connecting"
                  : message.includes("Connected")
                    ? "live"
                    : undefined;

              setState((current) => ({
                ...current,
                connectionState:
                  current.connectionState === "fallback"
                    ? current.connectionState
                    : nextConnectionState ?? current.connectionState,
                statusNote:
                  current.connectionState === "fallback" && message.includes("Connected")
                    ? "Binance WebSocket Connected, Price and Order book increment In progress Restore; Full Dimension still Waiting REST Recalculate. "
                    : message,
                lastUpdatedAt: current.lastUpdatedAt
              }));
            }
          },
          {
            seedTrades: response.tradeSeed
          }
        );
      } catch {
        if (ignore) {
          return;
        }

        if (mode === "initial") {
          setState((current) => ({
            ...current,
            connectionState: "fallback",
            statusNote: buildFallbackNote(current),
            isRecomputing: false
          }));
          return;
        }

        setState((current) => ({
          ...current,
          connectionState: current.connectionState === "live" ? "live" : "fallback",
          statusNote:
            current.connectionState === "live"
              ? "Binance increment flow still online, but root wheel Full recalculation Failed, Temporarily keep Recent first effective target outcome. "
              : buildFallbackNote(current),
          isRecomputing: false
        }));
      } finally {
        activeControllers.delete(controller);
        isRefreshing = false;
      }
    };

    void hydrateFromIndexedDb();

    const setup = async () => {
      await runFullRefresh("initial");
      if (ignore) return;
      refreshTimer = window.setInterval(() => {
        void runFullRefresh("scheduled");
      }, FULL_RECOMPUTE_INTERVAL_MS);
    };

    void setup();

    return () => {
      ignore = true;
      window.clearInterval(refreshTimer);
      activeControllers.forEach((controller) => controller.abort());
      activeControllers.clear();
      cleanupStream();
    };
  }, [symbol]);

  useEffect(() => {
    if (!state.lastUpdatedAt) {
      latestSnapshotRef.current = null;
      return;
    }

    latestSnapshotRef.current = {
      symbol,
      overview: state.overview,
      connectionState: state.connectionState,
      updatedAt: state.lastUpdatedAt,
      recomputedAt: state.lastRecomputedAt
    };
  }, [symbol, state.connectionState, state.lastRecomputedAt, state.lastUpdatedAt, state.overview]);

  useEffect(() => {
    latestPriceRef.current = state.overview.price;
  }, [state.overview.price]);

  useEffect(() => {
    const persistLatestSnapshot = () => {
      const snapshot = latestSnapshotRef.current;

      if (!snapshot?.updatedAt || lastPersistedUpdatedAtRef.current === snapshot.updatedAt) {
        return;
      }

      lastPersistedUpdatedAtRef.current = snapshot.updatedAt;

      void saveLiveSnapshot({
        ...snapshot,
        storedAt: Date.now()
      }).catch(() => {
        if (lastPersistedUpdatedAtRef.current === snapshot.updatedAt) {
          lastPersistedUpdatedAtRef.current = null;
        }
      });
    };

    const timer = window.setInterval(persistLatestSnapshot, SNAPSHOT_PERSIST_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [symbol]);

  useEffect(() => {
    let ignore = false;
    let settleTimer = 0;
    const activeControllers = new Set<AbortController>();

    const settleSignalHistory = async () => {
      const latestPrice = latestPriceRef.current;

      if (!latestPrice || ignore) {
        return;
      }

      const pendingEntries = await loadPendingSignalHistoryEntries(symbol);
      if (ignore || pendingEntries.length === 0) {
        return;
      }

      const resolutions = await Promise.all(
        pendingEntries.map(async (entry) => {
          const controller = new AbortController();
          activeControllers.add(controller);

          try {
            const after1hPrice =
              await fetchHistoricalClosePrice(
                entry.symbol,
                entry.recordedAt + SIGNAL_HISTORY_TARGET_DELAY_MS,
                controller.signal
              );
            if (after1hPrice === null) return null;

            return {
              id: entry.id,
              after1hPrice,
              resolvedAt: Date.now()
            };
          } finally {
            activeControllers.delete(controller);
          }
        })
      );

      if (ignore) {
        return;
      }

      const updatedCount = await resolveSignalHistoryEntries(resolutions.filter((resolution) => resolution !== null));
      if (ignore || updatedCount === 0) {
        return;
      }

      const history = await loadSignalHistory(symbol);
      if (ignore) {
        return;
      }

      setState((current) => ({
        ...current,
        signalHistory: history
      }));
    };

    void settleSignalHistory();
    settleTimer = window.setInterval(() => {
      void settleSignalHistory();
    }, SIGNAL_HISTORY_SETTLE_INTERVAL_MS);

    return () => {
      ignore = true;
      window.clearInterval(settleTimer);
      activeControllers.forEach((controller) => controller.abort());
      activeControllers.clear();
    };
  }, [symbol]);

  return state;
}
