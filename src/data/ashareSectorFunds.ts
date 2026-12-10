export type FundTrendPeriod = "week" | "month" | "year";

export type FundTrend = {
  changePercent: number;
  signal: string;
  series: number[];
};

export type AShareSectorFund = {
  code: string;
  name: string;
  provider: string;
  exchange: "SSE" | "SZSE";
  indexName: string;
  subfield: string;
  focus: string;
  riskNote: string;
  trends: Record<FundTrendPeriod, FundTrend>;
};

export type AShareSector = {
  id: string;
  name: string;
  shortName: string;
  description: string;
  heatLabel: string;
  tone: "active" | "warm" | "cool";
  funds: AShareSectorFund[];
};

export const fundTrendPeriods: Array<{
  id: FundTrendPeriod;
  label: string;
  shortLabel: string;
}> = [
  { id: "week", label: "Weekly", shortLabel: "W" },
  { id: "month", label: "Monthly", shortLabel: "M" },
  { id: "year", label: "Past year", shortLabel: "12M" }
];

export const ashareFundDataNote =
  "built-in Representative fund pond only use in slab/divide domain classify; tendency Must by Sina finance and economics ETF day K or Cached real market data Overwrite, API Unavailable when only reveal Waiting for real market data of Neutral baseline. ";

const ashareSectorFundCatalog: AShareSector[] = [
  {
    id: "broad-base",
    name: "Broad market core",
    shortName: "Broad market",
    description: "Overwrite short name for Shanghai deep core property, Mid-cap growth, begin an undertaking catch sight of in a doorway and branch of study initiate catch sight of in a doorway, is Watch A thigh whole entity Risk have a special liking of anchor point. ",
    heatLabel: "Market base position",
    tone: "cool",
    funds: [
      {
        code: "510300",
        name: "CSI 300ETF",
        provider: "Huatai-PineBridge",
        exchange: "SSE",
        indexName: "CSI 300 Index",
        subfield: "Large-cap blue chips",
        focus: "Track short name for Shanghai deep two market core faucet, Suitable one's conduct A thigh beta center. ",
        riskNote: "to Financials, Consumer, Manufacturing faucet weight sensitive, style bias see tray value. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "510500",
        name: "CSI 500ETF",
        provider: "Southern Asset Management",
        exchange: "SSE",
        indexName: "CSI 500 Index",
        subfield: "Mid-cap growth",
        focus: "representative middle game Manufacturing and mature spread, flexibility AboveCSI 300. ",
        riskNote: "convection move nature breeze danger have a special liking more sensitive, curve remove regular more rapid. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159915",
        name: "begin an undertaking catch sight of in a doorwayETF",
        provider: "E Fund",
        exchange: "SZSE",
        indexName: "ChiNext Index",
        subfield: "Growth leaders",
        focus: "concentrate New energy, Healthcare and Technology growth thigh, in common usage in Watch mature style Risk have a special liking. ",
        riskNote: "to interest rate, profit expect and race course Crowded degree height sensitive. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159949",
        name: "ChiNext 50ETF",
        provider: "magnificent safe",
        exchange: "SZSE",
        indexName: "ChiNext 50index",
        subfield: "ChiNext 50",
        focus: "focus begin an undertaking catch sight of in a doorway midstream move nature and mature attribute more strong of 50 only faucet, is begin an undertaking catch sight of in a doorway flexibility increase register. ",
        riskNote: "faucet concentrate degree more high, New energy, Healthcare and Technology faucet Volatility will quilt enlarge. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159967",
        name: "initiate matureETF",
        provider: "ChinaAMC",
        exchange: "SZSE",
        indexName: "begin an undertaking catch sight of in a doorway Momentum mature index",
        subfield: "ChiNext growth",
        focus: "bias begin an undertaking catch sight of in a doorway high mature and Momentum factor, Suitable Watch mature thigh spread strength. ",
        riskNote: "factor attribute more strong, Market Switch to value or bonus when might outstanding run lose. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "588000",
        name: "STAR 50ETF",
        provider: "ChinaAMC",
        exchange: "SSE",
        indexName: "SSE STAR 50 Index",
        subfield: "Hard technology",
        focus: "focus semiconductor, Innovative drugs, high-end equipment wait for branch of study initiate faucet. ",
        riskNote: "valuation flexibility high, profit cash and policy expect change will enlarge Volatility. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "588080",
        name: "branch of study initiate catch sight of in a doorway50ETF",
        provider: "E Fund",
        exchange: "SSE",
        indexName: "SSE STAR 50 Index",
        subfield: "STAR 50",
        focus: "same TrackSTAR 50, use in and ChinaAMCSTAR 50ETFcross Watch scale, flowing and Track deviate. ",
        riskNote: "and similarSTAR 50goods hold a portfolio of shares height match up, Configuration when take note of avert repeat expose. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "588800",
        name: "STAR 100ETF",
        provider: "ChinaAMC",
        exchange: "SSE",
        indexName: "SSE STAR 100 Index",
        subfield: "STAR 100",
        focus: "Overwrite branch of study initiate catch sight of in a doorway in small market capitalization mature company, compareSTAR 50more can Watch spread Market. ",
        riskNote: "in small market capitalization weight more high, flowing and achievement Volatility regular Greater thanSTAR 50. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "588200",
        name: "STAR and ChiNext 50ETF",
        provider: "Harvest",
        exchange: "SSE",
        indexName: "in certificateSTAR and ChiNext 50index",
        subfield: "STAR and ChiNext 50",
        focus: "at the same time Overwrite branch of study initiate catch sight of in a doorway and begin an undertaking catch sight of in a doorway faucet, is two initiate core property of one basket act on behalf of sb in a responsible position. ",
        riskNote: "combine begin an undertaking catch sight of in a doorway and branch of study initiate catch sight of in a doorway high beta characteristic, curve remove control need compare Broad market more strict. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159781",
        name: "two initiate50ETF",
        provider: "E Fund",
        exchange: "SZSE",
        indexName: "in certificateSTAR and ChiNext 50index",
        subfield: "STAR and ChiNext 50",
        focus: "deep market two initiate50representative goods, easy to be present inward flowing move nature and Rate between make substitute for compare. ",
        riskNote: "andSTAR and ChiNext 50similar ETF hold a portfolio of shares approach, more multipurpose in goods Dimension compare and non- add style expose. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "consumption",
    name: "Consumer sector",
    shortName: "Consumer",
    description: "put Consumer tear open succeed baijiu, Food and beverage, Staples, household electric appliance and trip, easy to differentiate certainly choose, defense and available Consumer flexibility. ",
    heatLabel: "baijiu/recover",
    tone: "active",
    funds: [
      {
        code: "512690",
        name: "wineETF",
        provider: "Penghua",
        exchange: "SSE",
        indexName: "in certificate wine index",
        subfield: "Baijiu sector",
        focus: "baijiu weight concentrate, is Consumer sector in profit Quality and valuation restore of high sensitive representative. ",
        riskNote: "hold a portfolio of shares concentrate degree high, irrigation ditch property or cash held in reserve and public holiday move melt will outstanding influence tendency. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "515170",
        name: "Food and beverageETF",
        provider: "Huabao",
        exchange: "SSE",
        indexName: "in certificate divide Food and beverage industry theme index",
        subfield: "Food and beverage",
        focus: "Overwrite baijiu, seasoning, dairy products and leisure foodstuff, compare single baijiu more scatter. ",
        riskNote: "in equilibrium cost recover and Cost end change sensitive, flexibility weak in pure white wine. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159928",
        name: "ConsumerETF",
        provider: "China Universal",
        exchange: "SZSE",
        indexName: "in certificate Staples index",
        subfield: "Staples",
        focus: "partial to article drink and day-to-day Consumer, defense attribute strong in available Consumer. ",
        riskNote: "rise flexibility depend on faucet valuation restore, trade wheel move slow when easy harsh and unreasonable tray. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159996",
        name: "household electric applianceETF",
        provider: "Guotai",
        exchange: "SZSE",
        indexName: "in certificate all finger domestic electric appliance index",
        subfield: "Home appliances",
        focus: "representative exit chain, real estate after Cyclicals and High dividend Consumer Manufacturing. ",
        riskNote: "receive real estate sell, exchange rate and raw and semifinished materials Cost influence comparatively large. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "healthcare",
    name: "Healthcare and medical",
    shortName: "Healthcare",
    description: "break up into parts Healthcare leaders, Medical services, Medical devices, Innovative drugs, traditional Chinese medical science medicine/traditional Chinese medicine, Biopharma and Vaccines, Watch policy suppress after of valuation restore. ",
    heatLabel: "valuation restore",
    tone: "warm",
    funds: [
      {
        code: "512010",
        name: "HealthcareETF",
        provider: "E Fund",
        exchange: "SSE",
        indexName: "CSI 300Healthcare hygienic index",
        subfield: "Healthcare leaders",
        focus: "bias see market capitalization Healthcare leaders, is Healthcare slab low Volatility core representative. ",
        riskNote: "centralized procurement, medical insurance control cost and achievement cash rhythm will influence valuation flexibility. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512170",
        name: "medical treatmentETF",
        provider: "Huabao",
        exchange: "SSE",
        indexName: "in certificate medical treatment index",
        subfield: "Medical services",
        focus: "Overwrite Medical services, CXO, medical treatment equipment wait for mature attribute property. ",
        riskNote: "high beta Healthcare property, Rebound rapid but achievement expect Pullback when curve remove also rapid. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159883",
        name: "Medical devicesETF",
        provider: "Maxwealth",
        exchange: "SZSE",
        indexName: "in certificate all finger Medical devices index",
        subfield: "Medical devices",
        focus: "bias domestically produced substitute for, equipment Update and consumables restore logic. ",
        riskNote: "policy recruit used in and rhythm and hospital capital expenditures decide flexibility. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159992",
        name: "Innovative drugsETF",
        provider: "Yinhua",
        exchange: "SZSE",
        indexName: "in certificate Innovative drugs industry index",
        subfield: "Innovative drugs",
        focus: "representative clinical pipeline, BD go out to sea and bring forth new ideas valuation re-evaluate direction. ",
        riskNote: "to overseas examine and approve, financing Environment and pipeline Data read out loud height sensitive. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "562390",
        name: "traditional Chinese medicineETF",
        provider: "Yinhua",
        exchange: "SSE",
        indexName: "in certificate traditional Chinese medicine index",
        subfield: "traditional Chinese medical science medicine/traditional Chinese medicine",
        focus: "Overwrite traditional Chinese medicine bring forth new ideas, traditional Chinese medicine consumer goods and brand name OTC, combine defense and policy pass on logic. ",
        riskNote: "receive centralized procurement, medical insurance pay and Consumer end property or cash held in reserve influence, Trend regular independent in Innovative drugs. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159647",
        name: "traditional Chinese medicineETF",
        provider: "Penghua",
        exchange: "SZSE",
        indexName: "in certificate traditional Chinese medicine index",
        subfield: "traditional Chinese medical science medicine/traditional Chinese medicine",
        focus: "deep market traditional Chinese medicine theme representative goods, Suitable and short name for Shanghai market traditional Chinese medicine ETF compare flowing and Track difference. ",
        riskNote: "similar traditional Chinese medicine ETF hold a portfolio of shares match up degree compare high, more multipurpose in goods substitute for and fault add trade expose. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512290",
        name: "BiopharmaETF",
        provider: "Guotai",
        exchange: "SSE",
        indexName: "in certificate Biopharma index",
        subfield: "Biopharma",
        focus: "bias biological product, Innovative drugs, CXO and life sciences tool, is research and development Cyclicals flexibility of comprehensive act on behalf of sb in a responsible position. ",
        riskNote: "to financing Environment, clinical Data read out loud and overseas order change sensitive, Volatility Above Chinese traditional medicine. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159837",
        name: "BiotechETF",
        provider: "E Fund",
        exchange: "SZSE",
        indexName: "in certificate Biotech theme index",
        subfield: "Biotech",
        focus: "more bias Biotech research and development and bring forth new ideas pipeline, Suitable Watch Healthcare mature style Risk have a special liking. ",
        riskNote: "valuation depend on research and development cash, clinical Failed or financing tighten up will bring about comparatively large curve remove. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159643",
        name: "VaccinesETF",
        provider: "Fullgoal",
        exchange: "SZSE",
        indexName: "country certificate Vaccines and Biotech index",
        subfield: "Vaccines",
        focus: "Overwrite Vaccines, biological product and related research and development serve, mirror public health and Biotech cross direction. ",
        riskNote: "requirement Cyclicals and goods ascertain issue rhythm influence comparatively large, theme level of heat ebb or go out when flowing will Decrease. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "technology",
    name: "Technology growth",
    shortName: "Technology",
    description: "semiconductor, computer chip, 5G, artificial intelligence and computer common representative domestically produced substitute for and AI computing power put to use chain. ",
    heatLabel: "AI/domestically produced substitute for",
    tone: "active",
    funds: [
      {
        code: "512760",
        name: "computer chipETF",
        provider: "Guotai",
        exchange: "SSE",
        indexName: "used in the official name of the Republic of China deal serve Semiconductors and chips trade index",
        subfield: "Semiconductors and chips",
        focus: "bias design, Manufacturing, equipment material, is semiconductor Cyclicals Watch core breed. ",
        riskNote: "order recover, property or cash held in reserve Cyclicals and outside restrict will bring jump empty Volatility. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159995",
        name: "semiconductorETF",
        provider: "ChinaAMC",
        exchange: "SZSE",
        indexName: "country certificate Semiconductors and chips index",
        subfield: "Semiconductors and chips",
        focus: "bias domestically produced semiconductor all industry value chain, Suitable and short name for Shanghai market computer chip ETF cross Watch. ",
        riskNote: "hold a portfolio of shares overlap degree compare high, take note of don't! and similar computer chip goods repeat expose. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "515050",
        name: "5GETF",
        provider: "ChinaAMC",
        exchange: "SSE",
        indexName: "in certificate5Gcorrespond theme index",
        subfield: "Communications equipment",
        focus: "Overwrite Communications equipment, light Module, end and Network build chain. ",
        riskNote: "easy receive AI computing power chain flourishing and operator capital expenditures disturb. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512720",
        name: "computerETF",
        provider: "Guotai",
        exchange: "SSE",
        indexName: "in certificate computer theme index",
        subfield: "Computer applications",
        focus: "bias software, letter initiate, cloud computing and trade digitize. ",
        riskNote: "valuation to order cash sensitive, theme level of heat Decrease when easy fast curve remove. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "new-energy",
    name: "New energy chain",
    shortName: "New energy",
    description: "Electric vehicles, photovoltaic, battery and Integrated new energy index, use in disassemble race course supply and demand, price war and policy limit. ",
    heatLabel: "flourishing Divergence",
    tone: "warm",
    funds: [
      {
        code: "515030",
        name: "Electric vehiclesETF",
        provider: "ChinaAMC",
        exchange: "SSE",
        indexName: "in certificate New energy car index",
        subfield: "Electric vehicles",
        focus: "Overwrite whole war chariot, battery, material and spare part, representative Electric vehicles industry value chain beta. ",
        riskNote: "price war, subsidize policy and battery material Price will enlarge Volatility. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "515790",
        name: "photovoltaicETF",
        provider: "Huatai-PineBridge",
        exchange: "SSE",
        indexName: "in certificate photovoltaic industry index",
        subfield: "Solar sector",
        focus: "focus silicon material, silicon chip, battery thin piece, module and reversing device. ",
        riskNote: "furnish be excessive and Price Cyclicals is core Risk, Rebound always accompany high Volatility. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159755",
        name: "batteryETF",
        provider: "GF Fund",
        exchange: "SZSE",
        indexName: "country certificate Electric vehicles battery index",
        subfield: "Power batteries",
        focus: "bias battery, material and store energy chain, flexibility Above whole war chariot comprehensive index. ",
        riskNote: "profit to material Price and production capacity exploit lead sensitive. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "516160",
        name: "New energyETF",
        provider: "Southern Asset Management",
        exchange: "SSE",
        indexName: "in certificate New energy index",
        subfield: "Integrated new energy",
        focus: "comprehensive Overwrite photovoltaic, wind power, store energy and Electric vehicles chain. ",
        riskNote: "many race course scatter but still receive New energy whole entity flourishing Cyclicals influence. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "financial-real-estate",
    name: "Financials and real estate",
    shortName: "Financials",
    description: "negotiable security, Banks, non- silver and real estate part correspond Risk have a special liking, breath used in |, High dividend and policy support the bottom of sth Watch. ",
    heatLabel: "policy sensitive",
    tone: "cool",
    funds: [
      {
        code: "512880",
        name: "negotiable securityETF",
        provider: "Guotai",
        exchange: "SSE",
        indexName: "in certificate all testify bond company index",
        subfield: "Brokerages",
        focus: "A thigh Trade active degree breeze danger have a special liking of high flexibility act on behalf of sb in a responsible position. ",
        riskNote: "bull market expect become hot when flexibility see, Trade withdraw capacity when curve remove also rapid. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512800",
        name: "BanksETF",
        provider: "Huabao",
        exchange: "SSE",
        indexName: "in certificate Banks index",
        subfield: "Banks",
        focus: "High dividend, defense and underestimate value direction of core representative. ",
        riskNote: "main pay attention to breath used in |, property Quality and dividend sustainable nature. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512070",
        name: "non- silverETF",
        provider: "E Fund",
        exchange: "SSE",
        indexName: "CSI 300non- Banks Financials index",
        subfield: "Insurance and non-bank financials",
        focus: "Overwrite insurance, Brokerages and poly- Financials, combine interest rate and marketplace active degree flexibility. ",
        riskNote: "receive chief end interest rate, rights marketplace and insurance premium grow treble influence. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512200",
        name: "Real estateETF",
        provider: "Southern Asset Management",
        exchange: "SSE",
        indexName: "in certificate all finger Real estate index",
        subfield: "Real estate",
        focus: "real estate chain policy games and trustworthiness restore of high Volatility representative. ",
        riskNote: "basics still weak, policy expect cash fall short of expect when curve remove see. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "cyclical-resources",
    name: "Period resources",
    shortName: "Cyclicals",
    description: "Coal, colored, Steel and chemical industry mirror commodity Price, furnish restrict and Global Manufacturing Cyclicals. ",
    heatLabel: "Resource pricing",
    tone: "warm",
    funds: [
      {
        code: "515220",
        name: "CoalETF",
        provider: "Guotai",
        exchange: "SSE",
        indexName: "in certificate Coal index",
        subfield: "Coal",
        focus: "high marks red natural resource article representative, combine Cyclicals and bonus attribute. ",
        riskNote: "to coal particle used between an adverb and a verb or adjective, safe supervisor and electrical power requirement sensitive, Trend reversal when curve remove compare deep. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512400",
        name: "Nonferrous metalsETF",
        provider: "Southern Asset Management",
        exchange: "SSE",
        indexName: "in certificate extend universal color metal index",
        subfield: "Nonferrous metals",
        focus: "copper, aluminum, Gold and New energy metal of comprehensive natural resource act on behalf of sb in a responsible position. ",
        riskNote: "towards America currency unit, Global manufacturing industry PMI and commodity property or cash held in reserve change sensitive. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "515210",
        name: "SteelETF",
        provider: "Guotai",
        exchange: "SSE",
        indexName: "in certificate Steel index",
        subfield: "Steel",
        focus: "tradition Cyclicals in valuation low, furnish lean on one side flexibility clear of breed. ",
        riskNote: "requirement end and real estate/capital construction strong related, profit flexibility unstable fix. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "516020",
        name: "chemical industryETF",
        provider: "Huabao",
        exchange: "SSE",
        indexName: "in certificate divide chemical industry industry theme index",
        subfield: "Basic chemicals",
        focus: "representative chemical industry article Price, manufacturing industry repair warehouse and new material branch. ",
        riskNote: "receive oil price, property or cash held in reserve Cyclicals and lower reaches requirement influence comparatively large. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "advanced-manufacturing",
    name: "Advanced manufacturing",
    shortName: "Manufacturing",
    description: "army work, Robotics, Machinery and high-end equipment reveal Manufacturing upgrade and domestically produced substitute for of in long term trail. ",
    heatLabel: "Manufacturing upgrade",
    tone: "active",
    funds: [
      {
        code: "512660",
        name: "army workETF",
        provider: "Guotai",
        exchange: "SSE",
        indexName: "in certificate army work index",
        subfield: "Defense",
        focus: "Overwrite aviation, space flight, shipping and army work electronic, policy order drive clear. ",
        riskNote: "achievement confirm rhythm and order transparency will bring about specific to a particular stage Volatility. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "562500",
        name: "RoboticsETF",
        provider: "ChinaAMC",
        exchange: "SSE",
        indexName: "in certificate Robotics index",
        subfield: "Robotics",
        focus: "Overwrite industry Robotics, automate equipment and core spare part. ",
        riskNote: "theme flexibility strong, industry order cash before Volatility will very see. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "516960",
        name: "machineETF",
        provider: "Bosera",
        exchange: "SSE",
        indexName: "in certificate divide Machinery industry theme index",
        subfield: "Machinery",
        focus: "engineering machine, use anywhere equipment, automate equipment of comprehensive Manufacturing representative. ",
        riskNote: "and manufacturing industry capital expenditures and exit order Cyclicals related. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159667",
        name: "Industrial machine toolsETF",
        provider: "ChinaAMC",
        exchange: "SZSE",
        indexName: "in certificate machine tool index",
        subfield: "Industrial machine tools",
        focus: "high-end machine tool and domestically produced equipment substitute for direction, representative Manufacturing act independently can control. ",
        riskNote: "scale and flowing Below main type ETF, short term Price throb might more clear. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "infrastructure-utilities",
    name: "Infrastructure and utilities",
    shortName: "public",
    description: "electrical power, bonus, Central SOE innovation and building materials mirror settled grow, dividend property and infrastructure investment strength. ",
    heatLabel: "bonus/settled grow",
    tone: "cool",
    funds: [
      {
        code: "159611",
        name: "electrical powerETF",
        provider: "GF Fund",
        exchange: "SZSE",
        indexName: "in certificate all finger Utilities and power undertaking index",
        subfield: "Utilities and power",
        focus: "thermal power, hydroelectric power, green lightning and public undertaking defense attribute gather. ",
        riskNote: "coal particle used between an adverb and a verb or adjective, price of electricity policy and come water circumstances will influence profit stability. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "510880",
        name: "bonusETF",
        provider: "Huatai-PineBridge",
        exchange: "SSE",
        indexName: "SSE Dividend Index",
        subfield: "High dividend",
        focus: "high marks red, underestimate value and cash flow Stable property of representative. ",
        riskNote: "Crowded deal become hot after, dividend lead Decrease will weaken cost-performance ratio. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "515600",
        name: "Central SOE innovationETF",
        provider: "GF Fund",
        exchange: "SSE",
        indexName: "in certificate Central SOE innovation drive index",
        subfield: "Central SOE innovation",
        focus: "centrally-managed state-owned enterprise reform, dividend promote and strategy emerging industry cross direction. ",
        riskNote: "Market always by policy expect drive, basics cash Need Track order and dividend. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159745",
        name: "building materialsETF",
        provider: "Guotai",
        exchange: "SZSE",
        indexName: "in certificate all finger Building materials index",
        subfield: "Building materials",
        focus: "cement, glass, waterproof material wait for real estate and capital construction after Cyclicals property. ",
        riskNote: "requirement end still and real estate begin work and capital construction material object capacity strong related. ",
        trends: buildUnavailableTrends()
      }
    ]
  },
  {
    id: "agri-environment",
    name: "Agriculture and environmental",
    shortName: "Agriculture",
    description: "Agriculture, raise, environmental protection and Green power use in Watch inflation, defense, policy and low-carbon theme branch. ",
    heatLabel: "defense/policy",
    tone: "warm",
    funds: [
      {
        code: "159825",
        name: "AgricultureETF",
        provider: "Fullgoal",
        exchange: "SZSE",
        indexName: "in certificate Agriculture theme index",
        subfield: "Agriculture theme",
        focus: "plant line of business, agriculture make into, raise and foodstuff chain of comprehensive Agriculture representative. ",
        riskNote: "receive agricultural produce Price, weather and policy store up influence. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159865",
        name: "raiseETF",
        provider: "Guotai",
        exchange: "SZSE",
        indexName: "in certificate Livestock breeding index",
        subfield: "Livestock breeding",
        focus: "hog Cyclicals and feed chain of high flexibility representative. ",
        riskNote: "hog particle used between an adverb and a verb or adjective Cyclicals repeatedly, profit turning point confirm before easy large-format vibrate. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "512580",
        name: "environmental protectionETF",
        provider: "GF Fund",
        exchange: "SSE",
        indexName: "in certificate Environmental industry index",
        subfield: "Environmental industry",
        focus: "environmental protection equipment, conserve energy serve and pollute govern theme. ",
        riskNote: "item payment of money owing and area public finance Resistance will influence achievement cash. ",
        trends: buildUnavailableTrends()
      },
      {
        code: "159625",
        name: "Green powerETF",
        provider: "Harvest",
        exchange: "SZSE",
        indexName: "country certificate Green power index",
        subfield: "Green power",
        focus: "wind power, photovoltaic be in operation and clean electrical power operator of theme representative. ",
        riskNote: "price of electricity machine-processed, subsidize payment of money owing and install speed up is main variable. ",
        trends: buildUnavailableTrends()
      }
    ]
  }
];


function buildUnavailableTrend(periodName: string): FundTrend {
  const pointCount = periodName === "Past year" ? 12 : 7;

  return {
    changePercent: 0,
    signal: `${periodName}Waiting for real market data`,
    series: Array.from({ length: pointCount }, () => 100)
  };
}

function buildUnavailableTrends(): Record<FundTrendPeriod, FundTrend> {
  return {
    week: buildUnavailableTrend("Weekly"),
    month: buildUnavailableTrend("Monthly"),
    year: buildUnavailableTrend("Past year")
  };
}

function stripLocalTrendSamples(fund: AShareSectorFund): AShareSectorFund {
  return {
    ...fund,
    trends: buildUnavailableTrends()
  };
}

export const ashareSectorFunds: AShareSector[] = ashareSectorFundCatalog.map((sector) => ({
  ...sector,
  funds: sector.funds.map(stripLocalTrendSamples)
}));
