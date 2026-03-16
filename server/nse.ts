const YAHOO_BASE = "https://query1.finance.yahoo.com";

const FETCH_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Accept": "application/json",
};

// ─── NSE STOCK SCREENER ──────────────────────────────────────────────────────

export interface NseStock {
  symbol: string;       // NSE symbol e.g. TCS
  name: string;         // Display name
  sector: string;
  ltp: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePct: number;
  volume: number;
  marketCap: number;    // in crores
  week52High: number;
  week52Low: number;
}

// Top ~200 NSE stocks: [NSE symbol, Display name, Sector, Yahoo symbol]
const NSE_STOCKS: [string, string, string, string][] = [
  // NIFTY 50
  ["RELIANCE","Reliance Industries","Energy","RELIANCE.NS"],
  ["TCS","Tata Consultancy Services","IT","TCS.NS"],
  ["HDFCBANK","HDFC Bank","Banking","HDFCBANK.NS"],
  ["BHARTIARTL","Bharti Airtel","Telecom","BHARTIARTL.NS"],
  ["ICICIBANK","ICICI Bank","Banking","ICICIBANK.NS"],
  ["INFOSYS","Infosys","IT","INFY.NS"],
  ["SBIN","State Bank of India","Banking","SBIN.NS"],
  ["HINDUNILVR","Hindustan Unilever","FMCG","HINDUNILVR.NS"],
  ["ITC","ITC Ltd","FMCG","ITC.NS"],
  ["BAJFINANCE","Bajaj Finance","Finance","BAJFINANCE.NS"],
  ["LT","Larsen & Toubro","Infra","LT.NS"],
  ["KOTAKBANK","Kotak Mahindra Bank","Banking","KOTAKBANK.NS"],
  ["HCLTECH","HCL Technologies","IT","HCLTECH.NS"],
  ["MARUTI","Maruti Suzuki","Auto","MARUTI.NS"],
  ["AXISBANK","Axis Bank","Banking","AXISBANK.NS"],
  ["TITAN","Titan Company","Consumer","TITAN.NS"],
  ["ASIANPAINT","Asian Paints","Consumer","ASIANPAINT.NS"],
  ["TECHM","Tech Mahindra","IT","TECHM.NS"],
  ["WIPRO","Wipro","IT","WIPRO.NS"],
  ["SUNPHARMA","Sun Pharmaceutical","Pharma","SUNPHARMA.NS"],
  ["POWERGRID","Power Grid Corp","Power","POWERGRID.NS"],
  ["NTPC","NTPC Ltd","Power","NTPC.NS"],
  ["ULTRACEMCO","UltraTech Cement","Cement","ULTRACEMCO.NS"],
  ["COALINDIA","Coal India","Mining","COALINDIA.NS"],
  ["ONGC","ONGC Ltd","Energy","ONGC.NS"],
  ["BPCL","Bharat Petroleum","Energy","BPCL.NS"],
  ["GRASIM","Grasim Industries","Cement","GRASIM.NS"],
  ["TATAMOTORS","Tata Motors","Auto","TATAMOTORS.NS"],
  ["TATASTEEL","Tata Steel","Metal","TATASTEEL.NS"],
  ["JSWSTEEL","JSW Steel","Metal","JSWSTEEL.NS"],
  ["ADANIENT","Adani Enterprises","Conglomerate","ADANIENT.NS"],
  ["ADANIPORTS","Adani Ports","Infra","ADANIPORTS.NS"],
  ["DIVISLAB","Divi's Laboratories","Pharma","DIVISLAB.NS"],
  ["DRREDDY","Dr Reddy's Labs","Pharma","DRREDDY.NS"],
  ["CIPLA","Cipla Ltd","Pharma","CIPLA.NS"],
  ["EICHERMOT","Eicher Motors","Auto","EICHERMOT.NS"],
  ["APOLLOHOSP","Apollo Hospitals","Healthcare","APOLLOHOSP.NS"],
  ["BAJAJ-AUTO","Bajaj Auto","Auto","BAJAJ-AUTO.NS"],
  ["BAJAJFINSV","Bajaj Finserv","Finance","BAJAJFINSV.NS"],
  ["BRITANNIA","Britannia Industries","FMCG","BRITANNIA.NS"],
  ["HEROMOTOCO","Hero MotoCorp","Auto","HEROMOTOCO.NS"],
  ["M&M","Mahindra & Mahindra","Auto","M&M.NS"],
  ["NESTLEIND","Nestlé India","FMCG","NESTLEIND.NS"],
  ["TATACONSUM","Tata Consumer","FMCG","TATACONSUM.NS"],
  ["VEDL","Vedanta Ltd","Metal","VEDL.NS"],
  ["HINDALCO","Hindalco Industries","Metal","HINDALCO.NS"],
  ["INDUSINDBK","IndusInd Bank","Banking","INDUSINDBK.NS"],
  ["HDFCLIFE","HDFC Life Insurance","Insurance","HDFCLIFE.NS"],
  ["SBILIFE","SBI Life Insurance","Insurance","SBILIFE.NS"],
  // NIFTY NEXT 50 & popular mid-caps
  ["ADANIGREEN","Adani Green Energy","Power","ADANIGREEN.NS"],
  ["ADANIPOWER","Adani Power","Power","ADANIPOWER.NS"],
  ["AMBUJACEM","Ambuja Cements","Cement","AMBUJACEM.NS"],
  ["AUROPHARMA","Aurobindo Pharma","Pharma","AUROPHARMA.NS"],
  ["BANDHANBNK","Bandhan Bank","Banking","BANDHANBNK.NS"],
  ["BERGEPAINT","Berger Paints","Consumer","BERGEPAINT.NS"],
  ["BOSCHLTD","Bosch Ltd","Auto Ancil","BOSCHLTD.NS"],
  ["CHOLAFIN","Cholamandalam Fin","Finance","CHOLAFIN.NS"],
  ["COLPAL","Colgate-Palmolive","FMCG","COLPAL.NS"],
  ["DABUR","Dabur India","FMCG","DABUR.NS"],
  ["DALBHARAT","Dalmia Bharat","Cement","DALBHARAT.NS"],
  ["DEEPAKNTR","Deepak Nitrite","Chemical","DEEPAKNTR.NS"],
  ["DLF","DLF Ltd","Realty","DLF.NS"],
  ["FEDERALBNK","Federal Bank","Banking","FEDERALBNK.NS"],
  ["GAIL","GAIL India","Energy","GAIL.NS"],
  ["GODREJCP","Godrej Consumer","FMCG","GODREJCP.NS"],
  ["HAVELLS","Havells India","Consumer Elec","HAVELLS.NS"],
  ["ICICIPRULI","ICICI Prudential","Insurance","ICICIPRULI.NS"],
  ["ICICIGI","ICICI Lombard","Insurance","ICICIGI.NS"],
  ["IDFCFIRSTB","IDFC First Bank","Banking","IDFCFIRSTB.NS"],
  ["INDUSTOWER","Indus Towers","Telecom Infra","INDUSTOWER.NS"],
  ["IRCTC","Indian Railway Catering","Consumer","IRCTC.NS"],
  ["JUBLFOOD","Jubilant FoodWorks","Consumer","JUBLFOOD.NS"],
  ["LICI","LIC India","Insurance","LICI.NS"],
  ["LTIM","LTIMindtree","IT","LTIM.NS"],
  ["LUPIN","Lupin Ltd","Pharma","LUPIN.NS"],
  ["MCDOWELL-N","United Spirits","FMCG","MCDOWELL-N.NS"],
  ["MOTHERSON","Samvardhana Motherson","Auto Ancil","MOTHERSON.NS"],
  ["MPHASIS","Mphasis","IT","MPHASIS.NS"],
  ["MUTHOOTFIN","Muthoot Finance","Finance","MUTHOOTFIN.NS"],
  ["NAUKRI","Info Edge (Naukri)","IT","NAUKRI.NS"],
  ["NMDC","NMDC Ltd","Mining","NMDC.NS"],
  ["OFSS","Oracle Financial Services","IT","OFSS.NS"],
  ["OIL","Oil India","Energy","OIL.NS"],
  ["PAGEIND","Page Industries","Textile","PAGEIND.NS"],
  ["PEL","Piramal Enterprises","Finance","PEL.NS"],
  ["PERSISTENT","Persistent Systems","IT","PERSISTENT.NS"],
  ["PETRONET","Petronet LNG","Energy","PETRONET.NS"],
  ["PIDILITIND","Pidilite Industries","Chemical","PIDILITIND.NS"],
  ["PIIND","PI Industries","Agri","PIIND.NS"],
  ["PNB","Punjab National Bank","Banking","PNB.NS"],
  ["POLYCAB","Polycab India","Consumer Elec","POLYCAB.NS"],
  ["RECLTD","REC Ltd","Finance","RECLTD.NS"],
  ["SAIL","Steel Authority","Metal","SAIL.NS"],
  ["SHREECEM","Shree Cement","Cement","SHREECEM.NS"],
  ["SIEMENS","Siemens India","Capital Goods","SIEMENS.NS"],
  ["SRF","SRF Ltd","Chemical","SRF.NS"],
  ["SUNTV","Sun TV Network","Media","SUNTV.NS"],
  ["TATACOMM","Tata Communications","Telecom","TATACOMM.NS"],
  ["TATAPOWER","Tata Power","Power","TATAPOWER.NS"],
  ["TORNTPHARM","Torrent Pharma","Pharma","TORNTPHARM.NS"],
  ["TORNTPOWER","Torrent Power","Power","TORNTPOWER.NS"],
  ["TRENT","Trent Ltd","Retail","TRENT.NS"],
  ["TRIDENT","Trident Ltd","Textile","TRIDENT.NS"],
  ["UBL","United Breweries","FMCG","UBL.NS"],
  ["UPL","UPL Ltd","Agri","UPL.NS"],
  ["VOLTAS","Voltas Ltd","Consumer Elec","VOLTAS.NS"],
  ["WHIRLPOOL","Whirlpool India","Consumer Elec","WHIRLPOOL.NS"],
  ["ZOMATO","Zomato Ltd","Internet","ZOMATO.NS"],
  ["NYKAA","Nykaa (FSN E-Commerce)","Internet","NYKAA.NS"],
  ["PAYTM","Paytm (One97 Comm)","Fintech","PAYTM.NS"],
  ["POLICYBZR","PB Fintech (PolicyBazaar)","Insurance","POLICYBZR.NS"],
  ["DELHIVERY","Delhivery Ltd","Logistics","DELHIVERY.NS"],
  ["CARTRADE","CarTrade Tech","Internet","CARTRADE.NS"],
  ["NUVAMA","Nuvama Wealth","Finance","NUVAMA.NS"],
  ["ABCAPITAL","Aditya Birla Capital","Finance","ABCAPITAL.NS"],
  ["ABFRL","Aditya Birla Fashion","Retail","ABFRL.NS"],
  ["ACC","ACC Ltd","Cement","ACC.NS"],
  ["ALKEM","Alkem Laboratories","Pharma","ALKEM.NS"],
  ["APOLLOTYRE","Apollo Tyres","Auto Ancil","APOLLOTYRE.NS"],
  ["ASHOKLEY","Ashok Leyland","Auto","ASHOKLEY.NS"],
  ["ASTRAL","Astral Ltd","Consumer","ASTRAL.NS"],
  ["ATUL","Atul Ltd","Chemical","ATUL.NS"],
  ["AUBANK","AU Small Finance Bank","Banking","AUBANK.NS"],
  ["BALKRISIND","Balkrishna Industries","Auto Ancil","BALKRISIND.NS"],
  ["BATAINDIA","Bata India","Consumer","BATAINDIA.NS"],
  ["BEL","Bharat Electronics","Defence","BEL.NS"],
  ["BHEL","Bharat Heavy Electricals","Capital Goods","BHEL.NS"],
  ["BIOCON","Biocon Ltd","Pharma","BIOCON.NS"],
  ["CANBK","Canara Bank","Banking","CANBK.NS"],
  ["CGPOWER","CG Power","Capital Goods","CGPOWER.NS"],
  ["CONCOR","Container Corp","Logistics","CONCOR.NS"],
  ["COROMANDEL","Coromandel International","Agri","COROMANDEL.NS"],
  ["CUMMINSIND","Cummins India","Capital Goods","CUMMINSIND.NS"],
  ["DIXON","Dixon Technologies","Consumer Elec","DIXON.NS"],
  ["ESCORTS","Escorts Kubota","Auto","ESCORTS.NS"],
  ["EXIDEIND","Exide Industries","Auto Ancil","EXIDEIND.NS"],
  ["FORTIS","Fortis Healthcare","Healthcare","FORTIS.NS"],
  ["GLENMARK","Glenmark Pharma","Pharma","GLENMARK.NS"],
  ["GMRAIRPORT","GMR Airports Infra","Infra","GMRAIRPORT.NS"],
  ["GODREJPROP","Godrej Properties","Realty","GODREJPROP.NS"],
  ["GRANULES","Granules India","Pharma","GRANULES.NS"],
  ["HAL","Hindustan Aeronautics","Defence","HAL.NS"],
  ["HDFCAMC","HDFC AMC","Finance","HDFCAMC.NS"],
  ["IIFL","IIFL Finance","Finance","IIFL.NS"],
  ["INDHOTEL","Indian Hotels","Hospitality","INDHOTEL.NS"],
  ["INDIANB","Indian Bank","Banking","INDIANB.NS"],
  ["INDIGO","IndiGo (InterGlobe)","Aviation","INDIGO.NS"],
  ["INOXGREEN","Inox Green Energy","Power","INOXGREEN.NS"],
  ["IRFC","IRFC Ltd","Finance","IRFC.NS"],
  ["JINDALSTEL","Jindal Steel & Power","Metal","JINDALSTEL.NS"],
  ["JUBILEE","Jubilee Life Insurance","Insurance","JUBILEE.NS"],
  ["KAJARIACER","Kajaria Ceramics","Consumer","KAJARIACER.NS"],
  ["KPIT","KPIT Technologies","IT","KPIT.NS"],
  ["L&TFH","L&T Finance Holdings","Finance","L&TFH.NS"],
  ["LICHSGFIN","LIC Housing Finance","Finance","LICHSGFIN.NS"],
  ["MARICO","Marico Ltd","FMCG","MARICO.NS"],
  ["MAXHEALTH","Max Healthcare","Healthcare","MAXHEALTH.NS"],
  ["MCX","MCX India","Finance","MCX.NS"],
  ["METROBRAND","Metro Brands","Retail","METROBRAND.NS"],
  ["MGL","Mahanagar Gas","Energy","MGL.NS"],
  ["MINDTREE","MindTree (LTIM)","IT","MINDTREE.NS"],
  ["MRPL","Mangalore Refinery","Energy","MRPL.NS"],
  ["NATCOPHARM","Natco Pharma","Pharma","NATCOPHARM.NS"],
  ["NAVINFLUOR","Navin Fluorine","Chemical","NAVINFLUOR.NS"],
  ["OBEROIRLTY","Oberoi Realty","Realty","OBEROIRLTY.NS"],
  ["OFSS","Oracle Financial","IT","OFSS.NS"],
  ["PATANJALI","Patanjali Foods","FMCG","PATANJALI.NS"],
  ["PHOENIXLTD","Phoenix Mills","Realty","PHOENIXLTD.NS"],
  ["PRESTIGE","Prestige Estates","Realty","PRESTIGE.NS"],
  ["PGHH","Procter & Gamble","FMCG","PGHH.NS"],
  ["RBLBANK","RBL Bank","Banking","RBLBANK.NS"],
  ["ROUTE","Route Mobile","IT","ROUTE.NS"],
  ["SCHAEFFLER","Schaeffler India","Auto Ancil","SCHAEFFLER.NS"],
  ["SJVN","SJVN Ltd","Power","SJVN.NS"],
  ["SKFINDIA","SKF India","Capital Goods","SKFINDIA.NS"],
  ["SONACOMS","Sona BLW Precision","Auto Ancil","SONACOMS.NS"],
  ["STARHEALTH","Star Health Insurance","Insurance","STARHEALTH.NS"],
  ["SUMICHEM","Sumitomo Chemical","Agri","SUMICHEM.NS"],
  ["SUNDARMFIN","Sundaram Finance","Finance","SUNDARMFIN.NS"],
  ["SUPREMEIND","Supreme Industries","Consumer","SUPREMEIND.NS"],
  ["TANLA","Tanla Platforms","IT","TANLA.NS"],
  ["THERMAX","Thermax Ltd","Capital Goods","THERMAX.NS"],
  ["THYROCARE","Thyrocare Tech","Healthcare","THYROCARE.NS"],
  ["TVSMOTOR","TVS Motor","Auto","TVSMOTOR.NS"],
  ["UBL","United Breweries","FMCG","UBL.NS"],
  ["UNIONBANK","Union Bank of India","Banking","UNIONBANK.NS"],
  ["VAIBHAVGBL","Vaibhav Global","Retail","VAIBHAVGBL.NS"],
  ["VGUARD","V-Guard Industries","Consumer Elec","VGUARD.NS"],
  ["WIPRO","Wipro Ltd","IT","WIPRO.NS"],
  ["ZEEL","Zee Entertainment","Media","ZEEL.NS"],
  ["ZENTEC","Zen Technologies","Defence","ZENTEC.NS"],
];

const screenerCache: { data: NseStock[]; ts: number } = { data: [], ts: 0 };
const SCREENER_TTL = 60000; // 60 seconds

export async function getNseScreener(): Promise<NseStock[]> {
  if (Date.now() - screenerCache.ts < SCREENER_TTL && screenerCache.data.length > 0) {
    return screenerCache.data;
  }

  // Use v8/finance/chart (same API that works for indices) — fetch in parallel batches of 20
  const BATCH = 20;
  const stocks: NseStock[] = [];

  async function fetchOne([sym, name, sector, yahoo]: [string, string, string, string]): Promise<NseStock | null> {
    try {
      const url = `${YAHOO_BASE}/v8/finance/chart/${encodeURIComponent(yahoo)}?interval=1d&range=1d&includePrePost=false`;
      const res = await fetch(url, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      const json = await res.json() as any;
      const result = json?.chart?.result?.[0];
      if (!result) return null;
      const meta = result.meta;
      const ltp = meta.regularMarketPrice ?? 0;
      const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? ltp;
      const change = ltp - prevClose;
      const changePct = prevClose !== 0 ? (change / prevClose) * 100 : 0;
      const q0 = result.indicators?.quote?.[0] ?? {};
      const opens: number[] = q0.open ?? [];
      const open = opens.find((v: number | null) => v != null) ?? prevClose;
      return {
        symbol: sym,
        name,
        sector,
        ltp,
        open,
        high: meta.regularMarketDayHigh ?? ltp,
        low: meta.regularMarketDayLow ?? ltp,
        prevClose,
        change,
        changePct,
        volume: meta.regularMarketVolume ?? 0,
        marketCap: meta.marketCap ? Math.round(meta.marketCap / 1e7) : 0,
        week52High: meta.fiftyTwoWeekHigh ?? 0,
        week52Low: meta.fiftyTwoWeekLow ?? 0,
      };
    } catch {
      return null;
    }
  }

  for (let i = 0; i < NSE_STOCKS.length; i += BATCH) {
    const batch = NSE_STOCKS.slice(i, i + BATCH);
    const results = await Promise.allSettled(batch.map(fetchOne));
    for (const r of results) {
      if (r.status === "fulfilled" && r.value) stocks.push(r.value);
    }
    if (i + BATCH < NSE_STOCKS.length) await new Promise(r => setTimeout(r, 150));
  }

  if (stocks.length > 0) {
    screenerCache.data = stocks;
    screenerCache.ts = Date.now();
  }
  return stocks;
}

// ─── Single stock quote lookup (for watchlist equity fallback) ────────────────

const NSE_SYMBOL_TO_YAHOO = new Map(NSE_STOCKS.map(([sym,,,yahoo]) => [sym, yahoo]));

export async function getStockQuote(nseSymbol: string): Promise<{ ltp: number; change: number; changePct: number; open: number; high: number; low: number; prevClose: number; volume: number } | null> {
  const yahoo = NSE_SYMBOL_TO_YAHOO.get(nseSymbol.toUpperCase()) ?? `${nseSymbol.toUpperCase()}.NS`;
  try {
    const url = `${YAHOO_BASE}/v8/finance/chart/${encodeURIComponent(yahoo)}?interval=1d&range=1d&includePrePost=false`;
    const res = await fetch(url, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const json = await res.json() as any;
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta) return null;
    const ltp = meta.regularMarketPrice ?? 0;
    const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? ltp;
    const change = ltp - prevClose;
    const changePct = prevClose !== 0 ? (change / prevClose) * 100 : 0;
    return {
      ltp, change, changePct,
      open: meta.regularMarketOpen ?? prevClose,
      high: meta.regularMarketDayHigh ?? ltp,
      low: meta.regularMarketDayLow ?? ltp,
      prevClose,
      volume: meta.regularMarketVolume ?? 0,
    };
  } catch {
    return null;
  }
}

const SYMBOL_MAP: Record<string, { yahoo: string; exchange: string }> = {
  "NIFTY 50":      { yahoo: "^NSEI",        exchange: "NSE" },
  "NIFTY BANK":    { yahoo: "^NSEBANK",     exchange: "NSE" },
  "NIFTY IT":      { yahoo: "^CNXIT",       exchange: "NSE" },
  "NIFTY MIDCAP":  { yahoo: "^NSMIDCP",     exchange: "NSE" },
  "INDIA VIX":     { yahoo: "^INDIAVIX",    exchange: "NSE" },
  "SENSEX":        { yahoo: "^BSESN",       exchange: "BSE" },
};

// Display aliases for the public ticker (no functional impact on trading logic)
const TICKER_DISPLAY_NAME: Record<string, string> = {
  "NIFTY BANK": "BANK NIFTY",
};

const INTERVAL_MAP: Record<string, string> = {
  minute:    "1m",
  "5minute": "5m",
  "15minute":"15m",
  "60minute":"1h",
  day:       "1d",
};

const RANGE_MAP: Record<string, string> = {
  minute:    "5d",
  "5minute": "5d",
  "15minute":"5d",
  "60minute":"1mo",
  day:       "1y",
};

async function yahooChart(symbol: string, interval: string, range: string) {
  const url = `${YAHOO_BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`;
  const res = await fetch(url, { headers: FETCH_HEADERS });
  if (!res.ok) throw new Error(`Yahoo Finance HTTP ${res.status} for ${symbol}`);
  const json = await res.json() as any;
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`Yahoo Finance: no data for ${symbol}`);
  return result;
}

export interface NseTick {
  symbol: string;
  exchange: string;
  source: "nse";
  ltp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  change: number;
  changePct: number;
  volume: number;
  oi: number;
  timestamp: string;
}

export async function getNseIndexTicks(): Promise<NseTick[]> {
  const ticks: NseTick[] = [];
  const entries = Object.entries(SYMBOL_MAP);

  await Promise.allSettled(
    entries.map(async ([symbol, { yahoo, exchange }]) => {
      const result = await yahooChart(yahoo, "1d", "1d");
      const meta = result.meta;
      const ltp = meta.regularMarketPrice ?? 0;
      const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? ltp;
      const high = meta.regularMarketDayHigh ?? 0;
      const low = meta.regularMarketDayLow ?? 0;

      const timestamps: number[] = result.timestamp ?? [];
      const o = result.indicators?.quote?.[0]?.open ?? [];
      const open = o.find((v: number | null) => v != null) ?? prevClose;

      ticks.push({
        symbol,
        exchange,
        source: "nse",
        ltp,
        open,
        high,
        low,
        close: prevClose,
        change: ltp - prevClose,
        changePct: prevClose !== 0 ? ((ltp - prevClose) / prevClose) * 100 : 0,
        volume: meta.regularMarketVolume ?? 0,
        oi: 0,
        timestamp: new Date().toISOString(),
      });
    })
  );

  return ticks;
}

export interface NseCandle {
  symbol: string;
  exchange: string;
  interval: string;
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  oi: number;
}

export async function getNseCandles(
  symbol: string,
  interval: string,
): Promise<NseCandle[]> {
  const cfg = SYMBOL_MAP[symbol];
  if (!cfg) return [];

  const yahooInterval = INTERVAL_MAP[interval] ?? "1d";
  const yahooRange = RANGE_MAP[interval] ?? "1d";

  const result = await yahooChart(cfg.yahoo, yahooInterval, yahooRange);

  const timestamps: number[] = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const opens: number[] = quote.open ?? [];
  const highs: number[] = quote.high ?? [];
  const lows: number[] = quote.low ?? [];
  const closes: number[] = quote.close ?? [];
  const volumes: number[] = quote.volume ?? [];

  const candles: NseCandle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const o = opens[i], h = highs[i], l = lows[i], c = closes[i];
    if (o == null || h == null || l == null || c == null) continue;
    candles.push({
      symbol,
      exchange: cfg.exchange,
      interval,
      timestamp: new Date(timestamps[i] * 1000),
      open: o,
      high: h,
      low: l,
      close: c,
      volume: volumes[i] ?? 0,
      oi: 0,
    });
  }
  return candles;
}
