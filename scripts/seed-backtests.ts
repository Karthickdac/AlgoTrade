import { db } from "../server/db";
import { backtests, strategies } from "../shared/schema";
import { runBacktest, DEFAULT_PARAMS, type Candle } from "../server/backtest";
import { eq } from "drizzle-orm";

const USER_ID = "f5a5f31a-61cd-43ad-8390-3e58efb7d4a9";

const YAHOO_BASE = "https://query1.finance.yahoo.com";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  Accept: "application/json",
};

const SYMBOL_MAP: Record<string, string> = {
  "NIFTY 50":   "^NSEI",
  "NIFTY BANK": "^NSEBANK",
};

const VALID_TYPES = new Set([
  "ema_crossover","orb","vwap_reversion","supertrend","rsi_mean_reversion",
  "bollinger_bands","oi_analysis","options_scalper","gamma_scalper",
  "ai_prediction","multi_trend","ema_pullback",
]);

const INTRADAY_TYPES = new Set(["orb","vwap_reversion","options_scalper","gamma_scalper"]);

async function fetchCandles(symbol: string, yInterval: string, range: string): Promise<Candle[]> {
  const ySymbol = SYMBOL_MAP[symbol];
  const url = `${YAHOO_BASE}/v8/finance/chart/${encodeURIComponent(ySymbol)}?interval=${yInterval}&range=${range}&includePrePost=false`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status} for ${symbol} ${yInterval}`);
  const json = await res.json() as any;
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`No data for ${symbol}`);
  const timestamps: number[] = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0];
  if (!q || timestamps.length === 0) throw new Error("No OHLCV");
  return timestamps.map((ts, i) => ({
    timestamp: new Date(ts * 1000),
    open:   q.open?.[i]   ?? 0,
    high:   q.high?.[i]   ?? 0,
    low:    q.low?.[i]    ?? 0,
    close:  q.close?.[i]  ?? 0,
    volume: q.volume?.[i] ?? 0,
  })).filter(c => c.open > 0 && c.close > 0);
}

async function main() {
  console.log("Clearing old backtests...");
  await db.delete(backtests);

  const allStrats = await db.select().from(strategies).where(eq(strategies.userId, USER_ID));
  const validStrats = allStrats.filter(s => VALID_TYPES.has(s.type));
  console.log(`Found ${validStrats.length} valid strategies.`);

  const symbolList = ["NIFTY 50", "NIFTY BANK"];

  const candleCache: Record<string, Candle[]> = {};
  console.log("Fetching historical data...");
  for (const sym of symbolList) {
    try {
      const daily = await fetchCandles(sym, "1d", "5y");
      candleCache[`${sym}:day`] = daily;
      console.log(`  ${sym} daily: ${daily.length} candles (${daily[0]?.timestamp.toDateString()} → ${daily.at(-1)?.timestamp.toDateString()})`);
    } catch (e: any) { console.error(`  Failed daily ${sym}: ${e.message}`); }
    await new Promise(r => setTimeout(r, 800));
    try {
      const m15 = await fetchCandles(sym, "15m", "60d");
      candleCache[`${sym}:15minute`] = m15;
      console.log(`  ${sym} 15min: ${m15.length} candles`);
    } catch (e: any) { console.error(`  Failed 15min ${sym}: ${e.message}`); }
    await new Promise(r => setTimeout(r, 800));
  }

  console.log("\nRunning backtests...");
  let total = 0;
  const results: Array<{ name: string; symbol: string; interval: string; winRate: number; totalReturn: number; totalTrades: number; totalPnl: number }> = [];

  for (const strat of validStrats) {
    const isIntraday = INTRADAY_TYPES.has(strat.type);
    const interval = isIntraday ? "15minute" : "day";

    for (const symbol of symbolList) {
      const key = `${symbol}:${interval}`;
      const candles = candleCache[key];
      if (!candles || candles.length < 50) {
        console.log(`  SKIP ${strat.name} / ${symbol} — insufficient data`);
        continue;
      }

      const params = DEFAULT_PARAMS[strat.type] ?? {};
      let result;
      try {
        result = runBacktest(candles, strat.type, symbol, params);
      } catch (e: any) {
        console.error(`  ERROR ${strat.name} / ${symbol}: ${e.message}`);
        continue;
      }

      const fromDate = candles[0].timestamp;
      const toDate   = candles.at(-1)!.timestamp;

      try {
        await db.insert(backtests).values({
          userId:        USER_ID,
          strategyId:    strat.id,
          strategyName:  strat.name,
          strategyType:  strat.type,
          symbol,
          interval,
          fromDate,
          toDate,
          parameters:    params,
          status:        "completed",
          totalReturn:   result.totalReturn,
          totalPnl:      result.totalPnl,
          winRate:       result.winRate,
          totalTrades:   result.totalTrades,
          maxDrawdown:   result.maxDrawdown,
          sharpeRatio:   result.sharpeRatio,
          profitFactor:  result.profitFactor,
          trades:        result.trades as any,
          equityCurve:   result.equityCurve as any,
        });
        results.push({
          name: strat.name,
          symbol,
          interval,
          winRate: result.winRate,
          totalReturn: result.totalReturn,
          totalTrades: result.totalTrades,
          totalPnl: result.totalPnl,
        });
        total++;
        console.log(`  ✓ ${strat.name.padEnd(35)} ${symbol.padEnd(12)} ${interval.padEnd(8)} | Trades: ${String(result.totalTrades).padStart(3)} | WR: ${result.winRate.toFixed(1).padStart(5)}% | P&L: ₹${Math.round(result.totalPnl).toLocaleString("en-IN")}`);
      } catch (e: any) {
        console.error(`  DB error ${strat.name} / ${symbol}: ${e.message}`);
      }
    }
  }

  console.log(`\n${"=".repeat(90)}`);
  console.log(`SUMMARY — ${total} backtests completed\n`);

  for (const sym of symbolList) {
    const symResults = results.filter(r => r.symbol === sym).sort((a, b) => b.winRate - a.winRate);
    console.log(`\n━━━ ${sym} ━━━`);
    console.log(`${"Strategy".padEnd(35)} ${"Interval".padEnd(10)} ${"Trades".padStart(6)} ${"Win Rate".padStart(10)} ${"Return".padStart(8)} ${"P&L".padStart(14)}`);
    console.log("─".repeat(90));
    for (const r of symResults) {
      const wr = r.winRate.toFixed(1) + "%";
      const ret = (r.totalReturn >= 0 ? "+" : "") + r.totalReturn.toFixed(2) + "%";
      const pnl = (r.totalPnl >= 0 ? "+" : "") + "₹" + Math.round(r.totalPnl).toLocaleString("en-IN");
      console.log(`${r.name.padEnd(35)} ${r.interval.padEnd(10)} ${String(r.totalTrades).padStart(6)} ${wr.padStart(10)} ${ret.padStart(8)} ${pnl.padStart(14)}`);
    }
  }

  console.log("\nDone.");
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
