import { useMemo, useState } from "react";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard } from "../components/StatCard";
import {
  type EventPredictionSettings,
  useEventPredictionMarket
} from "../hooks/useEventPredictionMarket";
import {
  EVENT_HORIZONS,
  EVENT_SYMBOLS,
  formatEventPercent,
  formatEventPrice,
  formatEventTime,
  formatEventUsd,
  formatSignedEventUsd,
  type EventDirection,
  type EventPredictionMode,
  type EventPredictionSignal,
  type EventPredictionSymbol
} from "../services/eventPrediction";
import { type StoredEventPrediction } from "../services/persistence";

const DEFAULT_SETTINGS: EventPredictionSettings = {
  mode: "high-probability",
  minProbability: 74,
  stake: 5,
  initialBalance: 10000,
  payoutRatio: 0.82,
  backtestDays: 7,
  alertSound: true,
  alertPopup: false
};

function getDirectionLabel(direction: EventDirection): string {
  if (direction === "UP") {
    return "Bullish";
  }

  if (direction === "DOWN") {
    return "Bearish";
  }

  return "Waiting";
}

function getDirectionClass(direction: EventDirection): string {
  if (direction === "UP") {
    return "event-direction-up";
  }

  if (direction === "DOWN") {
    return "event-direction-down";
  }

  return "event-direction-wait";
}

function getModeLabel(mode: EventPredictionMode): string {
  return mode === "high-probability" ? "Stake only on high probability" : "Give a direction every minute";
}

function getPredictionStatusLabel(item: StoredEventPrediction): string {
  if (item.status === "won") {
    return "Hit";
  }

  if (item.status === "lost") {
    return "Failed";
  }

  if (item.status === "flat") {
    return "hit flat";
  }

  return "Pending settlement";
}

function getPredictionStatusClass(item: StoredEventPrediction): string {
  if (item.status === "won") {
    return "event-history-won";
  }

  if (item.status === "lost") {
    return "event-history-lost";
  }

  if (item.status === "flat") {
    return "event-history-flat";
  }

  return "event-history-pending";
}

function formatPredictionPnl(item: StoredEventPrediction): string {
  if (typeof item.pnl !== "number") {
    return "Pending settlement";
  }

  return formatSignedEventUsd(item.pnl);
}

function getBestSignal(signals: EventPredictionSignal[]): EventPredictionSignal | null {
  const actionable = signals
    .filter((signal) => signal.direction !== "WAIT")
    .sort((left, right) => right.probability - left.probability);

  return actionable[0] ?? signals[0] ?? null;
}

function formatNullablePercent(value: number | null): string {
  return typeof value === "number" && Number.isFinite(value) ? formatEventPercent(value, 2) : "--";
}

function clampInputNumber(value: string, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
}

export function EventPredictionPage() {
  const [symbol, setSymbol] = useState<EventPredictionSymbol>("BTCUSDT");
  const [settings, setSettings] = useState<EventPredictionSettings>(DEFAULT_SETTINGS);
  const market = useEventPredictionMarket(symbol, settings);
  const bestSignal = useMemo(() => getBestSignal(market.signals), [market.signals]);
  const backtest = market.backtest;
  const bestSignalDirection = bestSignal?.direction ?? "WAIT";
  const bestSignalTone =
    bestSignalDirection === "UP" ? "up" : bestSignalDirection === "DOWN" ? "down" : "neutral";
  const strategySummary = useMemo(() => {
    const highProbabilityCount = market.signals.filter((item) => item.actionable).length;
    const watchCount = market.signals.filter((item) => item.direction !== "WAIT" && !item.actionable).length;

    return `${highProbabilityCount} shelves can pour / ${watchCount} shelves Watch / Threshold ${settings.minProbability}%`;
  }, [market.signals, settings.minProbability]);

  const updateSettings = (patch: Partial<EventPredictionSettings>) => {
    setSettings((current) => ({
      ...current,
      ...patch
    }));
  };

  return (
    <div className="page-content crypto-market-theme event-page">
      <section className="hero-panel event-hero-panel">
        <div>
          <p className="eyebrow">Binance Event Contract Lab</p>
          <h3>BTC / ETH 30m / 1d incident contract direction Prediction</h3>
          <p className="hero-copy">
            each minutes Read Binance 1m K thread, to 30 minutes and 1 day two shelves future Price make UP / DOWN Probability Judgment. 
            Hit Threshold after Write Local prediction records, and Available Sound or Popup Alert; curve survey Default press bank account 10,000 USDT, every time pour 5 USDT calculate. 
          </p>
          <div className="event-hero-actions">
            <button type="button" onClick={() => void market.runPredictionNow()}>
              Predict now
            </button>
            <button type="button" className="action-button-ghost" onClick={() => void market.syncHistory()} disabled={market.isSyncing}>
              {market.isSyncing ? "synchronous in..." : "Sync historical K-lines"}
            </button>
            <button type="button" className="action-button-ghost" onClick={() => void market.refreshBacktest()} disabled={market.isBacktesting}>
              {market.isBacktesting ? "curve survey in..." : "Refresh backtest"}
            </button>
          </div>
        </div>
        <div className={`hero-badge event-hero-badge ${getDirectionClass(bestSignalDirection)}`}>
          <span>{symbol.replace("USDT", "")} Current price</span>
          <strong>{formatEventPrice(market.currentPrice, symbol)}</strong>
          <small>24H {formatNullablePercent(market.change24h)}  |  {market.statusNote}</small>
        </div>
      </section>

      <div className="stats-grid">
        <StatCard
          label="Strongest direction"
          value={bestSignal ? `${bestSignal.horizonLabel} ${getDirectionLabel(bestSignal.direction)}` : "Waiting"}
          detail={bestSignal ? `${bestSignal.probability}%  |  ${bestSignal.confidenceLabel}  |  Score ${bestSignal.score}` : "Waiting K thread"}
          trend={bestSignalTone}
        />
        <StatCard
          label="Strategy trigger"
          value={strategySummary}
          detail={getModeLabel(settings.mode)}
          trend={market.signals.some((item) => item.actionable) ? "up" : "neutral"}
        />
        <StatCard
          label="Local samples"
          value={`${market.candles.length} bar`}
          detail={market.dataNote}
          trend={market.candles.length > 1800 ? "up" : "neutral"}
        />
        <StatCard
          label="Backtest account"
          value={backtest ? formatEventUsd(backtest.finalBalance) : "Waiting"}
          detail={backtest ? `P/L ${formatSignedEventUsd(backtest.totalPnl)}  |  ${backtest.totalTrades} time` : "beforehandSync historical K-lines"}
          trend={backtest && backtest.totalPnl >= 0 ? "up" : "down"}
        />
      </div>

      {market.alerts.length > 0 && (
        <section className="panel event-alert-stack">
          <SectionHeader
            eyebrow="Live Alerts"
            title="Latest alert"
            description="reach pour Threshold young generation succeed Alert; Sound Alert Need Browser permit Page broadcast audio. "
          />
          <div className="event-alert-list">
            {market.alerts.map((alert) => (
              <article key={alert.id} className={`event-alert-item ${getDirectionClass(alert.direction)}`}>
                <div>
                  <strong>{alert.message}</strong>
                  <p className="muted">Trigger Time {formatEventTime(alert.triggeredAt)}</p>
                </div>
                <button type="button" className="action-button-ghost" onClick={() => market.dismissAlert(alert.id)}>
                  Close
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="content-grid two-columns event-main-grid">
        <section className="panel accent-panel event-signal-panel">
          <SectionHeader
            eyebrow="Prediction Board"
            title="30m / 1d Price direction"
            description="only keep 30m and 1d two relatively more Stable of Time window; Default Need Probability, expect Volatility and Multi-factor consensus at the same time reach a set standard. "
          />
          <div className="event-signal-grid">
            {market.signals.map((signal) => (
              <article key={`${signal.symbol}-${signal.horizonMinutes}`} className={`event-signal-card ${getDirectionClass(signal.direction)} ${signal.actionable ? "event-signal-actionable" : ""}`}>
                <div className="event-signal-head">
                  <div>
                    <span className="pill">{signal.contractLabel}</span>
                    <h4>{signal.horizonLabel}</h4>
                  </div>
                  <strong>{getDirectionLabel(signal.direction)}</strong>
                </div>
                <div className="event-probability-row">
                  <span>Probability</span>
                  <strong>{signal.probability}%</strong>
                </div>
                <div className="event-probability-track" aria-hidden="true">
                  <span style={{ width: `${signal.probability}%` }} />
                </div>
                <div className="event-signal-meta">
                  <span>Current price {formatEventPrice(signal.basePrice, symbol)}</span>
                  <span>settle a bill {formatEventTime(signal.expiryAt)}</span>
                  <span>Threshold {signal.threshold}%</span>
                </div>
                <p className="event-signal-reason">{signal.reasons[1] ?? signal.reasons[0]}</p>
                {signal.warnings.length > 0 && <p className="event-warning">{signal.warnings[0]}</p>}
              </article>
            ))}
          </div>
        </section>

        <section className="panel event-control-panel">
          <SectionHeader
            eyebrow="Strategy Settings"
            title="Strategy and staking parameters"
            description="all Configuration only influence Local prediction records and curve survey, improbable Connecting Real bank account place an order. "
          />
          <div className="alert-form-grid event-settings-grid">
            <label>
              Symbol
              <select value={symbol} onChange={(event) => setSymbol(event.target.value as EventPredictionSymbol)}>
                {EVENT_SYMBOLS.map((item) => (
                  <option key={item} value={item}>{item.replace("USDT", "")}</option>
                ))}
              </select>
            </label>
            <label>
              Prediction mode
              <select value={settings.mode} onChange={(event) => updateSettings({ mode: event.target.value as EventPredictionMode })}>
                <option value="high-probability">Stake only on higher probability</option>
                <option value="every-minute">Predict every minute</option>
              </select>
            </label>
            <label>
              Minimum stake probability
              <input
                type="number"
                min="54"
                max="90"
                value={settings.minProbability}
                onChange={(event) => updateSettings({ minProbability: clampInputNumber(event.target.value, settings.minProbability, 54, 90) })}
              />
            </label>
            <label>
              Stake per bet USDT
              <input
                type="number"
                min="1"
                max="1000"
                value={settings.stake}
                onChange={(event) => updateSettings({ stake: clampInputNumber(event.target.value, settings.stake, 1, 1000) })}
              />
            </label>
            <label>
              Initial account USDT
              <input
                type="number"
                min="100"
                max="1000000"
                value={settings.initialBalance}
                onChange={(event) => updateSettings({ initialBalance: clampInputNumber(event.target.value, settings.initialBalance, 100, 1000000) })}
              />
            </label>
            <label>
              Profit odds
              <input
                type="number"
                min="0.1"
                max="2"
                step="0.01"
                value={settings.payoutRatio}
                onChange={(event) => updateSettings({ payoutRatio: clampInputNumber(event.target.value, settings.payoutRatio, 0.1, 2) })}
              />
            </label>
            <label>
              Backtest days
              <input
                type="number"
                min="1"
                max="45"
                value={settings.backtestDays}
                onChange={(event) => updateSettings({ backtestDays: clampInputNumber(event.target.value, settings.backtestDays, 1, 45) })}
              />
            </label>
            <label>
              Alert method
              <select
                value={`${settings.alertSound ? "sound" : "silent"}-${settings.alertPopup ? "popup" : "inline"}`}
                onChange={(event) => {
                  const value = event.target.value;
                  updateSettings({
                    alertSound: value.startsWith("sound"),
                    alertPopup: value.endsWith("popup")
                  });
                }}
              >
                <option value="sound-inline">Sound + Page alert</option>
                <option value="silent-inline">Page alert only</option>
                <option value="sound-popup">Sound + Popup</option>
                <option value="silent-popup">Popup only</option>
              </select>
            </label>
          </div>
          <div className="event-method-list">
            <article>
              <strong>Strategy core</strong>
              <p className="muted">Uses many window earnings rate, EMA Trend used in |, MACD, RSI, Taker purchase and sale capacity, Trade active degree, Funding rate, Long/short ratio, OI and ATR Risk surrender authority form direction grade. </p>
            </article>
            <article>
              <strong>pour Rule</strong>
              <p className="muted">high Probability mode request Probability, expect Volatility, Multi-factor consensus at the same time reach a set standard; each minutes mode only use in Watch, not Suggest direct pour. </p>
            </article>
            <article>
              <strong>Local backtest</strong>
              <p className="muted">1m K thread Write IndexedDB, Refresh Page after still can reuse; No Local Data when Auto try synchronous. </p>
            </article>
          </div>
        </section>
      </div>

      <section className="panel event-backtest-panel">
        <SectionHeader
          eyebrow="Backtest"
          title="Local strategy backtest"
          description="use history 1m closing price Simulated incident contract fall due rise or fall in price, profit press betting odds, deficit press down annotate forehead calculate. "
        />
        <div className="stats-grid history-stats-grid">
          <StatCard
            label="Final balance"
            value={backtest ? formatEventUsd(backtest.finalBalance) : "--"}
            detail={backtest ? `initial ${formatEventUsd(backtest.initialBalance)}` : "Waiting for backtest"}
            trend={backtest && backtest.finalBalance >= settings.initialBalance ? "up" : "down"}
          />
          <StatCard
            label="Total P&L"
            value={backtest ? formatSignedEventUsd(backtest.totalPnl) : "--"}
            detail={backtest ? `Expectancy ${formatSignedEventUsd(backtest.expectancy)} / bill` : "Waiting for backtest"}
            trend={backtest && backtest.totalPnl >= 0 ? "up" : "down"}
          />
          <StatCard
            label="Win rate"
            value={backtest ? `${backtest.winRate}%` : "--"}
            detail={backtest ? `victory ${backtest.wins} / bear ${backtest.losses}` : "Waiting for backtest"}
            trend={backtest && backtest.winRate >= 55 ? "up" : "down"}
          />
          <StatCard
            label="Max drawdown"
            value={backtest ? formatEventUsd(backtest.maxDrawdown) : "--"}
            detail={backtest ? `${backtest.maxDrawdownPercent.toFixed(2)}%  |  PF ${backtest.profitFactor === null ? "∞" : backtest.profitFactor.toFixed(2)}` : "Waiting for backtest"}
            trend={backtest && backtest.maxDrawdownPercent <= 2 ? "up" : "down"}
          />
        </div>
        <div className="event-backtest-grid">
          <div className="event-bucket-list">
            {backtest?.buckets.map((bucket) => (
              <article key={bucket.key} className="event-bucket-item">
                <span>{bucket.label}</span>
                <strong>{bucket.winRate}%</strong>
                <small>{bucket.trades} time  |  {formatSignedEventUsd(bucket.pnl)}</small>
              </article>
            )) ?? <p className="muted">None curve survey Data. </p>}
          </div>
          <div className="event-backtest-range">
            <span className="pill">Sample range</span>
            <strong>{backtest ? `${formatEventTime(backtest.dataStartAt)} - ${formatEventTime(backtest.dataEndAt)}` : "Waiting history Data"}</strong>
            <p className="muted">
              already jump over {backtest?.skippedSignals ?? 0} not attain Threshold or unable to settle a bill of signal; Average Prediction Probability {backtest ? `${backtest.averageProbability.toFixed(1)}%` : "--"}. 
            </p>
          </div>
        </div>
      </section>

      <div className="content-grid two-columns event-history-grid">
        <section className="panel event-history-panel">
          <SectionHeader
            eyebrow="Prediction Ledger"
            title="Local prediction records"
            description="reach pour Rule of Prediction willSave to IndexedDB, and at fall due after use Local K thread settle a bill. "
          />
          <div className="event-history-list">
            {market.predictions.length > 0 ? (
              market.predictions.map((item) => (
                <article key={item.id} className={`event-history-item ${getPredictionStatusClass(item)}`}>
                  <div>
                    <strong>{item.symbol.replace("USDT", "")}  |  {item.horizonMinutes}m  |  {getDirectionLabel(item.direction)}</strong>
                    <p className="muted">{formatEventTime(item.recordedAt)} open barn, {formatEventTime(item.expiryAt)} fall due</p>
                  </div>
                  <div className="event-history-values">
                    <span>{item.probability}%</span>
                    <span>{formatEventPrice(item.basePrice, item.symbol)}</span>
                    <strong>{getPredictionStatusLabel(item)}  |  {formatPredictionPnl(item)}</strong>
                  </div>
                </article>
              ))
            ) : (
              <p className="muted">None reach pour Threshold of Prediction record. </p>
            )}
          </div>
        </section>

        <section className="panel event-risk-panel">
          <SectionHeader
            eyebrow="Risk Notes"
            title="Strategy bounds"
            description="this is Research and curve survey tool, fault deal Suggest; Sentiment factor come from Binance Futures public Data, still might lack fidelity. "
          />
          <div className="event-risk-list">
            {EVENT_HORIZONS.map((horizon) => (
              <article key={horizon.id}>
                <strong>{horizon.label}</strong>
                <p className="muted">
                  Minimum sample {horizon.minHistory} bar 1m K thread, Default pour Threshold {horizon.defaultThreshold}%, consistent lead request {(horizon.minConsensusRatio * 100).toFixed(0)}%, ATR Above {horizon.maxAtrPercent}% when surrender authority. 
                </p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
