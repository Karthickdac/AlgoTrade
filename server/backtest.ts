export interface Candle {
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface BacktestTrade {
  entryTime: string;
  exitTime: string;
  side: "BUY" | "SELL";
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  pnlPct: number;
  exitReason: "TP" | "SL" | "EOD" | "END";
  contractName?: string;
  entryPremium?: number;
  exitPremium?: number;
  instrumentType?: string;
}

function normCDF(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((( 1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

function blackScholes(S: number, K: number, T: number, r: number, sigma: number, type: "call" | "put"): number {
  if (T <= 0) return Math.max(0, type === "call" ? S - K : K - S);
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  if (type === "call") return S * normCDF(d1) - K * Math.exp(-r * T) * normCDF(d2);
  return K * Math.exp(-r * T) * normCDF(-d2) - S * normCDF(-d1);
}

function atmStrike(price: number, symbol: string): number {
  const step = symbol.includes("BANK") ? 100 : 50;
  return Math.round(price / step) * step;
}

function optionPremium(S: number, strike: number, daysRemaining: number, symbol: string, type: "call" | "put"): number {
  const sigma = symbol.includes("BANK") ? 0.22 : 0.16;
  const r = 0.065;
  const T = Math.max(0, daysRemaining) / 365;
  return Math.max(0, blackScholes(S, strike, T, r, sigma, type));
}

function strikeForOffset(atm: number, symbol: string, offset: number, direction: "call" | "put"): number {
  const step = symbol.includes("BANK") ? 100 : 50;
  if (direction === "call") return atm + offset * step;
  return atm - offset * step;
}

function contractName(symbol: string, strike: number, type: "call" | "put", expiry: "weekly" | "monthly"): string {
  const base = symbol.includes("BANK") ? "BANKNIFTY" : "NIFTY";
  const suffix = type === "call" ? "CE" : "PE";
  return `${base} ${strike} ${suffix} (${expiry === "weekly" ? "Wkly" : "Mthly"})`;
}

export interface BacktestResult {
  totalTrades: number;
  winRate: number;
  totalPnl: number;
  totalReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
  profitFactor: number;
  trades: BacktestTrade[];
  equityCurve: { time: string; equity: number; drawdown: number }[];
}

function ema(data: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = new Array(data.length).fill(0);
  let started = false;
  let prev = 0;
  for (let i = 0; i < data.length; i++) {
    if (!started && i >= period - 1) {
      prev = data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
      result[i] = prev;
      started = true;
    } else if (started) {
      prev = data[i] * k + prev * (1 - k);
      result[i] = prev;
    }
  }
  return result;
}

function sma(data: number[], period: number): number[] {
  return data.map((_, i) =>
    i < period - 1 ? 0 : data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period
  );
}

function rsi(closes: number[], period = 14): number[] {
  const result: number[] = new Array(closes.length).fill(50);
  let avgGain = 0, avgLoss = 0;
  for (let i = 1; i <= period && i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) avgGain += diff; else avgLoss += Math.abs(diff);
  }
  avgGain /= period; avgLoss /= period;
  if (avgLoss === 0) { result[period] = 100; }
  else { result[period] = 100 - 100 / (1 + avgGain / avgLoss); }
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

function atr(candles: Candle[], period = 14): number[] {
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const prev = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev));
  });
  const result: number[] = new Array(candles.length).fill(0);
  let sum = tr.slice(0, period).reduce((a, b) => a + b, 0);
  result[period - 1] = sum / period;
  for (let i = period; i < candles.length; i++) {
    result[i] = (result[i - 1] * (period - 1) + tr[i]) / period;
  }
  return result;
}

function bollingerBands(closes: number[], period = 20, stdDevMult = 2) {
  const mid = sma(closes, period);
  const upper: number[] = [];
  const lower: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1) { upper.push(0); lower.push(0); continue; }
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = mid[i];
    const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / period;
    const sd = Math.sqrt(variance) * stdDevMult;
    upper.push(mean + sd);
    lower.push(mean - sd);
  }
  return { mid, upper, lower };
}

function vwap(candles: Candle[]): number[] {
  const result: number[] = [];
  let cumPV = 0, cumVol = 0;
  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const vol = c.volume || 1;
    cumPV += typical * vol;
    cumVol += vol;
    result.push(cumPV / cumVol);
  }
  return result;
}

function supertrend(candles: Candle[], period = 10, multiplier = 3) {
  const atrArr = atr(candles, period);
  const up: number[] = [];
  const dn: number[] = [];
  const trend: number[] = new Array(candles.length).fill(1);
  const st: number[] = new Array(candles.length).fill(0);
  for (let i = 0; i < candles.length; i++) {
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const basicUp = hl2 - multiplier * atrArr[i];
    const basicDn = hl2 + multiplier * atrArr[i];
    up.push(i > 0 ? (basicUp > up[i - 1] || candles[i - 1].close < up[i - 1] ? basicUp : up[i - 1]) : basicUp);
    dn.push(i > 0 ? (basicDn < dn[i - 1] || candles[i - 1].close > dn[i - 1] ? basicDn : dn[i - 1]) : basicDn);
    if (i === 0) { trend[i] = 1; st[i] = dn[i]; continue; }
    if (trend[i - 1] === -1 && candles[i].close > dn[i - 1]) trend[i] = 1;
    else if (trend[i - 1] === 1 && candles[i].close < up[i - 1]) trend[i] = -1;
    else trend[i] = trend[i - 1];
    st[i] = trend[i] === 1 ? up[i] : dn[i];
  }
  return { trend, st };
}

type Signal = 1 | -1 | 0;

export function generateSignals(type: string, candles: Candle[], params: Record<string, any>): Signal[] {
  const closes = candles.map(c => c.close);
  const n = candles.length;

  switch (type) {
    case "ema_crossover": {
      const fast = ema(closes, params.fastPeriod ?? 9);
      const slow = ema(closes, params.slowPeriod ?? 21);
      return candles.map((_, i) => {
        if (i === 0 || !fast[i] || !slow[i] || !fast[i - 1] || !slow[i - 1]) return 0;
        if (fast[i - 1] < slow[i - 1] && fast[i] > slow[i]) return 1;
        if (fast[i - 1] > slow[i - 1] && fast[i] < slow[i]) return -1;
        return 0;
      });
    }

    case "orb": {
      const minsPerBar = candles.length > 1
        ? (candles[1].timestamp.getTime() - candles[0].timestamp.getTime()) / 60000
        : 5;
      const barsInOrb = Math.max(1, Math.round((params.orbMinutes ?? 15) / minsPerBar));
      let orbHigh = 0, orbLow = Infinity, orbSet = false;
      return candles.map((c, i) => {
        if (i < barsInOrb) { orbHigh = Math.max(orbHigh, c.high); orbLow = Math.min(orbLow, c.low); return 0; }
        if (!orbSet) orbSet = true;
        if (c.close > orbHigh) return 1;
        if (c.close < orbLow) return -1;
        return 0;
      });
    }

    case "vwap_reversion": {
      const vw = vwap(candles);
      const devPct = params.deviationPct ?? 0.3;
      return candles.map((c, i) => {
        if (!vw[i]) return 0;
        const dev = ((c.close - vw[i]) / vw[i]) * 100;
        if (dev < -devPct) return 1;
        if (dev > devPct) return -1;
        return 0;
      });
    }

    case "supertrend": {
      const { trend } = supertrend(candles, params.atrPeriod ?? 10, params.multiplier ?? 3);
      return trend.map((t, i) => {
        if (i === 0) return 0;
        if (trend[i - 1] === -1 && t === 1) return 1;
        if (trend[i - 1] === 1 && t === -1) return -1;
        return 0;
      }) as Signal[];
    }

    case "rsi_mean_reversion": {
      const rsiArr = rsi(closes, params.period ?? 14);
      const os = params.oversold ?? 30;
      const ob = params.overbought ?? 70;
      return rsiArr.map((r, i) => {
        if (i === 0) return 0;
        if (rsiArr[i - 1] < os && r >= os) return 1;
        if (rsiArr[i - 1] > ob && r <= ob) return -1;
        return 0;
      }) as Signal[];
    }

    case "bollinger_bands": {
      const bb = bollingerBands(closes, params.period ?? 20, params.stdDev ?? 2);
      return candles.map((c, i) => {
        if (!bb.lower[i] || !bb.upper[i]) return 0;
        if (i > 0 && candles[i - 1].close < bb.lower[i - 1] && c.close > bb.lower[i]) return 1;
        if (i > 0 && candles[i - 1].close > bb.upper[i - 1] && c.close < bb.upper[i]) return -1;
        return 0;
      }) as Signal[];
    }

    case "oi_analysis": {
      const maShort = sma(closes, params.shortPeriod ?? 10);
      const maLong = sma(closes, params.longPeriod ?? 30);
      return candles.map((_, i) => {
        if (!maShort[i] || !maLong[i] || i === 0) return 0;
        if (maShort[i - 1] < maLong[i - 1] && maShort[i] > maLong[i]) return 1;
        if (maShort[i - 1] > maLong[i - 1] && maShort[i] < maLong[i]) return -1;
        return 0;
      }) as Signal[];
    }

    case "options_scalper": {
      const fastE = ema(closes, params.fastPeriod ?? 5);
      const slowE = ema(closes, params.slowPeriod ?? 13);
      const rsiArr = rsi(closes, 7);
      return candles.map((_, i) => {
        if (!fastE[i] || !slowE[i]) return 0;
        if (fastE[i] > slowE[i] && rsiArr[i] > 50 && rsiArr[i] < 70) return 1;
        if (fastE[i] < slowE[i] && rsiArr[i] < 50 && rsiArr[i] > 30) return -1;
        return 0;
      }) as Signal[];
    }

    case "gamma_scalper": {
      const atrArr = atr(candles, 10);
      const midE = ema(closes, 20);
      return candles.map((c, i) => {
        if (!midE[i] || !atrArr[i]) return 0;
        const dev = Math.abs(c.close - midE[i]);
        if (dev > atrArr[i] * 1.5 && c.close > midE[i]) return -1;
        if (dev > atrArr[i] * 1.5 && c.close < midE[i]) return 1;
        return 0;
      }) as Signal[];
    }

    case "ai_prediction": {
      const e9 = ema(closes, 9);
      const e21 = ema(closes, 21);
      const e50 = ema(closes, 50);
      const rsiArr = rsi(closes, 14);
      return candles.map((c, i) => {
        if (!e9[i] || !e21[i] || !e50[i]) return 0;
        const bullish = e9[i] > e21[i] && e21[i] > e50[i] && rsiArr[i] > 50 && rsiArr[i] < 70;
        const bearish = e9[i] < e21[i] && e21[i] < e50[i] && rsiArr[i] < 50 && rsiArr[i] > 30;
        if (i > 0) {
          const prevBull = e9[i - 1] > e21[i - 1] && e21[i - 1] > e50[i - 1];
          const prevBear = e9[i - 1] < e21[i - 1] && e21[i - 1] < e50[i - 1];
          if (!prevBull && bullish) return 1;
          if (!prevBear && bearish) return -1;
        }
        return 0;
      }) as Signal[];
    }

    case "multi_trend": {
      const e9   = ema(closes, params.ema1 ?? 9);
      const e21  = ema(closes, params.ema2 ?? 21);
      const e50  = ema(closes, params.ema3 ?? 50);
      const rsiArr = rsi(closes, params.rsiPeriod ?? 14);
      const atrArr = atr(candles, 14);
      let lastSignalBar = -10;
      return candles.map((c, i) => {
        if (i < 55 || !e9[i] || !e21[i] || !e50[i] || !atrArr[i]) return 0;
        if (i - lastSignalBar < 5) return 0;
        const tripleUp   = e9[i] > e21[i] && e21[i] > e50[i];
        const tripleDown = e9[i] < e21[i] && e21[i] < e50[i];
        const prevBars = candles.slice(Math.max(0, i - 15), i);
        const trendMaturity = prevBars.filter((_, j) => {
          const pe9 = e9[i - prevBars.length + j];
          const pe21 = e21[i - prevBars.length + j];
          const pe50 = e50[i - prevBars.length + j];
          return pe9 && pe21 && pe50 && pe9 > pe21 && pe21 > pe50;
        }).length;
        const trendMaturityDown = prevBars.filter((_, j) => {
          const pe9 = e9[i - prevBars.length + j];
          const pe21 = e21[i - prevBars.length + j];
          const pe50 = e50[i - prevBars.length + j];
          return pe9 && pe21 && pe50 && pe9 < pe21 && pe21 < pe50;
        }).length;
        const candleRange = c.high - c.low;
        const bodyPct = candleRange > 0 ? (c.close - c.low) / candleRange : 0;
        const bodyPctBear = candleRange > 0 ? (c.high - c.close) / candleRange : 0;
        const avgRange = atrArr[i];
        const e9Rising = e9[i] > e9[Math.max(0, i - 2)];
        const e9Falling = e9[i] < e9[Math.max(0, i - 2)];
        if (tripleUp && trendMaturity >= 8) {
          const nearZone = c.low <= e21[i] * 1.008 && c.close > e21[i];
          const strongBounce = c.close > c.open && bodyPct > 0.55 && candleRange >= avgRange * 0.7;
          if (nearZone && strongBounce && rsiArr[i] > 42 && rsiArr[i] < 66 && e9Rising) {
            lastSignalBar = i; return 1;
          }
        }
        if (tripleDown && trendMaturityDown >= 8) {
          const nearZone = c.high >= e21[i] * 0.992 && c.close < e21[i];
          const strongRejection = c.close < c.open && bodyPctBear > 0.55 && candleRange >= avgRange * 0.7;
          if (nearZone && strongRejection && rsiArr[i] < 58 && rsiArr[i] > 34 && e9Falling) {
            lastSignalBar = i; return -1;
          }
        }
        return 0;
      }) as Signal[];
    }

    case "ema_pullback": {
      const e21  = ema(closes, params.emaMid ?? 21);
      const e50  = ema(closes, params.emaSlow ?? 50);
      const e100 = ema(closes, params.emaLong ?? 100);
      const rsiArr = rsi(closes, params.rsiPeriod ?? 14);
      const atrArr = atr(candles, 14);
      const lookback = params.pullbackBars ?? 6;
      let lastSignalBar = -8;
      return candles.map((c, i) => {
        if (i < 105 || !e21[i] || !e50[i] || !e100[i] || !atrArr[i]) return 0;
        if (i - lastSignalBar < 6) return 0;
        const trendUp   = e21[i] > e50[i] && e50[i] > e100[i];
        const trendDown = e21[i] < e50[i] && e50[i] < e100[i];
        const pastBars = candles.slice(Math.max(0, i - lookback), i);
        const candleRange = c.high - c.low;
        const avgPbRange = pastBars.length > 0
          ? pastBars.reduce((s, b) => s + (b.high - b.low), 0) / pastBars.length
          : atrArr[i];
        const bodyPct = candleRange > 0 ? (c.close - c.low) / candleRange : 0;
        const bodyPctBear = candleRange > 0 ? (c.high - c.close) / candleRange : 0;
        const rangeExpansion = candleRange >= avgPbRange * 1.1;
        if (trendUp) {
          const recentLow    = Math.min(...pastBars.map(b => b.low).concat(c.low));
          const touchedZone  = recentLow <= e21[i] * 1.010;
          const closedAbove  = c.close > e21[i];
          const bullStrength = c.close > c.open && bodyPct > 0.60 && rangeExpansion;
          const rsiOk        = rsiArr[i] > 40 && rsiArr[i] < 65;
          const high30       = Math.max(...candles.slice(Math.max(0, i - 30), i + 1).map(b => b.high));
          const hadMomentum  = high30 > e50[i] * 1.02;
          if (touchedZone && closedAbove && bullStrength && rsiOk && hadMomentum) {
            lastSignalBar = i; return 1;
          }
        }
        if (trendDown) {
          const recentHigh   = Math.max(...pastBars.map(b => b.high).concat(c.high));
          const touchedZone  = recentHigh >= e21[i] * 0.990;
          const closedBelow  = c.close < e21[i];
          const bearStrength = c.close < c.open && bodyPctBear > 0.60 && rangeExpansion;
          const rsiOk        = rsiArr[i] > 35 && rsiArr[i] < 60;
          const low30        = Math.min(...candles.slice(Math.max(0, i - 30), i + 1).map(b => b.low));
          const hadMomentum  = low30 < e50[i] * 0.98;
          if (touchedZone && closedBelow && bearStrength && rsiOk && hadMomentum) {
            lastSignalBar = i; return -1;
          }
        }
        return 0;
      }) as Signal[];
    }

    default: {
      const f = ema(closes, 9);
      const s = ema(closes, 21);
      return candles.map((_, i) => {
        if (i === 0 || !f[i] || !s[i]) return 0;
        if (f[i - 1] < s[i - 1] && f[i] > s[i]) return 1;
        if (f[i - 1] > s[i - 1] && f[i] < s[i]) return -1;
        return 0;
      }) as Signal[];
    }
  }
}

const LOT_SIZE: Record<string, number> = {
  "NIFTY 50": 75,
  "NIFTY BANK": 30,
};

export function runBacktest(
  candles: Candle[],
  strategyType: string,
  symbol: string,
  params: Record<string, any>,
): BacktestResult {
  if (candles.length < 30) {
    return {
      totalTrades: 0, winRate: 0, totalPnl: 0, totalReturn: 0,
      maxDrawdown: 0, sharpeRatio: 0, profitFactor: 0,
      trades: [], equityCurve: [],
    };
  }

  const lot = LOT_SIZE[symbol] ?? 50;
  const startingCapital = 500000;
  const riskPct = params.riskPct ?? 1.5;
  const rrRatio = params.rrRatio ?? 1.5;

  const signals = generateSignals(strategyType, candles, params);
  const atrArr = atr(candles, 14);

  const trades: BacktestTrade[] = [];
  let equity = startingCapital;
  let peakEquity = startingCapital;
  let maxDrawdown = 0;
  const equityCurve: { time: string; equity: number; drawdown: number }[] = [];

  const instrType: string = params.instrumentType ?? "futures";
  const strikeOffsetN: number = params.strikeOffset ?? 0;
  const expiryDays: number = params.expiryDays ?? 7;

  let inTrade = false;
  let side: "BUY" | "SELL" = "BUY";
  let entryPrice = 0;
  let entryTime = new Date();
  let stopLoss = 0;
  let takeProfit = 0;
  let entryStrike = 0;
  let entryOptType: "call" | "put" = "call";
  let entryPremium = 0;
  let tradeContractName = "";

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const sig = signals[i - 1];
    const candleAtr = atrArr[i - 1] || (c.high - c.low);

    if (inTrade) {
      const isTP = side === "BUY" ? c.high >= takeProfit : c.low <= takeProfit;
      const isSL = side === "BUY" ? c.low <= stopLoss : c.high >= stopLoss;
      const isEnd = i === candles.length - 1;

      if (isTP || isSL || isEnd) {
        const exitPrice = isTP ? takeProfit : isSL ? stopLoss : c.close;
        const exitReason: BacktestTrade["exitReason"] = isTP ? "TP" : isSL ? "SL" : "END";

        let pnl: number;
        let exitPremiumVal: number | undefined;
        let pnlPct: number;

        if (instrType === "futures") {
          const priceDiff = side === "BUY" ? exitPrice - entryPrice : entryPrice - exitPrice;
          pnl = priceDiff * lot;
          pnlPct = (priceDiff / entryPrice) * 100;
        } else {
          const daysElapsed = (c.timestamp.getTime() - entryTime.getTime()) / (1000 * 60 * 60 * 24);
          const daysLeft = Math.max(0, expiryDays - daysElapsed);
          const exitPrem = optionPremium(exitPrice, entryStrike, daysLeft, symbol, entryOptType);
          exitPremiumVal = parseFloat(exitPrem.toFixed(2));
          if (instrType === "sell_options") {
            pnl = (entryPremium - exitPrem) * lot;
          } else {
            pnl = (exitPrem - entryPremium) * lot;
          }
          pnlPct = ((pnl) / (entryPremium * lot)) * 100;
        }

        equity += pnl;
        peakEquity = Math.max(peakEquity, equity);
        const dd = ((peakEquity - equity) / peakEquity) * 100;
        maxDrawdown = Math.max(maxDrawdown, dd);
        trades.push({
          entryTime: entryTime.toISOString(),
          exitTime: c.timestamp.toISOString(),
          side,
          entryPrice,
          exitPrice,
          pnl,
          pnlPct,
          exitReason,
          ...(instrType !== "futures" ? {
            contractName: tradeContractName,
            entryPremium,
            exitPremium: exitPremiumVal,
            instrumentType: instrType,
          } : { instrumentType: "futures" }),
        });
        inTrade = false;
      }
    }

    if (!inTrade && sig !== 0) {
      const slPoints = candleAtr * (params.slMultiplier ?? 1.5);
      if (slPoints < 1) continue;
      const tpPoints = slPoints * rrRatio;
      side = sig === 1 ? "BUY" : "SELL";
      entryPrice = c.open;
      entryTime = c.timestamp;
      stopLoss = side === "BUY" ? entryPrice - slPoints : entryPrice + slPoints;
      takeProfit = side === "BUY" ? entryPrice + tpPoints : entryPrice - tpPoints;

      if (instrType !== "futures") {
        const expType: "weekly" | "monthly" = expiryDays <= 8 ? "weekly" : "monthly";
        entryOptType = side === "BUY" ? "call" : "put";
        const atm = atmStrike(entryPrice, symbol);
        entryStrike = strikeForOffset(atm, symbol, strikeOffsetN, entryOptType);
        entryPremium = optionPremium(entryPrice, entryStrike, expiryDays, symbol, entryOptType);
        tradeContractName = contractName(symbol, entryStrike, entryOptType, expType);
      }

      inTrade = true;
    }

    equityCurve.push({
      time: c.timestamp.toISOString(),
      equity: Math.round(equity),
      drawdown: parseFloat(((peakEquity - equity) / peakEquity * 100).toFixed(2)),
    });
  }

  if (trades.length === 0) {
    return {
      totalTrades: 0, winRate: 0, totalPnl: 0, totalReturn: 0,
      maxDrawdown: 0, sharpeRatio: 0, profitFactor: 0,
      trades: [], equityCurve,
    };
  }

  const winners = trades.filter(t => t.pnl > 0);
  const losers = trades.filter(t => t.pnl <= 0);
  const grossProfit = winners.reduce((a, t) => a + t.pnl, 0);
  const grossLoss = Math.abs(losers.reduce((a, t) => a + t.pnl, 0));
  const totalPnl = trades.reduce((a, t) => a + t.pnl, 0);
  const winRate = (winners.length / trades.length) * 100;
  const totalReturn = ((equity - startingCapital) / startingCapital) * 100;
  const profitFactor = grossLoss === 0 ? (grossProfit > 0 ? 999 : 0) : grossProfit / grossLoss;

  const dailyReturns: number[] = [];
  let prevEquity = startingCapital;
  for (const point of equityCurve) {
    dailyReturns.push((point.equity - prevEquity) / prevEquity);
    prevEquity = point.equity;
  }
  const avgReturn = dailyReturns.reduce((a, b) => a + b, 0) / (dailyReturns.length || 1);
  const stdReturn = Math.sqrt(
    dailyReturns.reduce((a, b) => a + Math.pow(b - avgReturn, 2), 0) / (dailyReturns.length || 1)
  );
  const sharpeRatio = stdReturn === 0 ? 0 : parseFloat(((avgReturn / stdReturn) * Math.sqrt(252)).toFixed(2));

  return {
    totalTrades: trades.length,
    winRate: parseFloat(winRate.toFixed(2)),
    totalPnl: parseFloat(totalPnl.toFixed(2)),
    totalReturn: parseFloat(totalReturn.toFixed(2)),
    maxDrawdown: parseFloat(maxDrawdown.toFixed(2)),
    sharpeRatio,
    profitFactor: parseFloat(profitFactor.toFixed(2)),
    trades,
    equityCurve,
  };
}

export const DEFAULT_PARAMS: Record<string, Record<string, any>> = {
  ema_crossover:     { fastPeriod: 9, slowPeriod: 21, slMultiplier: 1.5, rrRatio: 1.5 },
  orb:               { orbMinutes: 15, slMultiplier: 1.0, rrRatio: 2.0 },
  vwap_reversion:    { deviationPct: 0.3, slMultiplier: 1.5, rrRatio: 1.5 },
  supertrend:        { atrPeriod: 10, multiplier: 3, slMultiplier: 1.0, rrRatio: 2.0 },
  rsi_mean_reversion:{ period: 14, oversold: 30, overbought: 70, slMultiplier: 1.5, rrRatio: 1.5 },
  bollinger_bands:   { period: 20, stdDev: 2, slMultiplier: 1.5, rrRatio: 1.5 },
  oi_analysis:       { shortPeriod: 10, longPeriod: 30, slMultiplier: 1.5, rrRatio: 1.5 },
  options_scalper:   { fastPeriod: 5, slowPeriod: 13, slMultiplier: 1.0, rrRatio: 1.5 },
  gamma_scalper:     { slMultiplier: 1.0, rrRatio: 1.0 },
  ai_prediction:     { slMultiplier: 1.5, rrRatio: 2.0 },
  multi_trend:       { ema1: 9, ema2: 21, ema3: 50, rsiPeriod: 14, zonePct: 0.8, slMultiplier: 1.0, rrRatio: 2.0 },
  ema_pullback:      { emaMid: 21, emaSlow: 50, emaLong: 100, rsiPeriod: 14, pullbackBars: 5, zonePct: 1.2, slMultiplier: 1.2, rrRatio: 2.5 },
};
