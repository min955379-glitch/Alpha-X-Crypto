export type HkFundTrendPeriod = "week" | "month" | "year";

export type HkFundTrend = {
  changePercent: number;
  signal: string;
  series: number[];
};

export type HkFundMarketSnapshot = {
  source: "live" | "cache" | "fallback";
  latestDate: string | null;
  latestClose: number | null;
  sampleCount: number;
  updatedAt: string | null;
};

export type HkSectorFund = {
  code: string;
  name: string;
  provider: string;
  exchange: "HKEX";
  indexName: string;
  subfield: string;
  focus: string;
  riskNote: string;
  trends: Record<HkFundTrendPeriod, HkFundTrend>;
  market?: HkFundMarketSnapshot;
};

export type HkSector = {
  id: string;
  name: string;
  shortName: string;
  description: string;
  heatLabel: string;
  tone: "active" | "warm" | "cool";
  funds: HkSectorFund[];
};

export const hkFundTrendPeriods: Array<{
  id: HkFundTrendPeriod;
  label: string;
  shortLabel: string;
}> = [
  { id: "week", label: "Weekly", shortLabel: "W" },
  { id: "month", label: "Monthly", shortLabel: "M" },
  { id: "year", label: "Past year", shortLabel: "12M" }
];

export const hkFundDataNote =
  "built-in Hong Kong stock ETF Fund pond only use in slab/divide domain classify; tendency Must by Tencent Hong Kong stock ETF day K or Cached real market data Overwrite, API Unavailable when only reveal Waiting for real market data of Neutral baseline. ";

function buildFallbackTrend(periodName: string): HkFundTrend {
  const pointCount = periodName === "Past year" ? 12 : 7;

  return {
    changePercent: 0,
    signal: `${periodName}Waiting for real market data`,
    series: Array.from({ length: pointCount }, () => 100)
  };
}

function buildFallbackTrends(): Record<HkFundTrendPeriod, HkFundTrend> {
  return {
    week: buildFallbackTrend("Weekly"),
    month: buildFallbackTrend("Monthly"),
    year: buildFallbackTrend("Past year")
  };
}

export const hkSectorFunds: HkSector[] = [
  {
    id: "broad-base",
    name: "HK broad market",
    shortName: "Broad market",
    description: "Overwrite Hang Seng Index, HSCEI and MSCI China, is Watch Hong Kong stock whole entity Risk have a special liking of core anchor point. ",
    heatLabel: "permanent finger/state-owned enterprise",
    tone: "cool",
    funds: [
      {
        code: "02800",
        name: "Tracker Fund",
        provider: "State Street Global Advisors",
        exchange: "HKEX",
        indexName: "Hang Seng Index",
        subfield: "Hang Seng Index",
        focus: "Track Hong Kong blue chip core property, Suitable one's conduct Hong Kong stock see tray beta center. ",
        riskNote: "Financials, Internet and real estate weight change will influence index flexibility. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03115",
        name: "iShares Hang Seng Index",
        provider: "iShares",
        exchange: "HKEX",
        indexName: "Hang Seng Index",
        subfield: "Hang Seng Index",
        focus: "Hang Seng Index low cost substitute, use in and Tracker Fund cross compare flowing and Track deviate. ",
        riskNote: "and Tracker Fund hold a portfolio of shares height similar, Configuration when avert repeat expose. ",
        trends: buildFallbackTrends()
      },
      {
        code: "02828",
        name: "Hang Seng China Enterprises",
        provider: "Hang Seng Investment",
        exchange: "HKEX",
        indexName: "Hang Seng China Enterprises Index",
        subfield: "HSCEI",
        focus: "Overwrite H thigh large China company, is south direction Capital Watch China assets Risk have a special liking of in common usage tool. ",
        riskNote: "Financials, energy sources, telecommunications and Internet faucet weight compare high. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03167",
        name: "ICBC CSOP China",
        provider: "ICBC CSOP",
        exchange: "HKEX",
        indexName: "MSCI China Index",
        subfield: "MSCI China",
        focus: "Overwrite offshore China assets, easy to and Hang Seng Index and HSCEI make style contrast. ",
        riskNote: "receive in general Internet and offshore China assets valuation Volatility influence more clear. ",
        trends: buildFallbackTrends()
      }
    ]
  },
  {
    id: "technology",
    name: "Technology and internet",
    shortName: "Technology",
    description: "focus Hang Seng Tech, platform Internet, AI and semiconductor, is Hong Kong stock flexibility Highest of direction. ",
    heatLabel: "permanent branch of study/platform",
    tone: "active",
    funds: [
      {
        code: "03033",
        name: "CSOP Hang Seng Tech",
        provider: "CSOP",
        exchange: "HKEX",
        indexName: "Hang Seng Tech Index",
        subfield: "Hang Seng Tech",
        focus: "Track Hong Kong stock Technology faucet, Suitable Watch Internet, hardware and AI theme of Confluence. ",
        riskNote: "valuation flexibility high, receive overseas interest rate, oversee expect and profit cash influence see. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03067",
        name: "iShares Hang Seng Tech",
        provider: "iShares",
        exchange: "HKEX",
        indexName: "Hang Seng Tech Index",
        subfield: "Hang Seng Tech",
        focus: "Hang Seng Tech Index another only core ETF, use in compare similar goods flowing. ",
        riskNote: "and Hang Seng Tech similar ETF match up degree high, take note of control theme concentrate degree. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03032",
        name: "Hang Seng TechETF",
        provider: "Hang Seng Investment",
        exchange: "HKEX",
        indexName: "Hang Seng Tech Index",
        subfield: "Hang Seng Tech",
        focus: "Hang Seng Investment under the banner of permanent branch of study goods, replenish Watch Hong Kong stock Technology race course Capital have a special liking. ",
        riskNote: "theme concentrate and Volatility see, Suitable matching Support/Resistance signal make Position control. ",
        trends: buildFallbackTrends()
      },
      {
        code: "02837",
        name: "GXHang Seng Tech",
        provider: "Global X",
        exchange: "HKEX",
        indexName: "Hang Seng Tech Index",
        subfield: "Hang Seng Tech",
        focus: "Global X Hang Seng Tech goods, easy to at different publisher between make deal substitute for. ",
        riskNote: "flowing and purchase and sale Spread Need combine Turnover Watch. ",
        trends: buildFallbackTrends()
      }
    ]
  },
  {
    id: "china-core",
    name: "China assets",
    shortName: "China",
    description: "Overwrite A50, CSI 300, short name for Shanghai Shenzhen and Hong Kong classifier for an activity and China core property, is Hong Kong stock hit the market Renminbi/Hong Kong currency ETF of important Partial. ",
    heatLabel: "A50 / CSI 300",
    tone: "warm",
    funds: [
      {
        code: "02822",
        name: "CSOP A50",
        provider: "CSOP",
        exchange: "HKEX",
        indexName: "FTSE China A50 Index",
        subfield: "A50",
        focus: "Hong Kong stock marketplace deal A thigh see Panlong district of Kunming city suffix for nouns of representative tool, in common usage in overseas Capital Watch A thigh Risk have a special liking. ",
        riskNote: "receive A thigh Large-cap blue chips and Renminbi exchange rate influence. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03188",
        name: "ChinaAMC CSI 300",
        provider: "ChinaAMC Hong Kong",
        exchange: "HKEX",
        indexName: "CSI 300 Index",
        subfield: "CSI 300",
        focus: "Hong Kong stock hit the marketCSI 300 ETF, use in offshore marketplace Configuration A thigh core property. ",
        riskNote: "and A thighCSI 300 ETF high related, require pay attention to exchange rate and deal time interval difference. ",
        trends: buildFallbackTrends()
      },
      {
        code: "02846",
        name: "iShares CSI 300",
        provider: "iShares",
        exchange: "HKEX",
        indexName: "CSI 300 Index",
        subfield: "CSI 300",
        focus: "iShares under the banner ofCSI 300goods, Suitable compare different publisher of Track efficiency. ",
        riskNote: "ground floor Risk still main come from A thigh see tray weight thigh. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03040",
        name: "GXChina",
        provider: "Global X",
        exchange: "HKEX",
        indexName: "MSCI China Index",
        subfield: "China core",
        focus: "Overwrite China core property, combine Hong Kong stock and in general expose. ",
        riskNote: "style Switch when might and Hang Seng Index appear specific to a particular stage deviate. ",
        trends: buildFallbackTrends()
      }
    ]
  },
  {
    id: "income",
    name: "Dividend and high yield",
    shortName: "High yield",
    description: "Overwrite Hang Seng High dividend, Hong Kong high yield and defense kind property, Suitable Watch Hong Kong stock bonus style. ",
    heatLabel: "dividend/defense",
    tone: "cool",
    funds: [
      {
        code: "03110",
        name: "GXHang Seng High dividend lead",
        provider: "Global X",
        exchange: "HKEX",
        indexName: "Hang Seng High Dividend Yield Index",
        subfield: "High dividend",
        focus: "focus Hong Kong stock High dividend property, is bonus style and defense Configuration of representative. ",
        riskNote: "to interest rate, tributary breath stability and trade concentrate degree sensitive. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03070",
        name: "Ping An Hong Kong High Yield",
        provider: "Ping An Asset Management",
        exchange: "HKEX",
        indexName: "Hong Kong High Dividend Index",
        subfield: "Hong Kong high yield",
        focus: "bias Local High yield property, Suitable Watch defense and Return mold Capital have a special liking. ",
        riskNote: "real estate, public and Financials weight change will influence net value stability. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03403",
        name: "ChinaAMC Hang Seng ESG",
        provider: "ChinaAMC Hong Kong",
        exchange: "HKEX",
        indexName: "Hang Seng ESG increase index",
        subfield: "ESG",
        focus: "handle two or more responsibilities at the same time Hang Seng weight and ESG factor, Suitable one's conduct low-carbon/govern style Watch. ",
        riskNote: "factor filter will lead to and Hang Seng Index exist Track difference. ",
        trends: buildFallbackTrends()
      }
    ]
  },
  {
    id: "global-hedge",
    name: "Global and safe haven",
    shortName: "Global",
    description: "Overwrite Gold, beautiful debt, NASDAQ, Asia debt wait for Hong Kong stock hit the market ETF, use in Watch step across marketplace defense and overseas property Configuration. ",
    heatLabel: "Gold/Bonds",
    tone: "warm",
    funds: [
      {
        code: "02840",
        name: "SPDRgoldETF",
        provider: "SPDR",
        exchange: "HKEX",
        indexName: "Spot gold",
        subfield: "Gold",
        focus: "Hong Kong stock marketplace most tool representativeness of Gold ETF, use in flee from danger harmonious currency unit reality interest rate Watch. ",
        riskNote: "receive American dollar, reality interest rate and gold particle used between an adverb and a verb or adjective Volatility influence, and rights property correlation compare low. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03081",
        name: "Value Gold",
        provider: "Value Partners",
        exchange: "HKEX",
        indexName: "Gold Price",
        subfield: "Gold",
        focus: "Gold theme substitute for goods, replenish Watch precious metal flee from danger requirement. ",
        riskNote: "require pay attention to purchase and sale Spread and Trade active degree. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03141",
        name: "ChinaAMC Asia Bond",
        provider: "ChinaAMC Hong Kong",
        exchange: "HKEX",
        indexName: "Asia Investment Grade Bond Index",
        subfield: "Bonds",
        focus: "Hong Kong stock hit the market Asia Bonds ETF, one's conduct rights Volatility under of defense Watch. ",
        riskNote: "receive American dollar interest rate, trustworthiness sharp used in | and exchange rate Volatility influence. ",
        trends: buildFallbackTrends()
      },
      {
        code: "03086",
        name: "ChinaAMC Nasdaq",
        provider: "ChinaAMC Hong Kong",
        exchange: "HKEX",
        indexName: "Nasdaq-100 Index",
        subfield: "US technology",
        focus: "Hong Kong stock marketplace deal US technology property of representative tool. ",
        riskNote: "receive US technology valuation, American dollar interest rate and Hong Kong stock deal time interval difference influence. ",
        trends: buildFallbackTrends()
      }
    ]
  }
];
