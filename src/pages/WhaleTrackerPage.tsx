import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard } from "../components/StatCard";
import {
  whaleBestPractices,
  whaleConceptCards,
  whaleMethodCards,
  whaleRulePresets,
  whaleSymbols
} from "../data/whaleTrackerData";
import { useBinanceWhaleMarket } from "../hooks/useBinanceWhaleMarket";
import {
  buildDeskVerdict,
  confidenceOptions,
  formatCompactUsd,
  formatMinutesAgo,
  formatObservationTime,
  formatOptionalSignedPercent,
  formatPercent,
  formatPrice,
  formatSignedUsd,
  getLiveStatusLabel,
  getLiveStatusVariant,
  getTradeSideLabel,
  parseWhaleRouteSeed,
  symbolNameMap,
  thresholdOptions,
  type ConfidenceFilter,
  type SymbolFilter,
  type WindowFilter,
  windowOptions
} from "./whaleTracker/shared";
import {
  buildFilteredTrades,
  buildRepeatedTradeClusters,
  buildScopedContexts,
  buildScopedOrderBooks,
  buildScopedTrades,
  buildWhaleAlerts,
  buildWhaleFocusBundle,
  buildWhaleMetricBundle
} from "./whaleTracker/selectors";
import { useWhaleObservationJournal } from "./whaleTracker/useWhaleObservationJournal";

function getSignedTrendTextClass(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "trend-text-neutral";
  }

  return value >= 0 ? "trend-text-up trend-text-emphasis" : "trend-text-down trend-text-emphasis";
}

export function WhaleTrackerPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const routeSeed = useMemo(() => parseWhaleRouteSeed(location.search), [location.search]);
  const {
    trades: liveTrades,
    orderBooks: liveOrderBooks,
    contexts: liveContexts,
    connectionState,
    statusNote,
    lastUpdatedAt
  } = useBinanceWhaleMarket();
  const [selectedSymbol, setSelectedSymbol] = useState<SymbolFilter>(() => routeSeed?.selectedSymbol ?? "ALL");
  const [selectedWindow, setSelectedWindow] = useState<WindowFilter>(() => routeSeed?.selectedWindow ?? 10);
  const [minTradeValue, setMinTradeValue] = useState<number>(() => routeSeed?.minTradeValue ?? 500000);
  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>(() => routeSeed?.confidenceFilter ?? "Medium-high");
  const [aggressiveOnly, setAggressiveOnly] = useState(() => routeSeed?.aggressiveOnly ?? true);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [routeNote, setRouteNote] = useState<string | null>(() => routeSeed?.note ?? null);

  useEffect(() => {
    if (!routeSeed) {
      return;
    }

    setSelectedSymbol(routeSeed.selectedSymbol);
    setSelectedWindow(routeSeed.selectedWindow);
    setMinTradeValue(routeSeed.minTradeValue);
    setConfidenceFilter(routeSeed.confidenceFilter);
    setAggressiveOnly(routeSeed.aggressiveOnly);
    setSelectedTradeId(null);
    setRouteNote(routeSeed.note);
    navigate(
      {
        pathname: location.pathname,
        hash: location.hash
      },
      { replace: true }
    );
  }, [location.hash, location.pathname, navigate, routeSeed]);

  const scopedTrades = useMemo(() => {
    return buildScopedTrades(liveTrades, selectedSymbol, selectedWindow);
  }, [liveTrades, selectedSymbol, selectedWindow]);

  const filteredTrades = useMemo(() => {
    return buildFilteredTrades(scopedTrades, minTradeValue, aggressiveOnly, confidenceFilter);
  }, [aggressiveOnly, confidenceFilter, minTradeValue, scopedTrades]);

  const scopedOrderBooks = useMemo(() => {
    return buildScopedOrderBooks(liveOrderBooks, selectedSymbol);
  }, [liveOrderBooks, selectedSymbol]);

  const scopedContexts = useMemo(() => {
    return buildScopedContexts(liveContexts, selectedSymbol);
  }, [liveContexts, selectedSymbol]);

  useEffect(() => {
    if (filteredTrades.some((trade) => trade.id === selectedTradeId)) {
      return;
    }

    setSelectedTradeId(filteredTrades[0]?.id ?? null);
  }, [filteredTrades, selectedTradeId]);

  const { focusedTrade, focusedOrderBook, focusedContext, overviewSymbol, observationScopeSymbol } = useMemo(() => {
    return buildWhaleFocusBundle({
      selectedSymbol,
      selectedTradeId,
      filteredTrades,
      scopedTrades,
      scopedOrderBooks,
      scopedContexts,
      fallbackSymbol: whaleSymbols[0].symbol
    });
  }, [filteredTrades, scopedContexts, scopedOrderBooks, scopedTrades, selectedSymbol, selectedTradeId]);

  const { buyValue, totalWindowValue, trackedValue, aggressiveBuyShare, strongestWallRatio, netFlowUsd, activePairs } =
    useMemo(() => {
      return buildWhaleMetricBundle(scopedTrades, filteredTrades, scopedOrderBooks);
    }, [filteredTrades, scopedOrderBooks, scopedTrades]);

  const repeatedClusters = useMemo(() => {
    return buildRepeatedTradeClusters(filteredTrades);
  }, [filteredTrades]);

  const alerts = useMemo(() => {
    return buildWhaleAlerts({
      filteredTrades,
      repeatedClusters,
      scopedOrderBooks,
      scopedContexts
    });
  }, [filteredTrades, repeatedClusters, scopedContexts, scopedOrderBooks]);

  const verdict = buildDeskVerdict(focusedTrade, focusedOrderBook, focusedContext, selectedWindow);
  const { observationHistory, isObservationHistoryLoading } = useWhaleObservationJournal({
    observationScopeSymbol,
    focusedTrade,
    focusedOrderBook,
    selectedWindow,
    minTradeValue,
    confidenceFilter,
    aggressiveOnly,
    verdict,
    netFlowUsd,
    alertCount: alerts.length
  });

  const dismissRouteNote = () => {
    setRouteNote(null);
  };

  const resetDeskFilters = () => {
    setSelectedSymbol("ALL");
    setSelectedWindow(10);
    setMinTradeValue(500000);
    setConfidenceFilter("Medium-high");
    setAggressiveOnly(true);
    setSelectedTradeId(null);
    setRouteNote(null);
  };

  const handleReturnToOverview = () => {
    const search = new URLSearchParams({
      source: "execution-page",
      symbol: overviewSymbol,
      focus: "strategy-router",
      note: `already from Whale Tracker Return Overview, keep ${overviewSymbol} of see bill Watch context. `
    }).toString();

    navigate({ pathname: "/", search: `?${search}` });
  };

  return (
    <section className="page-content crypto-market-theme">
      <div className="hero-panel whale-panel">
        <div>
          <p className="eyebrow">Whale Tracker</p>
          <h3>monitor coin safe great family Buy Page</h3>
          <p className="hero-copy">
            Trade stream from Binance `aggTrade`, Buy wall come from Binance Depth Snapshot, 
            background confirm come from Binance Futures public API; Page only because of Real public Market generate Watch Conclusion. 
          </p>
        </div>
        <div className={`hero-badge signal-hero-badge tone-${verdict.tone}`}>
          <span>Whale Activity</span>
          <strong>{verdict.label}</strong>
          <small>Confidence {verdict.confidence}%  |  Current sieve go out {filteredTrades.length} trade important point Trade</small>
        </div>
      </div>

      <div className="live-status-row">
        <div className={`live-status-pill ${getLiveStatusVariant(connectionState)}`}>{getLiveStatusLabel(connectionState)}</div>
        <p className="live-status-copy live-status-copy-grid">
          <span className="live-status-copy-segment">
            subscription <strong>{selectedSymbol === "ALL" ? whaleSymbols.length : 1}</strong> Symbol
          </span>
          <span className="live-status-copy-segment live-status-copy-segment-time">
            Recent Update{" "}
            <strong>
              {lastUpdatedAt
                ? new Date(lastUpdatedAt).toLocaleTimeString("en-US", { hour12: false })
                : "Waiting for first snapshot"}
            </strong>
          </span>
          <span className="live-status-copy-segment">
            Current window <strong>{selectedWindow} minutes</strong>
          </span>
        </p>
        <span className="live-refresh-chip">{statusNote}</span>
      </div>
      {routeNote ? (
        <div className="alert-chip-banner whale-summary-banner">
          {routeNote}
          {selectedSymbol !== "ALL" ? ` Current Locked ${selectedSymbol}. ` : ""}
        </div>
      ) : null}
      <div className="strategy-context-bar">
        <div className="strategy-context-meta">
          <span className="pill">Current focus {overviewSymbol}</span>
          <p className="strategy-context-copy">
            {routeNote ?? "can direct return to Overview Continue see Composite signal, or one key Restore root page Default filter template. "}
          </p>
        </div>
        <div className="action-button-row strategy-context-actions">
          <button type="button" className="action-button action-button-ghost" onClick={handleReturnToOverview}>
            Back to overview with context
          </button>
          <button type="button" className="action-button action-button-primary" onClick={resetDeskFilters}>
            Restore default filters
          </button>
        </div>
      </div>

      <section className="panel whale-control-panel">
        <SectionHeader
          eyebrow="Desk Controls"
          title="many coin to and Threshold filter"
          description="beforehand use Trade stream sieve fall rumble, again put Order book and Derivatives context superimpose to identical Watch board for making noodles or kneading bread dough in. "
        />

        <div className="symbol-switch">
          <button
            type="button"
            className={selectedSymbol === "ALL" ? "symbol-chip symbol-chip-active" : "symbol-chip"}
            onClick={() => {
              dismissRouteNote();
              setSelectedSymbol("ALL");
            }}
          >
            <strong>ALL</strong>
            <span>at the same time Watch main stream coin of see forehead action</span>
          </button>

          {whaleSymbols.map((item) => (
            <button
              key={item.symbol}
              type="button"
              className={selectedSymbol === item.symbol ? "symbol-chip symbol-chip-active" : "symbol-chip"}
              onClick={() => {
                dismissRouteNote();
                setSelectedSymbol(item.symbol);
              }}
            >
              <strong>{item.symbol}</strong>
              <span>{item.note}</span>
            </button>
          ))}
        </div>

        <div className="alert-form-grid whale-filter-grid">
          <label>
            Monitoring window
            <select
              value={selectedWindow}
              onChange={(event) => {
                dismissRouteNote();
                setSelectedWindow(Number(event.target.value) as WindowFilter);
              }}
            >
              {windowOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Minimum trade value
            <select
              value={minTradeValue}
              onChange={(event) => {
                dismissRouteNote();
                setMinTradeValue(Number(event.target.value));
              }}
            >
              {thresholdOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Minimum confidence level
            <select
              value={confidenceFilter}
              onChange={(event) => {
                dismissRouteNote();
                setConfidenceFilter(event.target.value as ConfidenceFilter);
              }}
            >
              {confidenceOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label>
            Trade direction
            <button
              type="button"
              className={aggressiveOnly ? "action-button action-button-primary" : "action-button action-button-ghost"}
              onClick={() => {
                dismissRouteNote();
                setAggressiveOnly((current) => !current);
              }}
            >
              {aggressiveOnly ? "Taker buys only" : "Show both sides"}
            </button>
          </label>
        </div>

        <div className="alert-chip-banner whale-summary-banner">
          Current filter total Overwrite <strong>{activePairs.size}</strong> coin to, window Turnover <strong>{formatCompactUsd(totalWindowValue)}</strong>, 
          reality enter Monitor tabulate <strong>{formatCompactUsd(trackedValue)}</strong>. 
        </div>
      </section>

      <div className="stats-grid">
        <StatCard
          label="Taker buy value"
          value={formatCompactUsd(buyValue)}
          detail="Current window within of Buyer Taker trade total"
          trend="up"
        />
        <StatCard
          label="Aggregated alert"
          value={`${alerts.length} item`}
          detail={repeatedClusters.length > 0 ? "keep in the mouth continuous Order split signal" : "Auto-update by threshold"}
          trend={alerts.some((alert) => alert.severity === "high") ? "up" : "neutral"}
        />
        <StatCard
          label="Strongest buy wall ratio"
          value={formatPercent(strongestWallRatio)}
          detail="wall body Above 30% when just now bring into confirm signal"
          trend={strongestWallRatio >= 0.3 ? "up" : "neutral"}
        />
        <StatCard
          label="Net taker flow"
          value={formatSignedUsd(netFlowUsd)}
          detail="Taker buy record straight, Taker sell record bear"
          trend={netFlowUsd >= 0 ? "up" : "down"}
        />
      </div>

      <div className="content-grid two-columns">
        <section className="panel whale-feed-panel">
          <SectionHeader
            eyebrow="AggTrade Feed"
            title="Large trade monitor stream"
            description="Click any Trade can move together right side Judgment; among'Trade cluster'label come from Binance aggTrade assemble kind, not representative Real bank account identity or On-chain address. "
          />

          <div className="whale-feed-list">
            {filteredTrades.length > 0 ? (
              filteredTrades.map((trade) => {
                const tradeTone = trade.side === "buy" ? "bullish" : "bearish";
                return (
                  <button
                    key={trade.id}
                    type="button"
                    className={
                      trade.id === focusedTrade?.id
                        ? `whale-feed-item whale-feed-item-active sentiment-${tradeTone}`
                        : `whale-feed-item sentiment-${tradeTone}`
                    }
                    onClick={() => {
                      setSelectedTradeId(trade.id);
                    }}
                  >
                    <div className="whale-feed-top">
                      <div>
                        <strong>{trade.symbol}</strong>
                        <p className="muted">{trade.clusterLabel}</p>
                      </div>
                      <div className="whale-feed-chip-row">
                        <span className={trade.side === "buy" ? "pill whale-side-pill whale-side-buy" : "pill whale-side-pill whale-side-sell"}>
                          {getTradeSideLabel(trade.side)}
                        </span>
                        <span className="pill">{trade.confidence}</span>
                      </div>
                    </div>

                    <div className="whale-feed-meta">
                      <span>{formatCompactUsd(trade.usdValue)}</span>
                      <span>
                        {trade.quantity.toLocaleString("en-US", { maximumFractionDigits: 2 })} @ {formatPrice(trade.price)}
                      </span>
                      <span>{formatMinutesAgo(trade.minutesAgo)}</span>
                    </div>

                    <p className="whale-feed-behavior">{trade.behavior}</p>
                    <p className="muted whale-feed-note">
                      Order split {trade.chunks} trade  |  {trade.note}
                    </p>
                  </button>
                );
              })
            ) : (
              <div className="whale-empty-state">
                <strong>Current No mate or marry of Trade record</strong>
                <p className="muted">Can try relax sum of money Threshold, expand Time window, or Switch to'Show both sides'. </p>
              </div>
            )}
          </div>
        </section>

        <section className="panel signal-board-panel">
          <SectionHeader
            eyebrow="Alert Engine"
            title="Aggregated alerts and current interpretation"
            description="put Large trades, Buy wall authenticity and Derivatives context pile up together, form more approach real tray of Judgment. "
          />

          <div className={`signal-board tone-${verdict.tone}`}>
            <div className="signal-board-heading">
              <div>
                <p className="eyebrow">Current Verdict</p>
                <h4>{verdict.label}</h4>
              </div>
              <div className="confidence-pill">Confidence {verdict.confidence}%</div>
            </div>

            <div className="signal-board-meta">
              <div>
                <span>Current focus</span>
                <strong>{focusedTrade ? `${focusedTrade.symbol}  |  ${formatCompactUsd(focusedTrade.usdValue)}` : "No trades"}</strong>
              </div>
              <div>
                <span>Buy wall confirmation level</span>
                <strong>{focusedOrderBook?.confirmationZone ?? "Waiting Depth Data"}</strong>
              </div>
              <div>
                <span>Invalidation reference</span>
                <strong>{verdict.stopLoss}</strong>
              </div>
            </div>

            <div className="score-bar-list">
              <div className="score-bar-item">
                <div>
                  <span>Taker buy share</span>
                  <strong>{formatPercent(aggressiveBuyShare)}</strong>
                </div>
                <div className="score-bar-track">
                  <div className="score-bar-fill is-bull" style={{ width: `${aggressiveBuyShare * 100}%` }} />
                </div>
              </div>

              <div className="score-bar-item">
                <div>
                  <span>Buy wall ratio</span>
                  <strong>{focusedOrderBook ? formatPercent(focusedOrderBook.wallRatio) : "0%"}</strong>
                </div>
                <div className="score-bar-track">
                  <div
                    className="score-bar-fill is-neutral"
                    style={{ width: `${(focusedOrderBook?.wallRatio ?? 0) * 100}%` }}
                  />
                </div>
              </div>

              <div className="score-bar-item">
                <div>
                  <span>Spoofing risk</span>
                  <strong>{focusedOrderBook ? formatPercent(focusedOrderBook.cancelRisk) : "0%"}</strong>
                </div>
                <div className="score-bar-track">
                  <div
                    className="score-bar-fill is-bear"
                    style={{ width: `${(focusedOrderBook?.cancelRisk ?? 0) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="signal-warning">⚠️ Conclusion Summary: {verdict.thesis}</p>
            <p className="muted whale-board-copy">Execution suggestion: {verdict.action}</p>
            <p className="muted whale-board-copy">Validity: {verdict.validity}</p>
          </div>

          <div className="whale-alert-list">
            {alerts.map((alert) => (
              <article key={alert.id} className={`whale-alert-item whale-alert-item-${alert.severity}`}>
                <div>
                  <div className="whale-alert-title-row">
                    <strong>{alert.title}</strong>
                    <span className={`whale-severity-pill whale-severity-${alert.severity}`}>
                      {alert.severity === "high" ? "High priority" : alert.severity === "medium" ? "Medium priority" : "Alert"}
                    </span>
                  </div>
                  <p className="muted">{alert.detail}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="rule-list whale-rule-list">
            {whaleRulePresets.map((rule) => (
              <article key={rule.id} className="rule-item">
                <span className="rule-index" />
                <div>
                  <strong>{rule.title}</strong>
                  <p className="muted">
                    {rule.detail}  |  Threshold {rule.threshold}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>

      <section className="panel whale-history-panel">
        <SectionHeader
          eyebrow="Observation Journal"
          title="Observation history saved"
          description="put Recent pay attention to over of whale Trade, filter condition and at once Judgment Persistence to IndexedDB, easy to curve see. "
        />

        <div className="whale-history-list">
          {isObservationHistoryLoading ? (
            <div className="whale-empty-state">
              <strong>In progress Load Observation history</strong>
              <p className="muted">Prefer Read IndexedDB in already Save of Whale Tracker Watch record. </p>
            </div>
          ) : observationHistory.length > 0 ? (
            observationHistory.map((item) => (
              <article key={item.id} className={`whale-history-item whale-history-${item.verdictTone}`}>
                <div className="whale-history-top">
                  <div>
                    <strong>
                      {item.symbol}  |  {item.verdictLabel}
                    </strong>
                    <p className="muted">
                      {formatObservationTime(item.recordedAt)}  |  {item.clusterLabel}
                    </p>
                  </div>
                  <div className="whale-feed-chip-row whale-history-pill-row">
                    <span className={item.side === "buy" ? "pill whale-side-pill whale-side-buy" : "pill whale-side-pill whale-side-sell"}>
                      {getTradeSideLabel(item.side)}
                    </span>
                    <span className="pill">Confidence {item.verdictConfidence}%</span>
                  </div>
                </div>

                <div className="whale-history-meta">
                  <span>Trade value {formatCompactUsd(item.usdValue)}</span>
                  <span>
                    Price {formatPrice(item.price)}  |  record delay {item.minutesAgo} minutes
                  </span>
                  <span>
                    filter {item.selectedWindow}m / {formatCompactUsd(item.minTradeValue)} / {item.confidenceFilter} / {item.aggressiveOnly ? "Buy only" : "Buy and sell"}
                  </span>
                </div>

                <p className="whale-history-thesis">{item.thesis}</p>

                <div className="whale-history-summary">
                  <span>Alert {item.alertCount} item</span>
                  <span>
                    Net taker flow{" "}
                    <strong className={getSignedTrendTextClass(item.netFlowUsd)}>
                      {formatSignedUsd(item.netFlowUsd)}
                    </strong>
                  </span>
                  <span>Buy wall {item.wallRatio != null ? formatPercent(item.wallRatio) : "--"}</span>
                  <span>Cancel risk {item.cancelRisk != null ? formatPercent(item.cancelRisk) : "--"}</span>
                </div>
              </article>
            ))
          ) : (
            <div className="whale-empty-state">
              <strong>No saved observation records yet</strong>
              <p className="muted">
                Select Trade record and form Judgment after, Page will Auto put the Watch record Write IndexedDB. 
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="panel accent-panel">
        <SectionHeader
          eyebrow="Liquidity Lens"
          title="Buy wall absorption and spoofing risk"
          description="Order book only make confirm, not direct replace Trade signal; important point see Wall ratio, Taker buy proportion and Cancel risk. "
        />

        <div className="context-grid whale-depth-grid">
          {scopedOrderBooks.map((book) => (
            <article key={book.symbol} className="context-card whale-depth-card">
              <div className="context-card-header">
                <div>
                  <h4>{book.symbol}</h4>
                  <p className="muted">{symbolNameMap[book.symbol]}  |  {book.status}</p>
                </div>
                <span className="pill">Buy wall {formatPercent(book.wallRatio)}</span>
              </div>

              <div className="metric-grid whale-depth-metrics">
                <article className="metric-card">
                  <span>Wall price level</span>
                  <strong>{formatPrice(book.wallPrice)}</strong>
                  <p>{formatCompactUsd(book.wallValueUsd)}</p>
                </article>
                <article className="metric-card">
                  <span>Taker buy ratio</span>
                  <strong>{formatPercent(book.takerBuyRatio)}</strong>
                  <p>be used for confirm whether really have chase particle used between an adverb and a verb or adjective Bid</p>
                </article>
                <article className="metric-card">
                  <span>Cancel risk</span>
                  <strong>{formatPercent(book.cancelRisk)}</strong>
                  <p>Above 40% when Prefer be on the alert borrow Buy wall</p>
                </article>
              </div>

              <div className="detail-note-box">
                <p>
                  absorb area: {book.absorptionZone}  |  confirm area: {book.confirmationZone}
                </p>
                <small>
                  Invalidation level: {book.invalidationZone}  |  {book.spoofingSignal}
                </small>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="content-grid two-columns">
        <section className="panel">
          <SectionHeader
            eyebrow="Futures Context"
            title="Real Capital background Watch"
            description="reveal Binance Futures public API Return of Real Leverage background, use Funding rate, Long/short ratio and Open interest change assist confirm. "
          />

          <div className="context-grid whale-transfer-grid">
            {scopedContexts.length > 0 ? (
              scopedContexts.map((context) => {
                return (
                  <article key={context.symbol} className={`context-card whale-transfer-card sentiment-${context.bias}`}>
                    <div className="context-card-header">
                      <div>
                        <h4>{context.symbol}</h4>
                        <p className="muted">
                          Binance Futures  |  {new Date(context.updatedAt).toLocaleTimeString("en-US", { hour12: false })}
                        </p>
                      </div>
                      <span className="pill">{context.headline}</span>
                    </div>
                    <strong>{context.summary}</strong>
                    <p className="muted whale-transfer-address">
                      Funding rate{" "}
                      <span className={getSignedTrendTextClass(context.fundingRate)}>
                        {formatOptionalSignedPercent(context.fundingRate, 3)}
                      </span>
                      {"  |  "}Long/short ratio {context.longShortRatio?.toFixed(2) ?? "--"} {"  |  "}OI{" "}
                      <span className={getSignedTrendTextClass(context.openInterestChange)}>
                        {formatOptionalSignedPercent(context.openInterestChange, 1)}
                      </span>
                    </p>
                    <p className="whale-transfer-implication">{context.detail}</p>
                    <small className="muted">
                      Open interest size {context.openInterestValue != null ? formatCompactUsd(context.openInterestValue) : "--"}
                    </small>
                  </article>
                );
              })
            ) : (
              <div className="whale-empty-state whale-transfer-empty">
                <strong>Current still No Available of Real background record</strong>
                <p className="muted">Waiting Binance Futures public API Return head Snapshot after, here will Auto Refresh. </p>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <SectionHeader
            eyebrow="Methods & Guardrails"
            title="Monitor method and optimum practice"
            description="not only see single target, rather put Trade, Order book and Real background put sth together from component parts complete Judgment. "
          />

          <div className="heat-grid whale-method-grid">
            {[...whaleConceptCards, ...whaleMethodCards].map((item) => (
              <article key={item.id} className={`heat-cell ${item.tone}`}>
                <div>
                  <span>{item.title}</span>
                  <strong>{item.emphasis}</strong>
                </div>
                <p className="muted">{item.description}</p>
              </article>
            ))}
          </div>

          <div className="rule-list whale-best-practice-list">
            {whaleBestPractices.map((item) => (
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
