import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { FundTechnicalSignalChart } from "../components/charts/FundTechnicalSignalChart";
import { FundTrendSparkline } from "../components/charts/FundTrendSparkline";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard } from "../components/StatCard";
import {
  hkFundDataNote,
  hkSectorFunds,
  hkFundTrendPeriods as fundTrendPeriods,
  type HkSectorFund,
  type HkFundTrendPeriod as FundTrendPeriod
} from "../data/hkSectorFunds";
import {
  fetchHkSectorFundsWithMarketData,
  type HkMarketDataState
} from "../services/hkFundMarketData";

type TrendTone = "up" | "down" | "neutral";
type TechnicalSignalAction = "buy" | "sell" | "watch";
type TechnicalSignalFilter = "all" | TechnicalSignalAction;
type FundSortMode = "signal" | "month" | "year" | "name";

type TechnicalSignalConfig = {
  supportLookback: number;
  resistanceLookback: number;
  supportTolerancePercent: number;
  resistanceTolerancePercent: number;
  bollingerPeriod: number;
  bollingerDeviation: number;
  macdFastPeriod: number;
  macdSlowPeriod: number;
  macdSignalPeriod: number;
};

type TechnicalSignalCheck = {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
};

type TechnicalSignal = {
  action: TechnicalSignalAction;
  score: number;
  title: string;
  summary: string;
  detail: string;
  currentValue: number;
  support: number;
  resistance: number;
  macd: number;
  macdSignal: number;
  macdHistogram: number;
  bollingerUpper: number;
  bollingerMiddle: number;
  bollingerLower: number;
  supportDistancePercent: number;
  resistanceDistancePercent: number;
  buyChecks: TechnicalSignalCheck[];
  sellChecks: TechnicalSignalCheck[];
};

type FundWithSector = HkSectorFund & {
  sectorName: string;
  sectorTone: string;
};

const allSectorId = "all";
const allSubfieldId = "all";
const allSignalFilterId: TechnicalSignalFilter = "all";
const fundSortOptions: Array<{
  id: FundSortMode;
  label: string;
}> = [
  { id: "signal", label: "Signal score" },
  { id: "month", label: "Monthly strength" },
  { id: "year", label: "One-year strength" },
  { id: "name", label: "Name" }
];
const defaultTechnicalSignalConfig: TechnicalSignalConfig = {
  supportLookback: 6,
  resistanceLookback: 6,
  supportTolerancePercent: 1.8,
  resistanceTolerancePercent: 1.8,
  bollingerPeriod: 6,
  bollingerDeviation: 1.7,
  macdFastPeriod: 3,
  macdSlowPeriod: 6,
  macdSignalPeriod: 3
};

const initialMarketDataState: HkMarketDataState = {
  sectors: hkSectorFunds,
  status: "idle",
  loadedFundCount: 0,
  liveFundCount: 0,
  cachedFundCount: 0,
  fallbackFundCount: hkSectorFunds.reduce((count, sector) => count + sector.funds.length, 0),
  totalFundCount: hkSectorFunds.reduce((count, sector) => count + sector.funds.length, 0),
  errorMessage: null,
  qualityWarnings: [],
  updatedAt: null
};

function formatSignedPercent(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function formatMarketUpdatedAt(value: string | null): string {
  if (!value) {
    return "Waiting for real market data";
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

  return value.slice(5).replace("-", "/");
}

function formatHkPrice(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "--";
  }

  return `${value.toFixed(3)} HKD`;
}

function getMarketSourceLabel(
  source: NonNullable<HkSectorFund["market"]>["source"] | undefined
): string {
  if (source === "live") {
    return "Live";
  }

  if (source === "cache") {
    return "Cached";
  }

  return "Waiting for market data";
}

function getTrendTone(value: number): TrendTone {
  if (value > 0.15) {
    return "up";
  }

  if (value < -0.15) {
    return "down";
  }

  return "neutral";
}

function getTrendClassName(value: number): string {
  const tone = getTrendTone(value);

  if (tone === "up") {
    return "trend-text-up trend-text-emphasis";
  }

  if (tone === "down") {
    return "trend-text-down trend-text-emphasis";
  }

  return "trend-text-neutral trend-text-emphasis";
}

function getFundScore(fund: HkSectorFund): number {
  return (
    fund.trends.week.changePercent * 0.25 +
    fund.trends.month.changePercent * 0.35 +
    fund.trends.year.changePercent * 0.4
  );
}

function getDominantPeriod(fund: HkSectorFund): FundTrendPeriod {
  return fundTrendPeriods.reduce<FundTrendPeriod>((bestPeriod, period) => {
    const currentValue = Math.abs(fund.trends[period.id].changePercent);
    const bestValue = Math.abs(fund.trends[bestPeriod].changePercent);
    return currentValue > bestValue ? period.id : bestPeriod;
  }, "week");
}

function getMean(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function getStandardDeviation(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const mean = getMean(values);
  const variance = getMean(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

function getEmaSeries(values: number[], period: number): number[] {
  if (values.length === 0) {
    return [];
  }

  const multiplier = 2 / (period + 1);

  return values.reduce<number[]>((series, value, index) => {
    if (index === 0) {
      return [value];
    }

    const previous = series[index - 1];
    return [...series, value * multiplier + previous * (1 - multiplier)];
  }, []);
}

function getMacd(values: number[], config: TechnicalSignalConfig) {
  const fastEma = getEmaSeries(values, config.macdFastPeriod);
  const slowEma = getEmaSeries(values, config.macdSlowPeriod);
  const macdSeries = values.map((_, index) => (fastEma[index] ?? 0) - (slowEma[index] ?? 0));
  const signalSeries = getEmaSeries(macdSeries, config.macdSignalPeriod);
  const lastIndex = values.length - 1;
  const macd = macdSeries[lastIndex] ?? 0;
  const signal = signalSeries[lastIndex] ?? 0;

  return {
    macd,
    signal,
    histogram: macd - signal,
    previousHistogram:
      lastIndex > 0
        ? (macdSeries[lastIndex - 1] ?? 0) - (signalSeries[lastIndex - 1] ?? 0)
        : 0
  };
}

function formatTechnicalValue(value: number): string {
  return value.toFixed(1);
}

function isWaitingForMarketData(fund: Pick<FundWithSector, "trends">): boolean {
  return Object.values(fund.trends).every(
    (trend) =>
      trend.signal.includes("Waiting for real market data") ||
      (trend.changePercent === 0 && trend.series.every((value) => value === 100))
  );
}

function buildWaitingTechnicalSignal(
  fund: Pick<FundWithSector, "name">,
  values: number[]
): TechnicalSignal {
  const currentValue = values[values.length - 1] ?? 100;
  const waitingChecks: TechnicalSignalCheck[] = [
    {
      id: "waiting-market-data",
      label: "Waiting for real market data",
      passed: false,
      detail: "Real K thread or Cached real market data Return after again calculate"
    }
  ];

  return {
    action: "watch",
    score: 0,
    title: "Waiting for real market data",
    summary: `${fund.name} Current No Real or Cached K thread, not generate Buy/Sell watch. `,
    detail: "Page only reveal Neutral baseline; access Real market data after just now accountant regard as Support level, Resistance level, MACD and Bollinger Bands. ",
    currentValue,
    support: currentValue,
    resistance: currentValue,
    macd: 0,
    macdSignal: 0,
    macdHistogram: 0,
    bollingerUpper: currentValue,
    bollingerMiddle: currentValue,
    bollingerLower: currentValue,
    supportDistancePercent: 0,
    resistanceDistancePercent: 0,
    buyChecks: waitingChecks,
    sellChecks: waitingChecks
  };
}

function getTechnicalSignal(
  fund: FundWithSector,
  config: TechnicalSignalConfig
): TechnicalSignal {
  const values = fund.trends.year.series;

  if (isWaitingForMarketData(fund)) {
    return buildWaitingTechnicalSignal(fund, values);
  }

  const currentValue = values[values.length - 1] ?? 100;
  const supportWindow = values.slice(-Math.max(config.supportLookback, 2));
  const resistanceWindow = values.slice(-Math.max(config.resistanceLookback, 2));
  const support = Math.min(...supportWindow);
  const resistance = Math.max(...resistanceWindow);
  const supportDistancePercent =
    ((currentValue - support) / Math.max(support, 1e-6)) * 100;
  const resistanceDistancePercent =
    ((resistance - currentValue) / Math.max(currentValue, 1e-6)) * 100;
  const bollingerWindow = values.slice(-Math.max(config.bollingerPeriod, 2));
  const bollingerMiddle = getMean(bollingerWindow);
  const bollingerDeviation = getStandardDeviation(bollingerWindow);
  const bollingerUpper = bollingerMiddle + bollingerDeviation * config.bollingerDeviation;
  const bollingerLower = bollingerMiddle - bollingerDeviation * config.bollingerDeviation;
  const macd = getMacd(values, config);
  const weekChange = fund.trends.week.changePercent;
  const monthChange = fund.trends.month.changePercent;
  const isFallingToSupport =
    weekChange <= 0.2 &&
    supportDistancePercent <= config.supportTolerancePercent &&
    currentValue <= bollingerLower * 1.018;
  const isMacdRepairing = macd.histogram > macd.previousHistogram || macd.histogram > -0.18;
  const isRisingToResistance =
    weekChange >= -0.2 &&
    monthChange >= 0 &&
    resistanceDistancePercent <= config.resistanceTolerancePercent &&
    currentValue >= bollingerUpper * 0.982;
  const isMacdOverheated = macd.histogram < macd.previousHistogram || macd.macd < macd.signal;
  const buyChecks: TechnicalSignalCheck[] = [
    {
      id: "falling-to-support",
      label: "fall approach Support",
      passed: weekChange <= 0.2 && supportDistancePercent <= config.supportTolerancePercent,
      detail: `Weekly ${formatSignedPercent(weekChange)}, Distance to support ${supportDistancePercent.toFixed(1)}%`
    },
    {
      id: "near-lower-band",
      label: "Near lower Bollinger band",
      passed: currentValue <= bollingerLower * 1.018,
      detail: `Current ${formatTechnicalValue(currentValue)} / under rail ${formatTechnicalValue(bollingerLower)}`
    },
    {
      id: "macd-repair",
      label: "MACD momentum recovering",
      passed: isMacdRepairing,
      detail: `bar chart ${macd.histogram.toFixed(2)}, before value ${macd.previousHistogram.toFixed(2)}`
    }
  ];
  const sellChecks: TechnicalSignalCheck[] = [
    {
      id: "rising-to-resistance",
      label: "rise approach Resistance",
      passed:
        weekChange >= -0.2 &&
        monthChange >= 0 &&
        resistanceDistancePercent <= config.resistanceTolerancePercent,
      detail: `Monthly ${formatSignedPercent(monthChange)}, Distance to resistance ${resistanceDistancePercent.toFixed(1)}%`
    },
    {
      id: "near-upper-band",
      label: "Near upper Bollinger band",
      passed: currentValue >= bollingerUpper * 0.982,
      detail: `Current ${formatTechnicalValue(currentValue)} / on rail ${formatTechnicalValue(bollingerUpper)}`
    },
    {
      id: "macd-cooling",
      label: "MACD momentum cooling",
      passed: isMacdOverheated,
      detail: `bar chart ${macd.histogram.toFixed(2)}, signal thread ${macd.signal.toFixed(2)}`
    }
  ];
  const baseSignalMetrics = {
    currentValue,
    support,
    resistance,
    macd: macd.macd,
    macdSignal: macd.signal,
    macdHistogram: macd.histogram,
    bollingerUpper,
    bollingerMiddle,
    bollingerLower,
    supportDistancePercent,
    resistanceDistancePercent,
    buyChecks,
    sellChecks
  };

  if (isFallingToSupport && isMacdRepairing) {
    const score = Math.round(
      68 +
        Math.max(0, config.supportTolerancePercent - supportDistancePercent) * 7 +
        Math.max(0, macd.histogram - macd.previousHistogram) * 6
    );

    return {
      action: "buy",
      score: Math.min(score, 95),
      title: "Support level Buy watch",
      summary: `${fund.name} fall approach Support, MACD kinetic energy have restore sign. `,
      detail: `Current relative value ${formatTechnicalValue(currentValue)}, Support ${formatTechnicalValue(
        support
      )}, Distance to support ${supportDistancePercent.toFixed(1)}%; Bollinger lower band ${formatTechnicalValue(
        bollingerLower
      )}. `,
      ...baseSignalMetrics
    };
  }

  if (isRisingToResistance && isMacdOverheated) {
    const score = Math.round(
      66 +
        Math.max(0, config.resistanceTolerancePercent - resistanceDistancePercent) * 7 +
        Math.max(0, macd.previousHistogram - macd.histogram) * 6
    );

    return {
      action: "sell",
      score: Math.min(score, 95),
      title: "Resistance level Sell watch",
      summary: `${fund.name} rise approach Resistance, MACD kinetic energy begin become cooler. `,
      detail: `Current relative value ${formatTechnicalValue(currentValue)}, Resistance ${formatTechnicalValue(
        resistance
      )}, Distance to resistance ${resistanceDistancePercent.toFixed(1)}%; Bollinger upper band ${formatTechnicalValue(
        bollingerUpper
      )}. `,
      ...baseSignalMetrics
    };
  }

  return {
    action: "watch",
    score: Math.round(
      45 +
        Math.min(Math.abs(monthChange), 8) * 2 +
        Math.min(Math.abs(macd.histogram), 3) * 3
    ),
    title: "Waiting for confirmation",
    summary: `${fund.name} scurry not at the same time satisfy Support/Resistance and MACD+Bollinger Bands Confluence. `,
    detail: `Support ${formatTechnicalValue(support)}, Resistance ${formatTechnicalValue(
      resistance
    )}, Bollinger middle band ${formatTechnicalValue(bollingerMiddle)}. `,
    ...baseSignalMetrics
  };
}

function getSignalActionClass(action: TechnicalSignalAction): string {
  if (action === "buy") {
    return "ashare-signal-buy";
  }

  if (action === "sell") {
    return "ashare-signal-sell";
  }

  return "ashare-signal-watch";
}

function getSignalActionLabel(action: TechnicalSignalAction): string {
  if (action === "buy") {
    return "Buy watch";
  }

  if (action === "sell") {
    return "Sell watch";
  }

  return "Waiting for confirmation";
}

function compareSignalRows(
  left: { fund: FundWithSector; signal: TechnicalSignal },
  right: { fund: FundWithSector; signal: TechnicalSignal },
  sortMode: FundSortMode
): number {
  if (sortMode === "month") {
    return right.fund.trends.month.changePercent - left.fund.trends.month.changePercent;
  }

  if (sortMode === "year") {
    return right.fund.trends.year.changePercent - left.fund.trends.year.changePercent;
  }

  if (sortMode === "name") {
    return left.fund.name.localeCompare(right.fund.name, "en-US");
  }

  const actionWeight: Record<TechnicalSignalAction, number> = {
    buy: 3,
    sell: 2,
    watch: 1
  };

  return (
    actionWeight[right.signal.action] - actionWeight[left.signal.action] ||
    right.signal.score - left.signal.score ||
    getFundScore(right.fund) - getFundScore(left.fund)
  );
}

function getPrimaryChecks(signal: TechnicalSignal): TechnicalSignalCheck[] {
  if (signal.action === "sell") {
    return signal.sellChecks;
  }

  return signal.buyChecks;
}

function getSecondaryChecks(signal: TechnicalSignal): TechnicalSignalCheck[] {
  if (signal.action === "sell") {
    return signal.buyChecks;
  }

  return signal.sellChecks;
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getSignalWidthStyle(percent: number): CSSProperties {
  return {
    ["--signal-width" as string]: `${percent}%`
  } as CSSProperties;
}

export function HkSectorFundsPage() {
  const [marketDataState, setMarketDataState] =
    useState<HkMarketDataState>(initialMarketDataState);
  const [activeSectorId, setActiveSectorId] = useState(allSectorId);
  const [activeSubfield, setActiveSubfield] = useState(allSubfieldId);
  const [activeSignalFilter, setActiveSignalFilter] =
    useState<TechnicalSignalFilter>(allSignalFilterId);
  const [fundSortMode, setFundSortMode] = useState<FundSortMode>("signal");
  const [technicalSignalConfig, setTechnicalSignalConfig] = useState<TechnicalSignalConfig>(
    defaultTechnicalSignalConfig
  );

  useEffect(() => {
    const controller = new AbortController();

    setMarketDataState((currentState) => ({
      ...currentState,
      status: "loading",
      errorMessage: null
    }));

    fetchHkSectorFundsWithMarketData(controller.signal)
      .then((nextState) => setMarketDataState(nextState))
      .catch((error) => {
        if (controller.signal.aborted) {
          return;
        }

        setMarketDataState({
          ...initialMarketDataState,
          status: "error",
          errorMessage:
            error instanceof Error ? error.message : "Real market data Load Failed, already Uses Waiting for real market data baseline"
        });
      });

    return () => controller.abort();
  }, []);
  const updateTechnicalSignalConfig = (
    key: keyof TechnicalSignalConfig,
    value: number
  ) => {
    setTechnicalSignalConfig((currentConfig) => {
      const nextConfig = {
        ...currentConfig,
        [key]: value
      };

      nextConfig.supportLookback = Math.round(
        clampNumber(nextConfig.supportLookback, 3, 12)
      );
      nextConfig.resistanceLookback = Math.round(
        clampNumber(nextConfig.resistanceLookback, 3, 12)
      );
      nextConfig.supportTolerancePercent = clampNumber(
        nextConfig.supportTolerancePercent,
        0.5,
        5
      );
      nextConfig.resistanceTolerancePercent = clampNumber(
        nextConfig.resistanceTolerancePercent,
        0.5,
        5
      );
      nextConfig.bollingerPeriod = Math.round(
        clampNumber(nextConfig.bollingerPeriod, 3, 12)
      );
      nextConfig.bollingerDeviation = clampNumber(
        nextConfig.bollingerDeviation,
        1.2,
        2.5
      );
      nextConfig.macdFastPeriod = Math.round(
        clampNumber(nextConfig.macdFastPeriod, 2, 8)
      );
      nextConfig.macdSlowPeriod = Math.round(
        clampNumber(
          Math.max(nextConfig.macdSlowPeriod, nextConfig.macdFastPeriod + 1),
          3,
          12
        )
      );
      nextConfig.macdSignalPeriod = Math.round(
        clampNumber(nextConfig.macdSignalPeriod, 2, 8)
      );

      return nextConfig;
    });
  };
  const marketSectors = marketDataState.sectors;
  const marketDataLabel =
    marketDataState.status === "success"
      ? marketDataState.cachedFundCount > 0 && marketDataState.liveFundCount === 0
        ? "Cached real market data"
        : marketDataState.cachedFundCount > 0
          ? `Real+Cached ${marketDataState.liveFundCount}/${marketDataState.totalFundCount}`
          : "Real market data"
      : marketDataState.status === "partial"
        ? `Partial real market data ${marketDataState.loadedFundCount}/${marketDataState.totalFundCount}`
        : marketDataState.status === "loading"
          ? "Loading real market data"
          : "Waiting for real market data baseline";
  const marketDataNote =
    marketDataState.status === "success" || marketDataState.status === "partial"
      ? `already access Tencent Hong Kong stock ETF day K, Live ${marketDataState.liveFundCount} only, Cached ${marketDataState.cachedFundCount} only, Waiting for market data ${marketDataState.fallbackFundCount} only; Recent Refresh ${formatMarketUpdatedAt(marketDataState.updatedAt)}. ${
          marketDataState.qualityWarnings.length > 0
            ? ` Data Quality Hint: ${marketDataState.qualityWarnings.slice(0, 2).join("; ")}. `
            : ""
        }`
      : marketDataState.status === "loading"
        ? "In progress from Tencent Hong Kong stock client pull ETF Real day K, Complete after will Auto Refresh Weekly, Monthly and Past year tendency. "
        : `${hkFundDataNote}; Real market data Temporarily unavailable: ${marketDataState.errorMessage ?? "Network or API error"}`;
  const selectedSectors = useMemo(() => {
    if (activeSectorId === allSectorId) {
      return marketSectors;
    }

    return marketSectors.filter((sector) => sector.id === activeSectorId);
  }, [activeSectorId, marketSectors]);

  const subfieldOptions = useMemo(() => {
    const subfields = selectedSectors.flatMap((sector) =>
      sector.funds.map((fund) => fund.subfield)
    );

    return Array.from(new Set(subfields)).sort((left, right) =>
      left.localeCompare(right, "en-US")
    );
  }, [selectedSectors]);

  const visibleFunds = useMemo(() => {
    return selectedSectors
      .flatMap((sector) =>
        sector.funds.map((fund) => ({
          ...fund,
          sectorName: sector.name,
          sectorTone: sector.tone
        }))
      )
      .filter((fund) => activeSubfield === allSubfieldId || fund.subfield === activeSubfield)
      .sort((left, right) => getFundScore(right) - getFundScore(left));
  }, [activeSubfield, selectedSectors]);
  const technicalSignalRows = useMemo(() => {
    return visibleFunds
      .map((fund) => ({
        fund,
        signal: getTechnicalSignal(fund, technicalSignalConfig)
      }))
      .sort((left, right) => compareSignalRows(left, right, fundSortMode));
  }, [fundSortMode, technicalSignalConfig, visibleFunds]);
  const technicalSignalMap = useMemo(() => {
    return new Map(
      technicalSignalRows.map((item) => [
        `${item.fund.exchange}-${item.fund.code}`,
        item.signal
      ])
    );
  }, [technicalSignalRows]);
  const activeTechnicalSignals = technicalSignalRows.filter(
    (item) => item.signal.action !== "watch"
  );
  const buySignalCount = activeTechnicalSignals.filter(
    (item) => item.signal.action === "buy"
  ).length;
  const sellSignalCount = activeTechnicalSignals.filter(
    (item) => item.signal.action === "sell"
  ).length;
  const watchSignalCount = technicalSignalRows.filter(
    (item) => item.signal.action === "watch"
  ).length;
  const displayedTechnicalSignalRows = technicalSignalRows.filter(
    (item) => activeSignalFilter === allSignalFilterId || item.signal.action === activeSignalFilter
  );
  const displayedFundKeys = new Set(
    displayedTechnicalSignalRows.map((item) => `${item.fund.exchange}-${item.fund.code}`)
  );
  const displayedFunds = visibleFunds.filter((fund) =>
    displayedFundKeys.has(`${fund.exchange}-${fund.code}`)
  );
  const topBuySignal = technicalSignalRows.find((item) => item.signal.action === "buy") ?? null;
  const topSellSignal = technicalSignalRows.find((item) => item.signal.action === "sell") ?? null;
  const topWatchSignal = technicalSignalRows.find((item) => item.signal.action === "watch") ?? null;
  const signalFocus =
    topBuySignal ??
    topSellSignal ??
    topWatchSignal ??
    technicalSignalRows[0] ??
    null;
  const signalTotal = Math.max(technicalSignalRows.length, 1);
  const signalDistribution = [
    {
      id: "buy" as const,
      label: "Buy watch",
      count: buySignalCount,
      percent: (buySignalCount / signalTotal) * 100
    },
    {
      id: "sell" as const,
      label: "Sell watch",
      count: sellSignalCount,
      percent: (sellSignalCount / signalTotal) * 100
    },
    {
      id: "watch" as const,
      label: "Waiting for confirmation",
      count: watchSignalCount,
      percent: (watchSignalCount / signalTotal) * 100
    }
  ];

  const totalFundCount = marketSectors.reduce(
    (count, sector) => count + sector.funds.length,
    0
  );
  const allSubfields = new Set(
    marketSectors.flatMap((sector) => sector.funds.map((fund) => fund.subfield))
  );
  const positiveYearCount = marketSectors
    .flatMap((sector) => sector.funds)
    .filter((fund) => fund.trends.year.changePercent > 0).length;
  const strongestFund = [...visibleFunds].sort(
    (left, right) => right.trends.month.changePercent - left.trends.month.changePercent
  )[0];
  const selectedSectorLabel =
    activeSectorId === allSectorId
      ? "All sectors"
      : marketSectors.find((sector) => sector.id === activeSectorId)?.name ?? "All sectors";

  return (
    <div className="page-content ashare-page">
      <div className="topbar">
        <div>
          <p className="eyebrow">Hong Kong Sector Funds</p>
          <h2>Hong Kong ETF Fund Map</h2>
          <p className="topbar-copy">
            press slab and divide domain arrange Hong Kong stock hit the market ETF/index kind Fund, Overwrite
            <strong>Hang Seng Index, Hang Seng Tech, HSCEI, China assets, bonus High yield, Gold Bonds</strong>, each only Fund all reveal Weekly, Monthly, Past year tendency. 
          </p>
        </div>
        <div className="topbar-status-group">
          <span className="status-chip">
            <span className="status-dot" />
            {marketDataLabel}
          </span>
          <div className="topbar-mini-pills">
            <span className="topbar-mini-pill">Weekly</span>
            <span className="topbar-mini-pill">Monthly</span>
            <span className="topbar-mini-pill">{formatMarketUpdatedAt(marketDataState.updatedAt)}</span>
          </div>
        </div>
      </div>

      <section className="hero-panel ashare-hero-panel">
        <div>
          <p className="eyebrow">Sector Map</p>
          <h3>From sectors to subfields, then to representative ETFs</h3>
          <p className="hero-copy">
            The page follows a sector, subfield, index fund, and three-timeframe chart hierarchy. Use it
            to quickly compare the Hang Seng Index, Hang Seng Tech, HSCEI, high dividend, China assets,
            gold, and global themes. Charts prefer Tencent Hong Kong ETF daily K-lines; when the API is
            unavailable, a neutral waiting baseline is shown.
          </p>
          <div className="ashare-sector-switch" aria-label="HK sector filter">
            <button
              type="button"
              className={
                activeSectorId === allSectorId
                  ? "symbol-chip symbol-chip-active"
                  : "symbol-chip"
              }
              onClick={() => {
                setActiveSectorId(allSectorId);
                setActiveSubfield(allSubfieldId);
              }}
            >
              <strong>All sectors</strong>
              <span>{totalFundCount} representative funds</span>
            </button>
            {marketSectors.map((sector) => (
              <button
                key={sector.id}
                type="button"
                className={
                  activeSectorId === sector.id
                    ? "symbol-chip symbol-chip-active"
                    : "symbol-chip"
                }
                onClick={() => {
                  setActiveSectorId(sector.id);
                  setActiveSubfield(allSubfieldId);
                }}
              >
                <strong>{sector.shortName}</strong>
                <span>{sector.heatLabel}</span>
              </button>
            ))}
          </div>
        </div>
        <aside className="hero-badge ashare-hero-badge">
          <span>Current range</span>
          <strong>{selectedSectorLabel}</strong>
          <small>{visibleFunds.length} representative funds / {subfieldOptions.length} subfields</small>
        </aside>
      </section>

      <section className="stats-grid">
        <StatCard
          label="Overwrite slab"
          value={`${marketSectors.length}`}
          detail="permanent finger, state-owned enterprise, Technology, China assets, bonus High yield, Gold, Bonds, overseas"
          trend="neutral"
        />
        <StatCard
          label="Representative fund"
          value={`${totalFundCount}`}
          detail={`${allSubfields.size} subfields, Prefer Select trade/theme ETF`}
          trend="up"
        />
        <StatCard
          label="Buy watch"
          value={`${buySignalCount}`}
          detail="fall approach Support + MACD restore + Bollinger lower band Confluence"
          trend={buySignalCount > 0 ? "up" : "neutral"}
        />
        <StatCard
          label="Sell watch"
          value={`${sellSignalCount}`}
          detail="rise approach Resistance + MACD become cooler + Bollinger upper band Confluence"
          trend={sellSignalCount > 0 ? "down" : "neutral"}
        />
      </section>

      <section className="panel ashare-signal-panel">
        <SectionHeader
          eyebrow="Technical Signals"
          title="Support level Buy / Resistance level Sell Hint"
          description="use Past year Real month K relatively tendency calculate Support Resistance, MACD and Bollinger Bands; only have Price position and technology kinetic energy at the same time satisfy when just now enter Buy/Sell watch tabulate. "
        />
        <div className="ashare-signal-command-center">
          <article className={`ashare-signal-focus-card ${
            signalFocus ? getSignalActionClass(signalFocus.signal.action) : "ashare-signal-watch"
          }`}>
            <div className="ashare-signal-focus-copy">
              <span>Current most the pay attention to</span>
              <h4>{signalFocus ? signalFocus.fund.name : "No funds"}</h4>
              <p>
                {signalFocus
                  ? `${getSignalActionLabel(signalFocus.signal.action)}  |  ${signalFocus.fund.sectorName} / ${signalFocus.fund.subfield}`
                  : "Current filter range None can reveal signal"}
              </p>
            </div>
            <div className="ashare-signal-focus-score">
              <span>Score</span>
              <strong>{signalFocus ? signalFocus.signal.score : "--"}</strong>
            </div>
            {signalFocus ? (
              <div className="ashare-signal-focus-next">
                <span>Next step</span>
                <p>{signalFocus.signal.summary}</p>
              </div>
            ) : null}
          </article>

          <article className="ashare-signal-distribution-card">
            <div className="ashare-signal-distribution-head">
              <span>Signal distribution</span>
              <strong>{technicalSignalRows.length} only Fund</strong>
            </div>
            <div className="ashare-signal-distribution-bars">
              {signalDistribution.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ashare-signal-distribution-item ${getSignalActionClass(item.id)}`}
                  onClick={() => setActiveSignalFilter(item.id)}
                >
                  <span>
                    {item.label}
                    <b>{item.count}</b>
                  </span>
                  <i style={getSignalWidthStyle(item.percent)} />
                </button>
              ))}
            </div>
          </article>
        </div>
        <div className="ashare-signal-filter-row" aria-label="technology Signal filter">
          <div className="ashare-signal-filter-group">
            <span>Signal filter</span>
            {[
              { id: "all" as const, label: "All", count: technicalSignalRows.length },
              { id: "buy" as const, label: "Buy watch", count: buySignalCount },
              { id: "sell" as const, label: "Sell watch", count: sellSignalCount },
              { id: "watch" as const, label: "Waiting for confirmation", count: watchSignalCount }
            ].map((filter) => (
              <button
                key={filter.id}
                type="button"
                className={
                  activeSignalFilter === filter.id
                    ? "time-chip time-chip-active"
                    : "time-chip"
                }
                onClick={() => setActiveSignalFilter(filter.id)}
              >
                {filter.label}  |  {filter.count}
              </button>
            ))}
          </div>
          <div className="ashare-signal-filter-group">
            <span>Sort</span>
            {fundSortOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                className={fundSortMode === option.id ? "time-chip time-chip-active" : "time-chip"}
                onClick={() => setFundSortMode(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="ashare-signal-config-panel">
          <div className="ashare-signal-config-head">
            <div>
              <p className="eyebrow">Rule Tuning</p>
              <h4>Signal parameter configuration</h4>
              <p className="muted">
                parameter exceed spacious, Hint amount exceed many; parameter exceed strict, signal more young but Confluence Quality more high. 
              </p>
            </div>
            <button
              type="button"
              className="action-button action-button-ghost"
              onClick={() => setTechnicalSignalConfig(defaultTechnicalSignalConfig)}
            >
              Restore defaults
            </button>
          </div>

          <div className="ashare-signal-config-grid">
            <label className="ashare-config-field">
              <span>Support tolerance</span>
              <strong>{technicalSignalConfig.supportTolerancePercent.toFixed(1)}%</strong>
              <input
                type="range"
                min="0.5"
                max="5"
                step="0.1"
                value={technicalSignalConfig.supportTolerancePercent}
                onChange={(event) =>
                  updateTechnicalSignalConfig(
                    "supportTolerancePercent",
                    Number(event.currentTarget.value)
                  )
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>Resistance tolerance</span>
              <strong>{technicalSignalConfig.resistanceTolerancePercent.toFixed(1)}%</strong>
              <input
                type="range"
                min="0.5"
                max="5"
                step="0.1"
                value={technicalSignalConfig.resistanceTolerancePercent}
                onChange={(event) =>
                  updateTechnicalSignalConfig(
                    "resistanceTolerancePercent",
                    Number(event.currentTarget.value)
                  )
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>Support lookback</span>
              <strong>{technicalSignalConfig.supportLookback}M</strong>
              <input
                type="range"
                min="3"
                max="12"
                step="1"
                value={technicalSignalConfig.supportLookback}
                onChange={(event) =>
                  updateTechnicalSignalConfig("supportLookback", Number(event.currentTarget.value))
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>Resistance lookback</span>
              <strong>{technicalSignalConfig.resistanceLookback}M</strong>
              <input
                type="range"
                min="3"
                max="12"
                step="1"
                value={technicalSignalConfig.resistanceLookback}
                onChange={(event) =>
                  updateTechnicalSignalConfig(
                    "resistanceLookback",
                    Number(event.currentTarget.value)
                  )
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>BOLL period</span>
              <strong>{technicalSignalConfig.bollingerPeriod}M</strong>
              <input
                type="range"
                min="3"
                max="12"
                step="1"
                value={technicalSignalConfig.bollingerPeriod}
                onChange={(event) =>
                  updateTechnicalSignalConfig("bollingerPeriod", Number(event.currentTarget.value))
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>BOLL deviation</span>
              <strong>{technicalSignalConfig.bollingerDeviation.toFixed(1)}</strong>
              <input
                type="range"
                min="1.2"
                max="2.5"
                step="0.1"
                value={technicalSignalConfig.bollingerDeviation}
                onChange={(event) =>
                  updateTechnicalSignalConfig(
                    "bollingerDeviation",
                    Number(event.currentTarget.value)
                  )
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>MACD fast line</span>
              <strong>{technicalSignalConfig.macdFastPeriod}M</strong>
              <input
                type="range"
                min="2"
                max="8"
                step="1"
                value={technicalSignalConfig.macdFastPeriod}
                onChange={(event) =>
                  updateTechnicalSignalConfig("macdFastPeriod", Number(event.currentTarget.value))
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>MACD slow line</span>
              <strong>{technicalSignalConfig.macdSlowPeriod}M</strong>
              <input
                type="range"
                min="3"
                max="12"
                step="1"
                value={technicalSignalConfig.macdSlowPeriod}
                onChange={(event) =>
                  updateTechnicalSignalConfig("macdSlowPeriod", Number(event.currentTarget.value))
                }
              />
            </label>
            <label className="ashare-config-field">
              <span>MACD signal line</span>
              <strong>{technicalSignalConfig.macdSignalPeriod}M</strong>
              <input
                type="range"
                min="2"
                max="8"
                step="1"
                value={technicalSignalConfig.macdSignalPeriod}
                onChange={(event) =>
                  updateTechnicalSignalConfig("macdSignalPeriod", Number(event.currentTarget.value))
                }
              />
            </label>
          </div>
        </div>
        <div className="ashare-signal-rule-grid">
          <article>
            <span>Buy watch rules</span>
            <strong>fall approach Support + Bollinger lower band + MACD restore</strong>
            <p>
              Distance to support not Above {technicalSignalConfig.supportTolerancePercent}%; 
              Current value Near lower Bollinger band; MACD histogramform diagram make better or weaken Convergence. 
            </p>
          </article>
          <article>
            <span>Sell watch rules</span>
            <strong>rise approach Resistance + Bollinger upper band + MACD become cooler</strong>
            <p>
              Distance to resistance not Above {technicalSignalConfig.resistanceTolerancePercent}%; 
              Current value Near upper Bollinger band; MACD histogramform diagram revolve weak or rapid thread Below signal thread. 
            </p>
          </article>
          <article>
            <span>Parameters</span>
            <strong>
              MACD {technicalSignalConfig.macdFastPeriod}/
              {technicalSignalConfig.macdSlowPeriod}/
              {technicalSignalConfig.macdSignalPeriod}  |  BOLL {technicalSignalConfig.bollingerPeriod}M
            </strong>
            <p>
              Support/Resistance lookback {technicalSignalConfig.supportLookback}M; 
              Bollinger Bands multiple {technicalSignalConfig.bollingerDeviation.toFixed(1)}. 
            </p>
          </article>
        </div>

        {displayedTechnicalSignalRows.length > 0 ? (
          <div className="ashare-signal-grid">
            {displayedTechnicalSignalRows.map(({ fund, signal }) => (
              <Link
                key={`${fund.exchange}-${fund.code}-${signal.action}`}
                to={`/hk-sector-funds/${fund.code}`}
                className={`ashare-signal-card ${getSignalActionClass(signal.action)}`}
              >
                <div className="ashare-signal-ribbon">{getSignalActionLabel(signal.action)}</div>
                <div className="ashare-signal-card-head">
                  <div>
                    <span>{getSignalActionLabel(signal.action)}</span>
                    <h4>{fund.name}</h4>
                    <p className="muted">
                      {fund.sectorName}  |  {fund.subfield}  |  {fund.code}
                    </p>
                  </div>
                  <strong>{signal.score}</strong>
                </div>
                <p className="ashare-signal-summary">{signal.summary}</p>
                <p className="ashare-signal-detail">{signal.detail}</p>
                <FundTechnicalSignalChart
                  values={fund.trends.year.series}
                  action={signal.action}
                  support={signal.support}
                  resistance={signal.resistance}
                  bollingerUpper={signal.bollingerUpper}
                  bollingerMiddle={signal.bollingerMiddle}
                  bollingerLower={signal.bollingerLower}
                />
                <div className="ashare-signal-metrics">
                  <span>Support {formatTechnicalValue(signal.support)}</span>
                  <span>Resistance {formatTechnicalValue(signal.resistance)}</span>
                  <span>MACD {signal.macdHistogram.toFixed(2)}</span>
                  <span>
                    {getMarketSourceLabel(fund.market?.source)}  |  {formatMarketDate(fund.market?.latestDate)}
                  </span>
                </div>
                <div className="ashare-check-grid">
                  {getPrimaryChecks(signal).map((check) => (
                    <span
                      key={check.id}
                      className={check.passed ? "ashare-check-pass" : "ashare-check-fail"}
                      title={check.detail}
                    >
                    {check.passed ? "✓" : "x"} {check.label}
                  </span>
                  ))}
                </div>
                <span className="action-button ashare-detail-link">
                  View full chart
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="ashare-signal-empty">
            <strong>Current filter range None purchase and sale Confluence signal</strong>
            <p className="muted">
              Description Current Fund No at the same time touch attain Support/Resistance, Bollinger Bands and MACD condition; Can Switch slab or Waiting next net value Update. 
            </p>
          </div>
        )}
      </section>

      <section className="content-grid two-columns ashare-main-grid">
        <div className="panel accent-panel">
          <SectionHeader
            eyebrow="Subfields"
            title="divide domain filter"
            description="press select slab movement Convergence divide direction; Hong Kong stock can direct definitely to Hang Seng Tech, HSCEI, High dividend, Gold, Bonds wait for direction. "
          />
          <div className="ashare-subfield-grid">
            <button
              type="button"
              className={
                activeSubfield === allSubfieldId
                  ? "time-chip time-chip-active"
                  : "time-chip"
              }
              onClick={() => setActiveSubfield(allSubfieldId)}
            >
              All subfields
            </button>
            {subfieldOptions.map((subfield) => (
              <button
                key={subfield}
                type="button"
                className={
                  activeSubfield === subfield
                    ? "time-chip time-chip-active"
                    : "time-chip"
                }
                onClick={() => setActiveSubfield(subfield)}
              >
                {subfield}
              </button>
            ))}
          </div>
        </div>

        <div className="panel ashare-note-panel">
          <SectionHeader
            eyebrow="Read Me"
            title="tendency bore Description"
            description="each only Fund unify reveal Weekly, Monthly, Past year three Cyclicals; Real market data Uses exchange ETF K thread and unify convert for relatively tendency. "
          />
          <div className="ashare-period-legend">
            {fundTrendPeriods.map((period) => (
              <span key={period.id}>
                <b>{period.shortLabel}</b>
                {period.label}
              </span>
            ))}
          </div>
          <p className="ashare-data-note">{marketDataNote}</p>
        </div>
      </section>

      <section className="panel">
        <SectionHeader
          eyebrow="Representative Funds"
          title="Representative sector index funds"
          description={`press comprehensive Momentum Sort: Past year weight 40%, Monthly 35%, Weekly 25%; Current reveal ${displayedFunds.length} / ${visibleFunds.length} only Fund. `}
        />
        <div className="ashare-fund-grid">
          {displayedFunds.map((fund) => {
            const dominantPeriod = getDominantPeriod(fund);
            const dominantLabel =
              fundTrendPeriods.find((period) => period.id === dominantPeriod)?.label ?? "Weekly";
            const technicalSignal =
              technicalSignalMap.get(`${fund.exchange}-${fund.code}`) ??
              getTechnicalSignal(fund, technicalSignalConfig);

            return (
              <Link
                key={`${fund.exchange}-${fund.code}`}
                to={`/hk-sector-funds/${fund.code}`}
                className="ashare-fund-card"
              >
                <div className="ashare-fund-head">
                  <div>
                    <span className="pill">{fund.sectorName}</span>
                    <h4>{fund.name}</h4>
                    <p className="muted">
                      {fund.exchange}  |  {fund.code}  |  {fund.provider}
                    </p>
                  </div>
                  <div className="ashare-fund-score">
                    <span>{dominantLabel}</span>
                    <strong className={getTrendClassName(fund.trends[dominantPeriod].changePercent)}>
                      {formatSignedPercent(fund.trends[dominantPeriod].changePercent)}
                    </strong>
                  </div>
                </div>

                <div className="ashare-fund-meta">
                  <div>
                    <span>divide domain</span>
                    <strong>{fund.subfield}</strong>
                  </div>
                  <div>
                    <span>Tracked index</span>
                    <strong>{fund.indexName}</strong>
                  </div>
                  <div>
                    <span>Latest close</span>
                    <strong>{formatHkPrice(fund.market?.latestClose)}</strong>
                  </div>
                  <div>
                    <span>Market date</span>
                    <strong>{formatMarketDate(fund.market?.latestDate)}</strong>
                  </div>
                </div>

                <p className="ashare-fund-focus">{fund.focus}</p>

                <div className={`ashare-fund-tech ${getSignalActionClass(technicalSignal.action)}`}>
                  <div>
                    <span>{technicalSignal.title}</span>
                    <strong>{getSignalActionLabel(technicalSignal.action)}</strong>
                  </div>
                  <p>{technicalSignal.detail}</p>
                  <FundTechnicalSignalChart
                    values={fund.trends.year.series}
                    action={technicalSignal.action}
                    support={technicalSignal.support}
                    resistance={technicalSignal.resistance}
                    bollingerUpper={technicalSignal.bollingerUpper}
                    bollingerMiddle={technicalSignal.bollingerMiddle}
                    bollingerLower={technicalSignal.bollingerLower}
                  />
                  <div className="ashare-fund-tech-strip">
                    <span>Support {formatTechnicalValue(technicalSignal.support)}</span>
                    <span>Resistance {formatTechnicalValue(technicalSignal.resistance)}</span>
                    <span>MACD {technicalSignal.macdHistogram.toFixed(2)}</span>
                    <span>{getMarketSourceLabel(fund.market?.source)}  |  {fund.market?.sampleCount ?? 0}K</span>
                  </div>
                  <div className="ashare-check-grid">
                    {getPrimaryChecks(technicalSignal).map((check) => (
                      <span
                        key={check.id}
                        className={check.passed ? "ashare-check-pass" : "ashare-check-fail"}
                        title={check.detail}
                      >
                        {check.passed ? "✓" : "x"} {check.label}
                      </span>
                    ))}
                  </div>
                  {technicalSignal.action === "watch" ? (
                    <div className="ashare-check-details">
                      <span className="ashare-check-details-title">Sell condition Watch</span>
                      <div className="ashare-check-grid">
                        {getSecondaryChecks(technicalSignal).map((check) => (
                          <span
                            key={check.id}
                            className={check.passed ? "ashare-check-pass" : "ashare-check-fail"}
                            title={check.detail}
                          >
                            {check.passed ? "✓" : "x"} {check.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <span className="action-button ashare-detail-link">
                    Open details
                  </span>
                </div>

                <div className="ashare-trend-grid">
                  {fundTrendPeriods.map((period) => {
                    const trend = fund.trends[period.id];

                    return (
                      <div key={period.id} className="ashare-trend-card">
                        <div className="ashare-trend-card-head">
                          <span>{period.label}</span>
                          <strong className={getTrendClassName(trend.changePercent)}>
                            {formatSignedPercent(trend.changePercent)}
                          </strong>
                        </div>
                        <FundTrendSparkline
                          values={trend.series}
                          changePercent={trend.changePercent}
                        />
                        <p>{trend.signal}</p>
                      </div>
                    );
                  })}
                </div>

                <p className="ashare-risk-note">
                  <span>Risk</span>
                  {fund.riskNote}
                </p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
