import type { Candle } from "./backtest";

// ── Basic math helpers ────────────────────────────────────────
function ema(data: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result = new Array(data.length).fill(0);
  let prev = 0, started = false;
  for (let i = 0; i < data.length; i++) {
    if (!started && i >= period - 1) {
      prev = data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
      result[i] = prev; started = true;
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
  const result = new Array(closes.length).fill(50);
  let avgGain = 0, avgLoss = 0;
  for (let i = 1; i <= period && i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) avgGain += d; else avgLoss += Math.abs(d);
  }
  avgGain /= period; avgLoss /= period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const g = d > 0 ? d : 0, l = d < 0 ? Math.abs(d) : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

function atrArr(candles: Candle[], period = 14): number[] {
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const p = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - p), Math.abs(c.low - p));
  });
  const result = new Array(candles.length).fill(0);
  if (candles.length < period) return result;
  result[period - 1] = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < candles.length; i++)
    result[i] = (result[i - 1] * (period - 1) + tr[i]) / period;
  return result;
}

function macd(closes: number[], fast = 12, slow = 26, signal = 9) {
  const fastEma = ema(closes, fast);
  const slowEma = ema(closes, slow);
  const macdLine = fastEma.map((v, i) => (v && slowEma[i]) ? v - slowEma[i] : 0);
  const signalLine = ema(macdLine, signal);
  const histogram = macdLine.map((v, i) => v - signalLine[i]);
  return { macdLine, signalLine, histogram };
}

function bollingerBands(closes: number[], period = 20, mult = 2) {
  const mid = sma(closes, period);
  const upper: number[] = [], lower: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1) { upper.push(0); lower.push(0); continue; }
    const sl = closes.slice(i - period + 1, i + 1);
    const mean = mid[i];
    const sd = Math.sqrt(sl.reduce((a, b) => a + (b - mean) ** 2, 0) / period) * mult;
    upper.push(mean + sd); lower.push(mean - sd);
  }
  return { mid, upper, lower };
}

function supertrend(candles: Candle[], period = 10, multiplier = 3) {
  const atr = atrArr(candles, period);
  const up: number[] = [], dn: number[] = [];
  const trend = new Array(candles.length).fill(1);
  const st = new Array(candles.length).fill(0);
  for (let i = 0; i < candles.length; i++) {
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const bUp = hl2 - multiplier * atr[i];
    const bDn = hl2 + multiplier * atr[i];
    up.push(i > 0 ? (bUp > up[i-1] || candles[i-1].close < up[i-1] ? bUp : up[i-1]) : bUp);
    dn.push(i > 0 ? (bDn < dn[i-1] || candles[i-1].close > dn[i-1] ? bDn : dn[i-1]) : bDn);
    if (i === 0) { trend[i] = 1; st[i] = dn[i]; continue; }
    if (trend[i-1] === -1 && candles[i].close > dn[i-1]) trend[i] = 1;
    else if (trend[i-1] === 1 && candles[i].close < up[i-1]) trend[i] = -1;
    else trend[i] = trend[i-1];
    st[i] = trend[i] === 1 ? up[i] : dn[i];
  }
  return { trend, st };
}

function stochastic(candles: Candle[], kPeriod = 14, dPeriod = 3): { k: number[]; d: number[] } {
  const k = candles.map((_, i) => {
    if (i < kPeriod - 1) return 50;
    const slice = candles.slice(i - kPeriod + 1, i + 1);
    const hi = Math.max(...slice.map(c => c.high));
    const lo = Math.min(...slice.map(c => c.low));
    if (hi === lo) return 50;
    return ((candles[i].close - lo) / (hi - lo)) * 100;
  });
  const d = sma(k, dPeriod);
  return { k, d };
}

function adx(candles: Candle[], period = 14): number[] {
  const result = new Array(candles.length).fill(0);
  if (candles.length < period + 1) return result;
  const tr: number[] = [], plusDm: number[] = [], minusDm: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1];
    const curr = candles[i];
    tr.push(Math.max(curr.high - curr.low, Math.abs(curr.high - prev.close), Math.abs(curr.low - prev.close)));
    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;
    plusDm.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDm.push(downMove > upMove && downMove > 0 ? downMove : 0);
  }
  let atrSum = tr.slice(0, period).reduce((a, b) => a + b, 0);
  let pDmSum = plusDm.slice(0, period).reduce((a, b) => a + b, 0);
  let mDmSum = minusDm.slice(0, period).reduce((a, b) => a + b, 0);
  const dx: number[] = [];
  const calcDx = () => {
    const pDi = (pDmSum / atrSum) * 100;
    const mDi = (mDmSum / atrSum) * 100;
    const di = pDi + mDi;
    return di === 0 ? 0 : (Math.abs(pDi - mDi) / di) * 100;
  };
  dx.push(calcDx());
  for (let i = period; i < tr.length; i++) {
    atrSum = atrSum - atrSum / period + tr[i];
    pDmSum = pDmSum - pDmSum / period + plusDm[i];
    mDmSum = mDmSum - mDmSum / period + minusDm[i];
    dx.push(calcDx());
  }
  const adxLine = sma(dx, period);
  for (let i = 0; i < adxLine.length; i++) result[i + period] = adxLine[i];
  return result;
}

function cci(candles: Candle[], period = 20): number[] {
  const tp = candles.map(c => (c.high + c.low + c.close) / 3);
  return candles.map((_, i) => {
    if (i < period - 1) return 0;
    const slice = tp.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const mad = slice.reduce((a, b) => a + Math.abs(b - mean), 0) / period;
    return mad === 0 ? 0 : (tp[i] - mean) / (0.015 * mad);
  });
}

function williamsR(candles: Candle[], period = 14): number[] {
  return candles.map((_, i) => {
    if (i < period - 1) return -50;
    const slice = candles.slice(i - period + 1, i + 1);
    const hi = Math.max(...slice.map(c => c.high));
    const lo = Math.min(...slice.map(c => c.low));
    if (hi === lo) return -50;
    return ((hi - candles[i].close) / (hi - lo)) * -100;
  });
}

function vwapLine(candles: Candle[]): number[] {
  let cumPV = 0, cumVol = 0;
  return candles.map(c => {
    const tp = (c.high + c.low + c.close) / 3;
    cumPV += tp * (c.volume || 1);
    cumVol += c.volume || 1;
    return cumPV / cumVol;
  });
}

function obv(candles: Candle[]): number[] {
  const result = [0];
  for (let i = 1; i < candles.length; i++) {
    const prev = result[i - 1];
    if (candles[i].close > candles[i - 1].close) result.push(prev + (candles[i].volume || 1));
    else if (candles[i].close < candles[i - 1].close) result.push(prev - (candles[i].volume || 1));
    else result.push(prev);
  }
  return result;
}

// ── Signal types ─────────────────────────────────────────────
type Sig = 1 | 0 | -1; // BUY | NEUTRAL | SELL

export interface IndicatorResult {
  name: string;
  value: string;
  raw: number;
  signal: Sig;
  label: "BUY" | "SELL" | "NEUTRAL";
  description: string;
}

export interface AnalyticsResult {
  symbol: string;
  ltp: number;
  timestamp: string;
  aiScore: number;          // -100 to +100
  recommendation: "STRONG BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG SELL";
  buySignals: number;
  sellSignals: number;
  neutralSignals: number;
  indicators: IndicatorResult[];
  trend: { ema9: number; ema21: number; ema50: number; atr: number; vwap: number };
  suggestedTrade: {
    tradingsymbol: string;
    exchange: string;
    transaction_type: "BUY" | "SELL";
    order_type: "MARKET";
    product: "MIS";
    quantity: number;
  } | null;
}

function sigLabel(s: Sig): "BUY" | "SELL" | "NEUTRAL" {
  if (s === 1) return "BUY";
  if (s === -1) return "SELL";
  return "NEUTRAL";
}

export function computeAnalytics(symbol: string, candles: Candle[], ltp: number): AnalyticsResult {
  const n = candles.length;
  const closes = candles.map(c => c.close);
  const i = n - 1; // last index

  // ── Compute all indicators ──────────────────────────────────
  const ema9arr  = ema(closes, 9);
  const ema21arr = ema(closes, 21);
  const ema50arr = ema(closes, 50);
  const rsiArr   = rsi(closes, 14);
  const macdRes  = macd(closes, 12, 26, 9);
  const bbRes    = bollingerBands(closes, 20, 2);
  const stRes    = supertrend(candles, 10, 3);
  const stochRes = stochastic(candles, 14, 3);
  const adxRes   = adx(candles, 14);
  const cciRes   = cci(candles, 20);
  const wrRes    = williamsR(candles, 14);
  const vwapRes  = vwapLine(candles);
  const obvRes   = obv(candles);
  const atrRes   = atrArr(candles, 14);

  const e9  = ema9arr[i];
  const e21 = ema21arr[i];
  const e50 = ema50arr[i];
  const rsiVal  = rsiArr[i];
  const macdVal = macdRes.macdLine[i];
  const macdSig = macdRes.signalLine[i];
  const macdHist = macdRes.histogram[i];
  const bbUpper = bbRes.upper[i];
  const bbLower = bbRes.lower[i];
  const bbMid   = bbRes.mid[i];
  const stTrend = stRes.trend[i];
  const stVal   = stRes.st[i];
  const stochK  = stochRes.k[i];
  const stochD  = stochRes.d[i];
  const adxVal  = adxRes[i];
  const cciVal  = cciRes[i];
  const wrVal   = wrRes[i];
  const vwapVal = vwapRes[i];
  const obvCur  = obvRes[i];
  const obvPrev = obvRes[Math.max(0, i - 5)];
  const atrVal  = atrRes[i];

  // ── Individual signals ──────────────────────────────────────
  const indicators: IndicatorResult[] = [];

  // 1. RSI
  const rsiSig: Sig = rsiVal < 35 ? 1 : rsiVal > 65 ? -1 : 0;
  indicators.push({
    name: "RSI (14)", value: rsiVal.toFixed(1), raw: rsiVal, signal: rsiSig,
    label: sigLabel(rsiSig),
    description: rsiVal < 35 ? "Oversold — potential reversal up" : rsiVal > 65 ? "Overbought — potential reversal down" : "Neutral zone",
  });

  // 2. MACD
  const macdSigVal: Sig = macdVal > macdSig ? 1 : macdVal < macdSig ? -1 : 0;
  indicators.push({
    name: "MACD (12,26,9)", value: `${macdVal.toFixed(1)} / ${macdSig.toFixed(1)}`, raw: macdVal - macdSig,
    signal: macdSigVal, label: sigLabel(macdSigVal),
    description: macdVal > macdSig ? "MACD above signal — bullish momentum" : macdVal < macdSig ? "MACD below signal — bearish momentum" : "MACD crossing signal",
  });

  // 3. MACD Histogram
  const histSig: Sig = macdHist > 0 ? 1 : macdHist < 0 ? -1 : 0;
  indicators.push({
    name: "MACD Histogram", value: macdHist.toFixed(2), raw: macdHist,
    signal: histSig, label: sigLabel(histSig),
    description: macdHist > 0 ? "Positive histogram — buying pressure" : "Negative histogram — selling pressure",
  });

  // 4. EMA Trend (price vs EMA50)
  const emaSig: Sig = ltp > e50 ? 1 : ltp < e50 ? -1 : 0;
  indicators.push({
    name: "EMA Trend (9/21/50)", value: `${e9.toFixed(0)} / ${e21.toFixed(0)} / ${e50.toFixed(0)}`, raw: ltp - e50,
    signal: emaSig, label: sigLabel(emaSig),
    description: ltp > e50 ? "Price above EMA50 — uptrend" : "Price below EMA50 — downtrend",
  });

  // 5. EMA Crossover (9 vs 21)
  const xoSig: Sig = e9 > e21 ? 1 : e9 < e21 ? -1 : 0;
  indicators.push({
    name: "EMA Crossover (9/21)", value: e9 > e21 ? "9 > 21 ▲" : "9 < 21 ▼", raw: e9 - e21,
    signal: xoSig, label: sigLabel(xoSig),
    description: e9 > e21 ? "Fast EMA above slow — bullish" : "Fast EMA below slow — bearish",
  });

  // 6. Bollinger Bands
  const bbPct = bbUpper > bbLower ? ((ltp - bbLower) / (bbUpper - bbLower)) * 100 : 50;
  const bbSig: Sig = ltp < bbLower ? 1 : ltp > bbUpper ? -1 : 0;
  indicators.push({
    name: "Bollinger Bands (20,2)", value: `${bbPct.toFixed(0)}% of band`, raw: bbPct,
    signal: bbSig, label: sigLabel(bbSig),
    description: ltp < bbLower ? "Price below lower band — oversold" : ltp > bbUpper ? "Price above upper band — overbought" : `Price in band (${bbPct.toFixed(0)}%)`,
  });

  // 7. Supertrend
  const stSig: Sig = stTrend === 1 ? 1 : -1;
  indicators.push({
    name: "Supertrend (10,3)", value: stTrend === 1 ? `▲ ${stVal.toFixed(0)}` : `▼ ${stVal.toFixed(0)}`, raw: stTrend,
    signal: stSig, label: sigLabel(stSig),
    description: stTrend === 1 ? "Supertrend bullish — uptrend confirmed" : "Supertrend bearish — downtrend confirmed",
  });

  // 8. VWAP
  const vwapSig: Sig = ltp > vwapVal ? 1 : ltp < vwapVal ? -1 : 0;
  indicators.push({
    name: "VWAP", value: vwapVal.toFixed(0), raw: ltp - vwapVal,
    signal: vwapSig, label: sigLabel(vwapSig),
    description: ltp > vwapVal ? "Price above VWAP — bullish bias" : "Price below VWAP — bearish bias",
  });

  // 9. Stochastic
  const stochSig: Sig = stochK < 25 ? 1 : stochK > 75 ? -1 : 0;
  indicators.push({
    name: "Stochastic (14,3)", value: `%K ${stochK.toFixed(1)} / %D ${stochD.toFixed(1)}`, raw: stochK,
    signal: stochSig, label: sigLabel(stochSig),
    description: stochK < 25 ? "Stochastic oversold — reversal possible" : stochK > 75 ? "Stochastic overbought — pullback possible" : "Stochastic neutral",
  });

  // 10. ADX
  const adxSig: Sig = adxVal > 25 ? (stTrend === 1 ? 1 : -1) : 0;
  indicators.push({
    name: "ADX (14)", value: adxVal.toFixed(1), raw: adxVal,
    signal: adxSig, label: sigLabel(adxSig),
    description: adxVal > 40 ? "Strong trend" : adxVal > 25 ? "Moderate trend" : "Weak/no trend (ADX < 25)",
  });

  // 11. CCI
  const cciSig: Sig = cciVal < -100 ? 1 : cciVal > 100 ? -1 : 0;
  indicators.push({
    name: "CCI (20)", value: cciVal.toFixed(1), raw: cciVal,
    signal: cciSig, label: sigLabel(cciSig),
    description: cciVal < -100 ? "CCI oversold — bullish reversal" : cciVal > 100 ? "CCI overbought — bearish reversal" : "CCI neutral",
  });

  // 12. Williams %R
  const wrSig: Sig = wrVal < -80 ? 1 : wrVal > -20 ? -1 : 0;
  indicators.push({
    name: "Williams %R (14)", value: wrVal.toFixed(1), raw: wrVal,
    signal: wrSig, label: sigLabel(wrSig),
    description: wrVal < -80 ? "Williams %R oversold" : wrVal > -20 ? "Williams %R overbought" : "Williams %R neutral",
  });

  // 13. OBV Trend
  const obvSig: Sig = obvCur > obvPrev ? 1 : obvCur < obvPrev ? -1 : 0;
  indicators.push({
    name: "OBV Trend", value: obvCur > obvPrev ? "Rising ▲" : "Falling ▼", raw: obvCur - obvPrev,
    signal: obvSig, label: sigLabel(obvSig),
    description: obvCur > obvPrev ? "On-Balance Volume rising — accumulation" : "On-Balance Volume falling — distribution",
  });

  // ── Weights for AI score ────────────────────────────────────
  const weights = [2, 2, 1, 2, 2, 1.5, 2.5, 1.5, 1.5, 1, 1, 1, 1.5];
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const weightedSum = indicators.reduce((sum, ind, idx) => sum + ind.signal * weights[idx], 0);
  const aiScore = Math.round((weightedSum / totalWeight) * 100);

  const buySignals = indicators.filter(i => i.signal === 1).length;
  const sellSignals = indicators.filter(i => i.signal === -1).length;
  const neutralSignals = indicators.filter(i => i.signal === 0).length;

  const recommendation: AnalyticsResult["recommendation"] =
    aiScore >= 60 ? "STRONG BUY" :
    aiScore >= 25 ? "BUY" :
    aiScore <= -60 ? "STRONG SELL" :
    aiScore <= -25 ? "SELL" : "NEUTRAL";

  // ── Suggested trade ─────────────────────────────────────────
  const lotSize = symbol.includes("BANK") ? 15 : 25;
  const baseSym = symbol.includes("BANK") ? "BANKNIFTY" : "NIFTY";

  // Build a rough ATM futures symbol for the current month
  const now = new Date();
  const monthCode = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][now.getMonth()];
  const yr = String(now.getFullYear()).slice(2);
  const futSym = `${baseSym}${yr}${monthCode}FUT`;

  const suggestedTrade = recommendation !== "NEUTRAL" ? {
    tradingsymbol: futSym,
    exchange: "NFO" as const,
    transaction_type: (aiScore > 0 ? "BUY" : "SELL") as "BUY" | "SELL",
    order_type: "MARKET" as const,
    product: "MIS" as const,
    quantity: lotSize,
  } : null;

  return {
    symbol,
    ltp,
    timestamp: new Date().toISOString(),
    aiScore,
    recommendation,
    buySignals,
    sellSignals,
    neutralSignals,
    indicators,
    trend: { ema9: e9, ema21: e21, ema50: e50, atr: atrVal, vwap: vwapVal },
    suggestedTrade,
  };
}
