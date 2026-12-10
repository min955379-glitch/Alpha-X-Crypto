import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FundDetailTechnicalChart } from "../components/charts/FundDetailTechnicalChart";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard } from "../components/StatCard";
import {
  buildPeriodSeries,
  defaultTechnicalSignalConfig,
  findHkFundByCode,
  formatSignedPercent,
  formatTechnicalValue,
  getTechnicalSignalFromValues,
  type FundDetailPeriod
} from "../services/hkTechnicalSignals";
import {
  fetchHkFundDetailSeries,
  fetchHkFundWithMarketData,
  type HkMarketDataSource,
  type HkMarketDataStatus
} from "../services/hkFundMarketData";

const detailPeriods: Array<{
  id: FundDetailPeriod;
  label: string;
  detail: string;
}> = [
  { id: "day", label: "day", detail: "Last 20 trading days" },
  { id: "week", label: "week", detail: "Last 5 trading days" },
  { id: "month", label: "month", detail: "Last 22 trading days" },
  { id: "year", label: "year", detail: "One-year monthly K" }
];

function getSignalLabel(action: "buy" | "sell" | "watch"): string {
  if (action === "buy") {
    return "Buy watch";
  }

  if (action === "sell") {
    return "Sell watch";
  }

  return "Waiting for confirmation";
}

function getSignalTone(action: "buy" | "sell" | "watch"): "up" | "down" | "neutral" {
  if (action === "buy") {
    return "up";
  }

  if (action === "sell") {
    return "down";
  }

  return "neutral";
}

function formatMarketUpdatedAt(value: string | null): string {
  if (!value) {
    return "Waiting for market data";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatMarketDate(value: string | null | undefined): string {
  if (!value) {
    return "Waiting for market data";
  }

  return value;
}

function formatHkPrice(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "--";
  }

  return `${value.toFixed(3)} HKD`;
}

export function HkFundDetailPage() {
  const { code } = useParams();
  const baseFund = useMemo(() => findHkFundByCode(code), [code]);
  const [liveFund, setLiveFund] = useState(baseFund);
  const [detailSeries, setDetailSeries] = useState<Partial<Record<FundDetailPeriod, number[]>>>({});
  const [marketDataStatus, setMarketDataStatus] = useState<HkMarketDataStatus>("idle");
  const [marketDataSource, setMarketDataSource] = useState<HkMarketDataSource>("fallback");
  const [marketQualityWarning, setMarketQualityWarning] = useState<string | null>(null);
  const [marketUpdatedAt, setMarketUpdatedAt] = useState<string | null>(null);
  const [activePeriod, setActivePeriod] = useState<FundDetailPeriod>("year");
  const fund = liveFund ?? baseFund;

  useEffect(() => {
    setLiveFund(baseFund);
    setDetailSeries({});
    setMarketDataStatus(baseFund ? "loading" : "idle");
    setMarketDataSource("fallback");
    setMarketQualityWarning(null);
    setMarketUpdatedAt(null);

    if (!baseFund) {
      return;
    }

    const controller = new AbortController();

    Promise.all([
      fetchHkFundWithMarketData(baseFund, controller.signal),
      fetchHkFundDetailSeries(baseFund, controller.signal)
    ])
      .then(([nextFund, nextSeries]) => {
        setLiveFund(nextFund);
        setDetailSeries(nextSeries);
        setMarketDataStatus("success");
        setMarketDataSource(nextSeries.source);
        setMarketQualityWarning(nextSeries.warning);
        setMarketUpdatedAt(nextSeries.updatedAt);
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return;
        }

        setMarketDataStatus("error");
        setMarketDataSource("fallback");
      });

    return () => controller.abort();
  }, [baseFund]);

  const periodValues = useMemo(() => {
    if (!fund) {
      return [];
    }

    return detailSeries[activePeriod] ?? buildPeriodSeries(fund, activePeriod);
  }, [activePeriod, detailSeries, fund]);
  const signal = useMemo(() => {
    if (!fund) {
      return null;
    }

    return getTechnicalSignalFromValues(fund, periodValues, defaultTechnicalSignalConfig);
  }, [fund, periodValues]);

  if (!fund || !signal) {
    return (
      <div className="page-content ashare-detail-page">
        <div className="panel">
          <SectionHeader
            eyebrow="Fund Detail"
            title="Fund not found"
            description="Current Fund Code No mate or marry to HK Funds pond, ask Return HK Funds archive of graphics again Select. "
          />
          <Link to="/hk-sector-funds" className="action-button">
            Return Hong Kong stock archive of graphics
          </Link>
        </div>
      </div>
    );
  }

  const activePeriodMeta = detailPeriods.find((period) => period.id === activePeriod) ?? detailPeriods[3];
  const marketDataLabel =
    marketDataStatus === "success"
      ? `${marketDataSource === "cache" ? "Cached market data" : "Live market"} ${formatMarketUpdatedAt(marketUpdatedAt)}`
      : marketDataStatus === "loading"
        ? "Loading real market data"
        : "Waiting for real market data baseline";

  return (
    <div className="page-content ashare-detail-page">
      <div className="topbar">
        <div>
          <p className="eyebrow">HK Fund Detail / {fund.code}</p>
          <h2>{fund.name}</h2>
          <p className="topbar-copy">
            {fund.sectorName}  |  {fund.subfield}  |  {fund.indexName}. Hong Kong stock details page enlarge reveal
            <strong>Support level, Resistance level, MACD and Bollinger Bands</strong>, and be in favor of day/week/month/year Cyclicals Switch. 
          </p>
        </div>
        <div className="topbar-status-group">
          <Link to="/hk-sector-funds" className="action-button action-button-ghost">
            Return Hong Kong stock archive of graphics
          </Link>
          <span className="status-chip">
            <span className="status-dot" />
            {getSignalLabel(signal.action)}
          </span>
          <span className="status-chip">
            <span className="status-dot" />
            {marketDataLabel}
          </span>
          <span className="status-chip">
            Latest {formatHkPrice(fund.market?.latestClose)}  |  {formatMarketDate(fund.market?.latestDate)}
          </span>
          {marketQualityWarning ? (
            <span className="status-chip">{marketQualityWarning}</span>
          ) : null}
        </div>
      </div>

      <section className="hero-panel ashare-detail-hero">
        <div>
          <p className="eyebrow">Signal Context</p>
          <h3>{signal.title}</h3>
          <p className="hero-copy">{signal.summary}</p>
          <div className="ashare-detail-period-tabs" aria-label="Detail period switch">
            {detailPeriods.map((period) => (
              <button
                key={period.id}
                type="button"
                className={activePeriod === period.id ? "time-chip time-chip-active" : "time-chip"}
                onClick={() => setActivePeriod(period.id)}
              >
                {period.label}  |  {period.detail}
              </button>
            ))}
          </div>
        </div>
        <aside className="hero-badge ashare-hero-badge">
          <span>Signal Score</span>
          <strong>{signal.score}</strong>
          <small>{activePeriodMeta.detail} / {getSignalLabel(signal.action)}</small>
        </aside>
      </section>

      <section className="stats-grid">
        <StatCard
          label="Latest close"
          value={formatHkPrice(fund.market?.latestClose)}
          detail={`trading day ${formatMarketDate(fund.market?.latestDate)}`}
          trend={getSignalTone(signal.action)}
        />
        <StatCard
          label="Current relative value"
          value={formatTechnicalValue(signal.currentValue)}
          detail={`${activePeriodMeta.detail} Latest touch briefly position`}
          trend={getSignalTone(signal.action)}
        />
        <StatCard
          label="Support level"
          value={formatTechnicalValue(signal.support)}
          detail={`Distance to support ${signal.supportDistancePercent.toFixed(1)}%`}
          trend="up"
        />
        <StatCard
          label="Resistance level"
          value={formatTechnicalValue(signal.resistance)}
          detail={`Distance to resistance ${signal.resistanceDistancePercent.toFixed(1)}%`}
          trend="down"
        />
        <StatCard
          label="MACD histogram"
          value={signal.macdHistogram.toFixed(2)}
          detail={`MACD ${signal.macd.toFixed(2)} / Signal ${signal.macdSignal.toFixed(2)}`}
          trend={signal.macdHistogram >= 0 ? "up" : "down"}
        />
      </section>

      <section className="panel ashare-detail-chart-panel">
        <SectionHeader
          eyebrow="Technical Chart"
          title={`${activePeriodMeta.label}thread technology diagram`}
          description="see diagram at the same time reveal Price/net value path, Support level, Resistance level, Bollinger Bands and MACD histogramform diagram, use in Judgment Current touch briefly position whether approach purchase and sale area. "
        />
        <FundDetailTechnicalChart values={periodValues} signal={signal} />
      </section>

      <section className="content-grid two-columns">
        <div className="panel">
          <SectionHeader
            eyebrow="Buy Checks"
            title="Buy condition breakdown"
            description="Support level Buy watch Need position, Bollinger lower band and MACD restore at the same time satisfy. "
          />
          <div className="ashare-detail-check-list">
            {signal.buyChecks.map((check) => (
              <article key={check.id} className={check.passed ? "ashare-check-pass" : "ashare-check-fail"}>
                <strong>{check.passed ? "Through" : "Fail"}  |  {check.label}</strong>
                <p>{check.detail}</p>
              </article>
            ))}
          </div>
        </div>
        <div className="panel">
          <SectionHeader
            eyebrow="Sell Checks"
            title="Sell condition breakdown"
            description="Resistance level Sell watch Need rise approach Resistance, Bollinger upper band and MACD become cooler at the same time satisfy. "
          />
          <div className="ashare-detail-check-list">
            {signal.sellChecks.map((check) => (
              <article key={check.id} className={check.passed ? "ashare-check-pass" : "ashare-check-fail"}>
                <strong>{check.passed ? "Through" : "Fail"}  |  {check.label}</strong>
                <p>{check.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="panel">
        <SectionHeader
          eyebrow="Fund Profile"
          title="Fund profile"
          description="reveal Fund one's affiliation slab, divide domain, Tracked index breeze danger Description, easy to put technology signal put curve trade context. "
        />
        <div className="ashare-detail-profile-grid">
          <article>
            <span>Code</span>
            <strong>{fund.exchange}  |  {fund.code}</strong>
          </article>
          <article>
            <span>Fund company</span>
            <strong>{fund.provider}</strong>
          </article>
          <article>
            <span>divide domain</span>
            <strong>{fund.subfield}</strong>
          </article>
          <article>
            <span>Past year</span>
            <strong>{formatSignedPercent(fund.trends.year.changePercent)}</strong>
          </article>
          <article>
            <span>Market source</span>
            <strong>{fund.market?.source === "cache" ? "Cached real market data" : fund.market?.source === "live" ? "Live market" : "Waiting for real market data"}</strong>
          </article>
          <article>
            <span>K-line count</span>
            <strong>{fund.market?.sampleCount ? `${fund.market.sampleCount} item` : "--"}</strong>
          </article>
        </div>
        <p className="ashare-risk-note">
          <span>Risk</span>
          {fund.riskNote}
        </p>
      </section>
    </div>
  );
}
