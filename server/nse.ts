const YAHOO_BASE = "https://query1.finance.yahoo.com";

const FETCH_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Accept": "application/json",
};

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
