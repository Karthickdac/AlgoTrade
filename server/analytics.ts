import type { Candle } from "./backtest";

// ══════════════════════════════════════════════════════════════
//  TECHNICAL INDICATOR HELPERS
// ══════════════════════════════════════════════════════════════

function ema(data: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result = new Array(data.length).fill(0);
  let prev = 0, started = false;
  for (let i = 0; i < data.length; i++) {
    if (!started && i >= period - 1) {
      prev = data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
      result[i] = prev; started = true;
    } else if (started) { prev = data[i] * k + prev * (1 - k); result[i] = prev; }
  }
  return result;
}

function sma(data: number[], period: number): number[] {
  return data.map((_, i) =>
    i < period - 1 ? 0 : data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period
  );
}

function rsiArr(closes: number[], period = 14): number[] {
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

function atrLine(candles: Candle[], period = 14): number[] {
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
  const fE = ema(closes, fast), sE = ema(closes, slow);
  const macdLine = fE.map((v, i) => (v && sE[i]) ? v - sE[i] : 0);
  const signalLine = ema(macdLine, signal);
  return { macdLine, signalLine, histogram: macdLine.map((v, i) => v - signalLine[i]) };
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

function supertrendLine(candles: Candle[], period = 10, multiplier = 3) {
  const atr = atrLine(candles, period);
  const up: number[] = [], dn: number[] = [];
  const trend = new Array(candles.length).fill(1);
  const st = new Array(candles.length).fill(0);
  for (let i = 0; i < candles.length; i++) {
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const bUp = hl2 - multiplier * atr[i], bDn = hl2 + multiplier * atr[i];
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

function stochastic(candles: Candle[], kPeriod = 14, dPeriod = 3) {
  const k = candles.map((_, i) => {
    if (i < kPeriod - 1) return 50;
    const sl = candles.slice(i - kPeriod + 1, i + 1);
    const hi = Math.max(...sl.map(c => c.high)), lo = Math.min(...sl.map(c => c.low));
    return hi === lo ? 50 : ((candles[i].close - lo) / (hi - lo)) * 100;
  });
  return { k, d: sma(k, dPeriod) };
}

function adxLine(candles: Candle[], period = 14): number[] {
  const result = new Array(candles.length).fill(0);
  if (candles.length < period + 1) return result;
  const tr: number[] = [], pDm: number[] = [], mDm: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const pr = candles[i - 1], cr = candles[i];
    tr.push(Math.max(cr.high - cr.low, Math.abs(cr.high - pr.close), Math.abs(cr.low - pr.close)));
    const up = cr.high - pr.high, dn = pr.low - cr.low;
    pDm.push(up > dn && up > 0 ? up : 0);
    mDm.push(dn > up && dn > 0 ? dn : 0);
  }
  let aS = tr.slice(0, period).reduce((a, b) => a + b, 0);
  let pS = pDm.slice(0, period).reduce((a, b) => a + b, 0);
  let mS = mDm.slice(0, period).reduce((a, b) => a + b, 0);
  const dx: number[] = [];
  const calcDx = () => {
    const pDi = (pS / aS) * 100, mDi = (mS / aS) * 100, di = pDi + mDi;
    return di === 0 ? 0 : (Math.abs(pDi - mDi) / di) * 100;
  };
  dx.push(calcDx());
  for (let i = period; i < tr.length; i++) {
    aS = aS - aS / period + tr[i]; pS = pS - pS / period + pDm[i]; mS = mS - mS / period + mDm[i];
    dx.push(calcDx());
  }
  const adxL = sma(dx, period);
  for (let i = 0; i < adxL.length; i++) result[i + period] = adxL[i];
  return result;
}

function cciLine(candles: Candle[], period = 20): number[] {
  const tp = candles.map(c => (c.high + c.low + c.close) / 3);
  return candles.map((_, i) => {
    if (i < period - 1) return 0;
    const sl = tp.slice(i - period + 1, i + 1);
    const mean = sl.reduce((a, b) => a + b, 0) / period;
    const mad = sl.reduce((a, b) => a + Math.abs(b - mean), 0) / period;
    return mad === 0 ? 0 : (tp[i] - mean) / (0.015 * mad);
  });
}

function williamsR(candles: Candle[], period = 14): number[] {
  return candles.map((_, i) => {
    if (i < period - 1) return -50;
    const sl = candles.slice(i - period + 1, i + 1);
    const hi = Math.max(...sl.map(c => c.high)), lo = Math.min(...sl.map(c => c.low));
    return hi === lo ? -50 : ((hi - candles[i].close) / (hi - lo)) * -100;
  });
}

function vwapLine(candles: Candle[]): number[] {
  let cumPV = 0, cumVol = 0;
  return candles.map(c => {
    const tp = (c.high + c.low + c.close) / 3;
    cumPV += tp * (c.volume || 1); cumVol += c.volume || 1;
    return cumPV / cumVol;
  });
}

function obvLine(candles: Candle[]): number[] {
  const result = [0];
  for (let i = 1; i < candles.length; i++) {
    const prev = result[i - 1];
    if (candles[i].close > candles[i - 1].close) result.push(prev + (candles[i].volume || 1));
    else if (candles[i].close < candles[i - 1].close) result.push(prev - (candles[i].volume || 1));
    else result.push(prev);
  }
  return result;
}

// Historical Volatility (annualized)
function historicalVolatility(closes: number[], period = 20): number {
  if (closes.length < period + 1) return 0.18;
  const returns: number[] = [];
  for (let i = closes.length - period; i < closes.length; i++)
    returns.push(Math.log(closes[i] / closes[i - 1]));
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  return Math.sqrt(variance * 252);
}

// ══════════════════════════════════════════════════════════════
//  BLACK-SCHOLES OPTIONS PRICING
// ══════════════════════════════════════════════════════════════

function normCDF(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function blackScholes(S: number, K: number, T: number, r: number, sigma: number, type: "call" | "put") {
  if (T <= 0) return { price: Math.max(0, type === "call" ? S - K : K - S), delta: type === "call" ? (S > K ? 1 : 0) : (K > S ? -1 : 0), theta: 0, gamma: 0, vega: 0 };
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const nd1 = normCDF(type === "call" ? d1 : -d1);
  const nd2 = normCDF(type === "call" ? d2 : -d2);
  const npd1 = normPDF(d1);
  const price = type === "call"
    ? S * normCDF(d1) - K * Math.exp(-r * T) * normCDF(d2)
    : K * Math.exp(-r * T) * normCDF(-d2) - S * normCDF(-d1);
  const delta = type === "call" ? normCDF(d1) : normCDF(d1) - 1;
  const gamma = npd1 / (S * sigma * sqrtT);
  const theta = (-(S * npd1 * sigma) / (2 * sqrtT) - r * K * Math.exp(-r * T) * (type === "call" ? normCDF(d2) : normCDF(-d2))) / 365;
  const vega  = S * npd1 * sqrtT / 100;
  return { price: Math.max(0, price), delta, theta, gamma, vega };
}

// ══════════════════════════════════════════════════════════════
//  EXPIRY & SYMBOL HELPERS
// ══════════════════════════════════════════════════════════════

const MONTH_3 = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
const WEEK_CODE = ["1","2","3","4","5","6","7","8","9","O","N","D"];

function nextThursday(from: Date = new Date()): Date {
  const d = new Date(from);
  const day = d.getDay(); // 0=Sun..6=Sat, 4=Thu
  const daysToThu = (4 - day + 7) % 7;
  d.setDate(d.getDate() + (daysToThu === 0 ? 7 : daysToThu));
  d.setHours(15, 30, 0, 0);
  return d;
}

function lastThursdayOfMonth(year: number, month: number): Date {
  const lastDay = new Date(year, month + 1, 0);
  const day = lastDay.getDay();
  lastDay.setDate(lastDay.getDate() - ((day - 4 + 7) % 7));
  lastDay.setHours(15, 30, 0, 0);
  return lastDay;
}

function getMonthlyExpiry(): Date {
  const now = new Date();
  let expiry = lastThursdayOfMonth(now.getFullYear(), now.getMonth());
  if (expiry <= now) expiry = lastThursdayOfMonth(now.getFullYear(), now.getMonth() + 1);
  return expiry;
}

function daysTo(d: Date): number {
  return Math.max(1, Math.ceil((d.getTime() - Date.now()) / 86400000));
}

function fmtExpiry(d: Date): string {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function weeklySymbol(base: string, expiry: Date, strike: number, type: "CE" | "PE"): string {
  const yy = String(expiry.getFullYear()).slice(2);
  const m  = expiry.getMonth(); // 0-indexed
  const code = m < 9 ? String(m + 1) : WEEK_CODE[m]; // 1-9, O, N, D
  const dd = String(expiry.getDate()).padStart(2, "0");
  return `${base}${yy}${code}${dd}${strike}${type}`;
}

function monthlySymbol(base: string, expiry: Date, strike: number, type: "CE" | "PE"): string {
  const yy  = String(expiry.getFullYear()).slice(2);
  const mon = MONTH_3[expiry.getMonth()];
  return `${base}${yy}${mon}${strike}${type}`;
}

// ══════════════════════════════════════════════════════════════
//  TYPES
// ══════════════════════════════════════════════════════════════

type Sig = 1 | 0 | -1;

export interface IndicatorResult {
  name: string;
  value: string;
  raw: number;
  signal: Sig;
  label: "BUY" | "SELL" | "NEUTRAL";
  description: string;
}

export interface OptionLeg {
  tradingsymbol: string;
  exchange: "NFO";
  strike: number;
  optionType: "CE" | "PE";
  expiryType: "weekly" | "monthly";
  expiry: string;
  daysToExpiry: number;
  premium: number;
  delta: number;
  theta: number;
  gamma: number;
  vega: number;
  iv: number;
  transaction_type: "BUY" | "SELL";
  quantity: number;
  lotSize: number;
}

export interface OptionsStrategy {
  id: string;
  name: string;
  emoji: string;
  bias: "BULLISH" | "BEARISH" | "NEUTRAL" | "VOLATILE";
  riskType: "LIMITED" | "UNLIMITED";
  legs: OptionLeg[];
  netPremium: number;
  maxRisk: number;
  maxProfit: number | null;
  breakevenPoints: number[];
  rationale: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  conditions: string[];
}

export interface StrategySignal {
  id: string;
  name: string;
  type: string;
  signal: "BULLISH" | "BEARISH" | "NEUTRAL";
  strength: "STRONG" | "MODERATE" | "WEAK";
  entryConditions: { condition: string; met: boolean }[];
  entry: number | null;
  stopLoss: number | null;
  target: number | null;
  rr: string;
  reasoning: string;
}

export interface AnalyticsResult {
  symbol: string;
  ltp: number;
  hv: number;
  timestamp: string;
  aiScore: number;
  recommendation: "STRONG BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG SELL";
  buySignals: number;
  sellSignals: number;
  neutralSignals: number;
  indicators: IndicatorResult[];
  trend: { ema9: number; ema21: number; ema50: number; atr: number; vwap: number };
  optionsStrategies: OptionsStrategy[];
  strategySignals: StrategySignal[];
}

function sigLabel(s: Sig): "BUY" | "SELL" | "NEUTRAL" {
  return s === 1 ? "BUY" : s === -1 ? "SELL" : "NEUTRAL";
}

// ══════════════════════════════════════════════════════════════
//  OPTIONS STRATEGY BUILDER
// ══════════════════════════════════════════════════════════════

function buildLeg(
  base: string, S: number, K: number, type: "CE" | "PE",
  expiryType: "weekly" | "monthly", expiry: Date, dte: number,
  hv: number, side: "BUY" | "SELL", lotSize: number, lots = 1
): OptionLeg {
  const bs = blackScholes(S, K, dte / 365, 0.065, hv, type === "CE" ? "call" : "put");
  const sym = expiryType === "weekly"
    ? weeklySymbol(base, expiry, K, type)
    : monthlySymbol(base, expiry, K, type);
  return {
    tradingsymbol: sym,
    exchange: "NFO",
    strike: K,
    optionType: type,
    expiryType,
    expiry: fmtExpiry(expiry),
    daysToExpiry: dte,
    premium: Math.round(bs.price * 20) / 20,
    delta: Math.round(bs.delta * 1000) / 1000,
    theta: Math.round(bs.theta * 100) / 100,
    gamma: Math.round(bs.gamma * 10000) / 10000,
    vega: Math.round(bs.vega * 100) / 100,
    iv: Math.round(hv * 10000) / 100,
    transaction_type: side,
    quantity: lots * lotSize,
    lotSize,
  };
}

function buildOptionsStrategies(
  symbol: string, S: number, hv: number,
  aiScore: number, atrVal: number
): OptionsStrategy[] {
  const isBank = symbol.includes("BANK");
  const base = isBank ? "BANKNIFTY" : "NIFTY";
  const step = isBank ? 100 : 50;
  const lotSize = isBank ? 15 : 25;

  const atm = Math.round(S / step) * step;
  const otm1 = atm + step, otm2 = atm + 2 * step;
  const odm1 = atm - step, odm2 = atm - 2 * step;

  const wExpiry = nextThursday();
  const mExpiry = getMonthlyExpiry();
  const wDte = daysTo(wExpiry), mDte = daysTo(mExpiry);

  // Use monthly if weekly DTE < 5
  const useWeekly = wDte >= 5;
  const expiry = useWeekly ? wExpiry : mExpiry;
  const dte    = useWeekly ? wDte : mDte;
  const eType  = useWeekly ? "weekly" : "monthly" as const;

  const L = (K: number, type: "CE" | "PE", side: "BUY" | "SELL", lots = 1) =>
    buildLeg(base, S, K, type, eType, expiry, dte, hv, side, lotSize, lots);

  const isBullish = aiScore >= 25;
  const isBearish = aiScore <= -25;
  const isNeutral = !isBullish && !isBearish;

  const strategies: OptionsStrategy[] = [];

  // ── 1. Long ATM Call / Put ────────────────────────────────
  if (isBullish) {
    const leg = L(atm, "CE", "BUY");
    strategies.push({
      id: "long-atm-call",
      name: "Long ATM Call",
      emoji: "📈",
      bias: "BULLISH",
      riskType: "LIMITED",
      legs: [leg],
      netPremium: leg.premium,
      maxRisk: leg.premium * lotSize,
      maxProfit: null,
      breakevenPoints: [atm + leg.premium],
      rationale: `Buy ATM Call at ₹${leg.premium} premium. Profits if ${base} rallies above ₹${(atm + leg.premium).toFixed(0)}. Simple directional play with limited risk.`,
      confidence: aiScore >= 60 ? "HIGH" : "MEDIUM",
      conditions: ["AI score bullish", "Trend aligned upward"],
    });
  } else if (isBearish) {
    const leg = L(atm, "PE", "BUY");
    strategies.push({
      id: "long-atm-put",
      name: "Long ATM Put",
      emoji: "📉",
      bias: "BEARISH",
      riskType: "LIMITED",
      legs: [leg],
      netPremium: leg.premium,
      maxRisk: leg.premium * lotSize,
      maxProfit: null,
      breakevenPoints: [atm - leg.premium],
      rationale: `Buy ATM Put at ₹${leg.premium} premium. Profits if ${base} falls below ₹${(atm - leg.premium).toFixed(0)}. Simple directional play with limited risk.`,
      confidence: aiScore <= -60 ? "HIGH" : "MEDIUM",
      conditions: ["AI score bearish", "Trend aligned downward"],
    });
  }

  // ── 2. Bull Call Spread / Bear Put Spread ─────────────────
  if (isBullish) {
    const buy = L(atm, "CE", "BUY");
    const sell = L(otm1, "CE", "SELL");
    const net = buy.premium - sell.premium;
    strategies.push({
      id: "bull-call-spread",
      name: "Bull Call Spread",
      emoji: "🐂",
      bias: "BULLISH",
      riskType: "LIMITED",
      legs: [buy, sell],
      netPremium: net,
      maxRisk: net * lotSize,
      maxProfit: (step - net) * lotSize,
      breakevenPoints: [atm + net],
      rationale: `Buy ${atm}CE @ ₹${buy.premium}, Sell ${otm1}CE @ ₹${sell.premium}. Net cost ₹${net.toFixed(0)}/share. Max profit ₹${((step - net) * lotSize).toFixed(0)} if ${base} > ${otm1}.`,
      confidence: "HIGH",
      conditions: ["Moderate bullish bias preferred", "Reduces premium cost"],
    });
  } else if (isBearish) {
    const buy = L(atm, "PE", "BUY");
    const sell = L(odm1, "PE", "SELL");
    const net = buy.premium - sell.premium;
    strategies.push({
      id: "bear-put-spread",
      name: "Bear Put Spread",
      emoji: "🐻",
      bias: "BEARISH",
      riskType: "LIMITED",
      legs: [buy, sell],
      netPremium: net,
      maxRisk: net * lotSize,
      maxProfit: (step - net) * lotSize,
      breakevenPoints: [atm - net],
      rationale: `Buy ${atm}PE @ ₹${buy.premium}, Sell ${odm1}PE @ ₹${sell.premium}. Net cost ₹${net.toFixed(0)}/share. Max profit ₹${((step - net) * lotSize).toFixed(0)} if ${base} < ${odm1}.`,
      confidence: "HIGH",
      conditions: ["Moderate bearish bias preferred", "Reduces premium cost"],
    });
  }

  // ── 3. OTM Speculative (high confidence only) ────────────
  if (aiScore >= 50) {
    const leg = L(otm1, "CE", "BUY");
    strategies.push({
      id: "otm-call",
      name: "OTM Call (Aggressive)",
      emoji: "🚀",
      bias: "BULLISH",
      riskType: "LIMITED",
      legs: [leg],
      netPremium: leg.premium,
      maxRisk: leg.premium * lotSize,
      maxProfit: null,
      breakevenPoints: [otm1 + leg.premium],
      rationale: `Aggressive play — buy ${otm1}CE at ₹${leg.premium}. High reward if ${base} surges above ₹${(otm1 + leg.premium).toFixed(0)}, but lower probability.`,
      confidence: "LOW",
      conditions: ["Strong AI score ≥ 50", "High momentum required", "Use small position size"],
    });
  } else if (aiScore <= -50) {
    const leg = L(odm1, "PE", "BUY");
    strategies.push({
      id: "otm-put",
      name: "OTM Put (Aggressive)",
      emoji: "💀",
      bias: "BEARISH",
      riskType: "LIMITED",
      legs: [leg],
      netPremium: leg.premium,
      maxRisk: leg.premium * lotSize,
      maxProfit: null,
      breakevenPoints: [odm1 - leg.premium],
      rationale: `Aggressive play — buy ${odm1}PE at ₹${leg.premium}. High reward if ${base} crashes below ₹${(odm1 - leg.premium).toFixed(0)}, but lower probability.`,
      confidence: "LOW",
      conditions: ["Strong AI score ≤ −50", "High bearish momentum required"],
    });
  }

  // ── 4. Long Straddle (volatile / high HV) ─────────────────
  if (isNeutral || hv > 0.22) {
    const callLeg = L(atm, "CE", "BUY");
    const putLeg  = L(atm, "PE", "BUY");
    const net = callLeg.premium + putLeg.premium;
    strategies.push({
      id: "long-straddle",
      name: "Long Straddle",
      emoji: "⚡",
      bias: "VOLATILE",
      riskType: "LIMITED",
      legs: [callLeg, putLeg],
      netPremium: net,
      maxRisk: net * lotSize,
      maxProfit: null,
      breakevenPoints: [atm - net, atm + net],
      rationale: `Buy ${atm}CE + ${atm}PE. Profits on big move either way. Break-even: below ₹${(atm - net).toFixed(0)} or above ₹${(atm + net).toFixed(0)}. IV: ${(hv * 100).toFixed(1)}%.`,
      confidence: hv > 0.22 ? "HIGH" : "MEDIUM",
      conditions: [`HV at ${(hv * 100).toFixed(1)}%`, "Expecting big event or breakout", "Neutral on direction"],
    });
  }

  // ── 5. Short Iron Condor (neutral / low HV) ───────────────
  if (isNeutral && hv < 0.20) {
    const scL = L(otm2, "CE", "SELL");
    const bcL = L(otm1, "CE", "BUY");
    const spL = L(odm2, "PE", "SELL");
    const bpL = L(odm1, "PE", "BUY");
    const credit = (scL.premium - bcL.premium) + (spL.premium - bpL.premium);
    strategies.push({
      id: "iron-condor",
      name: "Short Iron Condor",
      emoji: "🦅",
      bias: "NEUTRAL",
      riskType: "LIMITED",
      legs: [scL, bcL, spL, bpL],
      netPremium: -credit,
      maxRisk: (step - credit) * lotSize,
      maxProfit: credit * lotSize,
      breakevenPoints: [odm1 - credit, otm1 + credit],
      rationale: `Sell ${otm2}CE, Buy ${otm1}CE, Sell ${odm2}PE, Buy ${odm1}PE. Collect ₹${credit.toFixed(0)} premium. Profitable if ${base} stays between ${odm1}–${otm1}.`,
      confidence: "HIGH",
      conditions: [`Low HV ${(hv * 100).toFixed(1)}%`, "Range-bound market expected", "Sell overpriced premium"],
    });
  }

  // ── 6. Short Strangle (premium decay play) ────────────────
  if (isNeutral) {
    const scL = L(otm1, "CE", "SELL");
    const spL = L(odm1, "PE", "SELL");
    const credit = scL.premium + spL.premium;
    strategies.push({
      id: "short-strangle",
      name: "Short Strangle",
      emoji: "🎪",
      bias: "NEUTRAL",
      riskType: "UNLIMITED",
      legs: [scL, spL],
      netPremium: -credit,
      maxRisk: 999999,
      maxProfit: credit * lotSize,
      breakevenPoints: [odm1 - credit, otm1 + credit],
      rationale: `Sell ${otm1}CE + ${odm1}PE. Collect ₹${credit.toFixed(0)}/share = ₹${(credit * lotSize).toFixed(0)} total. Profit from time decay if market stays between ${odm1}–${otm1}. Requires hedging.`,
      confidence: "MEDIUM",
      conditions: ["Use only with hedged position", "Monitor margin requirements", `Range: ₹${odm1}–₹${otm1}`],
    });
  }

  return strategies;
}

// ══════════════════════════════════════════════════════════════
//  COMPREHENSIVE STRATEGY SIGNAL ANALYSIS
// ══════════════════════════════════════════════════════════════

function buildStrategySignals(candles: Candle[], ltp: number, symbol: string): StrategySignal[] {
  const closes = candles.map(c => c.close);
  const n = candles.length;
  const i = n - 1;

  const e9   = ema(closes, 9);
  const e21  = ema(closes, 21);
  const e50  = ema(closes, 50);
  const e200 = ema(closes, 200);
  const rsi  = rsiArr(closes, 14);
  const macdRes = macd(closes, 12, 26, 9);
  const bbRes   = bollingerBands(closes, 20, 2);
  const stRes   = supertrendLine(candles, 10, 3);
  const atr     = atrLine(candles, 14);
  const vwap    = vwapLine(candles);
  const stoch   = stochastic(candles, 14, 3);
  const adx     = adxLine(candles, 14);
  const cci     = cciLine(candles, 20);
  const wr      = williamsR(candles, 14);
  const obv     = obvLine(candles);

  const step = symbol.includes("BANK") ? 100 : 50;
  const atrVal = atr[i];
  const rsiVal = rsi[i];

  const signals: StrategySignal[] = [];

  // Helper to get signal direction and strength
  const scoreToDir = (score: number): { signal: "BULLISH" | "BEARISH" | "NEUTRAL"; strength: "STRONG" | "MODERATE" | "WEAK" } => ({
    signal: score > 1 ? "BULLISH" : score < -1 ? "BEARISH" : "NEUTRAL",
    strength: Math.abs(score) >= 3 ? "STRONG" : Math.abs(score) >= 2 ? "MODERATE" : "WEAK",
  });

  // 1. EMA Crossover
  {
    const bullScore = (e9[i] > e21[i] ? 1 : 0) + (e21[i] > e50[i] ? 1 : 0) + (ltp > e50[i] ? 1 : 0);
    const bearScore = (e9[i] < e21[i] ? 1 : 0) + (e21[i] < e50[i] ? 1 : 0) + (ltp < e50[i] ? 1 : 0);
    const score = bullScore - bearScore;
    const { signal, strength } = scoreToDir(score);
    const entry = ltp;
    const sl = signal === "BULLISH" ? Math.min(e21[i], ltp - atrVal) : Math.max(e21[i], ltp + atrVal);
    const tgt = signal === "BULLISH" ? ltp + 2 * atrVal : ltp - 2 * atrVal;
    signals.push({
      id: "ema_crossover", name: "EMA Crossover", type: "Trend Following",
      signal, strength,
      entryConditions: [
        { condition: `EMA9 (${e9[i].toFixed(0)}) > EMA21 (${e21[i].toFixed(0)})`, met: e9[i] > e21[i] },
        { condition: `EMA21 (${e21[i].toFixed(0)}) > EMA50 (${e50[i].toFixed(0)})`, met: e21[i] > e50[i] },
        { condition: `Price above EMA50`, met: ltp > e50[i] },
      ],
      entry, stopLoss: Math.round(sl), target: Math.round(tgt),
      rr: `1:2`,
      reasoning: `Triple EMA stack ${e9[i] > e21[i] && e21[i] > e50[i] ? "✅ aligned" : "❌ mixed"}. Price ${ltp > e50[i] ? "above" : "below"} EMA50. Trend ${signal.toLowerCase()}.`,
    });
  }

  // 2. RSI Mean Reversion
  {
    const isBull = rsiVal < 40;
    const isBear = rsiVal > 60;
    const { signal, strength } = { signal: isBull ? "BULLISH" as const : isBear ? "BEARISH" as const : "NEUTRAL" as const, strength: rsiVal < 30 || rsiVal > 70 ? "STRONG" as const : rsiVal < 40 || rsiVal > 60 ? "MODERATE" as const : "WEAK" as const };
    const entry = ltp;
    const sl = isBull ? ltp - atrVal * 1.5 : ltp + atrVal * 1.5;
    const tgt = isBull ? ltp + atrVal * 2.5 : ltp - atrVal * 2.5;
    signals.push({
      id: "rsi_reversal", name: "RSI Mean Reversion", type: "Mean Reversion",
      signal, strength,
      entryConditions: [
        { condition: `RSI(14) = ${rsiVal.toFixed(1)}`, met: rsiVal < 40 || rsiVal > 60 },
        { condition: isBull ? "RSI oversold < 40" : "RSI overbought > 60", met: isBull || isBear },
        { condition: "Price near support/resistance", met: Math.abs(ltp - bbRes.mid[i]) > atrVal },
      ],
      entry, stopLoss: Math.round(sl), target: Math.round(tgt),
      rr: "1:1.7",
      reasoning: `RSI at ${rsiVal.toFixed(1)}. ${rsiVal < 30 ? "Extreme oversold — reversal expected" : rsiVal > 70 ? "Extreme overbought — pullback expected" : rsiVal < 40 ? "Oversold zone" : rsiVal > 60 ? "Overbought zone" : "Neutral zone, wait for extremes"}.`,
    });
  }

  // 3. Supertrend
  {
    const stTrend = stRes.trend[i];
    const signal = stTrend === 1 ? "BULLISH" as const : "BEARISH" as const;
    const strength = adx[i] > 30 ? "STRONG" as const : adx[i] > 20 ? "MODERATE" as const : "WEAK" as const;
    const sl = Math.round(stRes.st[i]);
    const dist = Math.abs(ltp - sl);
    signals.push({
      id: "supertrend", name: "Supertrend", type: "Trend Following",
      signal, strength,
      entryConditions: [
        { condition: `Supertrend ${stTrend === 1 ? "bullish" : "bearish"}`, met: true },
        { condition: `ADX = ${adx[i].toFixed(1)} (trend strength)`, met: adx[i] > 20 },
        { condition: `Price ${stTrend === 1 ? "above" : "below"} ST level ₹${sl}`, met: stTrend === 1 ? ltp > sl : ltp < sl },
      ],
      entry: ltp,
      stopLoss: sl,
      target: Math.round(stTrend === 1 ? ltp + 2 * dist : ltp - 2 * dist),
      rr: "1:2",
      reasoning: `Supertrend is ${stTrend === 1 ? "BULLISH ▲" : "BEARISH ▼"} at ₹${sl}. Stop-loss at Supertrend level. ADX ${adx[i].toFixed(1)} — trend is ${adx[i] > 30 ? "strong" : adx[i] > 20 ? "moderate" : "weak"}.`,
    });
  }

  // 4. MACD Momentum
  {
    const macdVal  = macdRes.macdLine[i];
    const macdSig  = macdRes.signalLine[i];
    const macdHist = macdRes.histogram[i];
    const histPrev = macdRes.histogram[i - 1] ?? 0;
    const cross    = (macdVal > macdSig && macdRes.macdLine[i-1] <= macdRes.signalLine[i-1]);
    const signal   = macdVal > macdSig ? "BULLISH" as const : "BEARISH" as const;
    const strength = cross ? "STRONG" as const : Math.abs(macdHist) > Math.abs(histPrev) ? "MODERATE" as const : "WEAK" as const;
    signals.push({
      id: "macd_momentum", name: "MACD Momentum", type: "Momentum",
      signal, strength,
      entryConditions: [
        { condition: `MACD line ${macdVal > macdSig ? ">" : "<"} Signal line`, met: true },
        { condition: `Histogram ${macdHist > 0 ? "positive" : "negative"}`, met: true },
        { condition: cross ? "Fresh crossover ✅" : "No fresh crossover", met: cross },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? ltp - atrVal * 1.5 : ltp + atrVal * 1.5),
      target: Math.round(signal === "BULLISH" ? ltp + atrVal * 2.5 : ltp - atrVal * 2.5),
      rr: "1:1.7",
      reasoning: `MACD ${macdVal.toFixed(1)} vs Signal ${macdSig.toFixed(1)}. Histogram ${macdHist > 0 ? "positive" : "negative"} (${macdHist.toFixed(1)}). ${cross ? "Fresh bullish crossover — strong entry signal!" : "Trend continuation."}`,
    });
  }

  // 5. VWAP Reversion
  {
    const vwapVal = vwap[i];
    const devPct  = ((ltp - vwapVal) / vwapVal) * 100;
    const signal  = devPct < -0.3 ? "BULLISH" as const : devPct > 0.3 ? "BEARISH" as const : "NEUTRAL" as const;
    const strength = Math.abs(devPct) > 1 ? "STRONG" as const : Math.abs(devPct) > 0.5 ? "MODERATE" as const : "WEAK" as const;
    signals.push({
      id: "vwap_reversion", name: "VWAP Reversion", type: "Mean Reversion",
      signal, strength,
      entryConditions: [
        { condition: `Price ${devPct >= 0 ? "above" : "below"} VWAP by ${Math.abs(devPct).toFixed(2)}%`, met: Math.abs(devPct) > 0.3 },
        { condition: `VWAP = ₹${vwapVal.toFixed(0)}`, met: true },
        { condition: `Deviation ${Math.abs(devPct) > 0.5 ? "significant" : "mild"}`, met: Math.abs(devPct) > 0.3 },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? ltp - atrVal : ltp + atrVal),
      target: Math.round(vwapVal),
      rr: "1:1.5",
      reasoning: `Price is ${Math.abs(devPct).toFixed(2)}% ${devPct >= 0 ? "above" : "below"} VWAP (₹${vwapVal.toFixed(0)}). ${Math.abs(devPct) > 0.5 ? "Significant deviation — mean reversion expected." : "Mild deviation."}`,
    });
  }

  // 6. Bollinger Bands
  {
    const bbPct    = bbRes.upper[i] > bbRes.lower[i] ? ((ltp - bbRes.lower[i]) / (bbRes.upper[i] - bbRes.lower[i])) * 100 : 50;
    const bandWidth = bbRes.upper[i] > 0 ? ((bbRes.upper[i] - bbRes.lower[i]) / bbRes.mid[i]) * 100 : 0;
    const signal   = ltp < bbRes.lower[i] ? "BULLISH" as const : ltp > bbRes.upper[i] ? "BEARISH" as const : "NEUTRAL" as const;
    const strength = (ltp < bbRes.lower[i] || ltp > bbRes.upper[i]) ? "STRONG" as const : bbPct < 20 || bbPct > 80 ? "MODERATE" as const : "WEAK" as const;
    signals.push({
      id: "bollinger_bands", name: "Bollinger Bands", type: "Volatility",
      signal, strength,
      entryConditions: [
        { condition: `BB position: ${bbPct.toFixed(0)}% of band`, met: bbPct < 20 || bbPct > 80 },
        { condition: `Band width: ${bandWidth.toFixed(1)}% (${bandWidth < 2 ? "squeeze" : "normal"})`, met: true },
        { condition: ltp < bbRes.lower[i] ? "Price below lower band" : ltp > bbRes.upper[i] ? "Price above upper band" : "Price inside bands", met: ltp < bbRes.lower[i] || ltp > bbRes.upper[i] },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? bbRes.lower[i] - atrVal * 0.5 : bbRes.upper[i] + atrVal * 0.5),
      target: Math.round(bbRes.mid[i]),
      rr: "1:1.5",
      reasoning: `Price at ${bbPct.toFixed(0)}% of Bollinger Band. ${ltp < bbRes.lower[i] ? "Below lower band — reversal up expected" : ltp > bbRes.upper[i] ? "Above upper band — pullback expected" : "Inside bands — wait for extremes"}. Band width ${bandWidth.toFixed(1)}%.`,
    });
  }

  // 7. Stochastic Oscillator
  {
    const k = stoch.k[i], d = stoch.d[i];
    const kPrev = stoch.k[i - 1] ?? k;
    const cross  = kPrev < d && k > d;
    const signal = k < 25 ? "BULLISH" as const : k > 75 ? "BEARISH" as const : "NEUTRAL" as const;
    const strength = (k < 20 || k > 80) ? "STRONG" as const : cross ? "MODERATE" as const : "WEAK" as const;
    signals.push({
      id: "stochastic", name: "Stochastic Oscillator", type: "Momentum",
      signal, strength,
      entryConditions: [
        { condition: `%K = ${k.toFixed(1)}, %D = ${d.toFixed(1)}`, met: k < 25 || k > 75 },
        { condition: `%K ${k < 25 ? "oversold < 25" : k > 75 ? "overbought > 75" : "neutral"}`, met: k < 25 || k > 75 },
        { condition: cross ? "%K crossed above %D ✅" : "Waiting for crossover", met: cross },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? ltp - atrVal * 1.5 : ltp + atrVal * 1.5),
      target: Math.round(signal === "BULLISH" ? ltp + atrVal * 2 : ltp - atrVal * 2),
      rr: "1:1.3",
      reasoning: `Stochastic %K at ${k.toFixed(1)}. ${k < 25 ? "Oversold — look for reversal" : k > 75 ? "Overbought — look for pullback" : "Neutral zone"}. ${cross ? "Fresh K-D crossover adds confidence." : "No crossover yet."}`,
    });
  }

  // 8. OI Analysis (Price + Volume Momentum)
  {
    const obvCur  = obv[i], obvPrev = obv[Math.max(0, i - 10)];
    const volTrend = obvCur > obvPrev ? "UP" : "DOWN";
    const priceTrend = ltp > closes[Math.max(0, i - 10)] ? "UP" : "DOWN";
    const signal = volTrend === "UP" && priceTrend === "UP" ? "BULLISH" as const :
                   volTrend === "DOWN" && priceTrend === "DOWN" ? "BEARISH" as const : "NEUTRAL" as const;
    const strength = volTrend === priceTrend ? "MODERATE" as const : "WEAK" as const;
    signals.push({
      id: "oi_analysis", name: "OI & Volume Analysis", type: "Sentiment",
      signal, strength,
      entryConditions: [
        { condition: `OBV trend: ${volTrend === "UP" ? "Rising ▲ (accumulation)" : "Falling ▼ (distribution)"}`, met: volTrend === priceTrend },
        { condition: `Price trend: ${priceTrend === "UP" ? "Rising" : "Falling"} over 10 days`, met: true },
        { condition: `OBV confirms price action`, met: volTrend === priceTrend },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? ltp - atrVal * 1.5 : ltp + atrVal * 1.5),
      target: Math.round(signal === "BULLISH" ? ltp + atrVal * 2.5 : ltp - atrVal * 2.5),
      rr: "1:1.7",
      reasoning: `OBV is ${volTrend === "UP" ? "rising (buying pressure)" : "falling (selling pressure)"}. Price ${priceTrend === "UP" ? "also rising" : "also falling"}. ${volTrend === priceTrend ? "Volume confirms trend." : "Divergence — caution!"}`,
    });
  }

  // 9. Options Scalper (fast momentum)
  {
    const fastEma  = ema(closes, 5);
    const slowEma  = ema(closes, 13);
    const rsiShort = rsiArr(closes, 7);
    const rsiV     = rsiShort[i];
    const fE       = fastEma[i], sE = slowEma[i];
    const signal   = fE > sE && rsiV > 50 && rsiV < 70 ? "BULLISH" as const :
                     fE < sE && rsiV < 50 && rsiV > 30 ? "BEARISH" as const : "NEUTRAL" as const;
    const strength = Math.abs(fE - sE) > atrVal * 0.5 ? "MODERATE" as const : "WEAK" as const;
    signals.push({
      id: "options_scalper", name: "Options Scalper", type: "Scalping",
      signal, strength,
      entryConditions: [
        { condition: `EMA5 (${fE.toFixed(0)}) ${fE > sE ? ">" : "<"} EMA13 (${sE.toFixed(0)})`, met: fE !== sE },
        { condition: `RSI7 = ${rsiV.toFixed(1)} (momentum zone)`, met: (rsiV > 50 && rsiV < 70) || (rsiV < 50 && rsiV > 30) },
        { condition: `EMA spread sufficient`, met: Math.abs(fE - sE) > atrVal * 0.3 },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? ltp - atrVal : ltp + atrVal),
      target: Math.round(signal === "BULLISH" ? ltp + atrVal * 1.5 : ltp - atrVal * 1.5),
      rr: "1:1.5",
      reasoning: `Fast EMA5 vs EMA13: ${fE > sE ? "bullish" : "bearish"} alignment. RSI7 at ${rsiV.toFixed(1)} — ${rsiV > 50 && rsiV < 70 ? "sweet spot for longs" : rsiV < 50 && rsiV > 30 ? "sweet spot for shorts" : "out of scalp zone"}. Short-term bias only.`,
    });
  }

  // 10. Gamma Scalper (ATR deviation)
  {
    const midE = ema(closes, 20);
    const dev  = (ltp - midE[i]);
    const devRatio = dev / atrVal;
    const signal = devRatio < -1.5 ? "BULLISH" as const : devRatio > 1.5 ? "BEARISH" as const : "NEUTRAL" as const;
    const strength = Math.abs(devRatio) > 2 ? "STRONG" as const : Math.abs(devRatio) > 1.5 ? "MODERATE" as const : "WEAK" as const;
    signals.push({
      id: "gamma_scalper", name: "Gamma Scalper", type: "Options Gamma",
      signal, strength,
      entryConditions: [
        { condition: `ATR deviation: ${devRatio.toFixed(2)}x (threshold: 1.5x)`, met: Math.abs(devRatio) > 1.5 },
        { condition: `EMA20 = ₹${midE[i].toFixed(0)}, Price = ₹${ltp.toFixed(0)}`, met: true },
        { condition: `${Math.abs(devRatio) > 1.5 ? "Deviation exceeds threshold ✅" : "Within normal range"}`, met: Math.abs(devRatio) > 1.5 },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? ltp - atrVal : ltp + atrVal),
      target: Math.round(midE[i]),
      rr: "1:1.5",
      reasoning: `Price is ${Math.abs(devRatio).toFixed(1)}x ATR ${dev > 0 ? "above" : "below"} EMA20 (₹${midE[i].toFixed(0)}). ${Math.abs(devRatio) > 1.5 ? "Over-extension — expect snap-back to mean." : "Within normal ATR range, wait."}`,
    });
  }

  // 11. AI Multi-Indicator
  {
    const tripleUp   = e9[i] > e21[i] && e21[i] > e50[i];
    const tripleDown = e9[i] < e21[i] && e21[i] < e50[i];
    const rsiMid  = rsiVal > 50 && rsiVal < 70;
    const rsiMidB = rsiVal < 50 && rsiVal > 30;
    const stBull  = stRes.trend[i] === 1;
    const macdBull = macdRes.macdLine[i] > macdRes.signalLine[i];
    const bullScore  = (tripleUp ? 2 : 0) + (rsiMid ? 1 : 0) + (stBull ? 1 : 0) + (macdBull ? 1 : 0);
    const bearScore  = (tripleDown ? 2 : 0) + (rsiMidB ? 1 : 0) + (!stBull ? 1 : 0) + (!macdBull ? 1 : 0);
    const score      = bullScore - bearScore;
    const { signal, strength } = scoreToDir(score);
    signals.push({
      id: "ai_prediction", name: "AI Multi-Signal", type: "AI Composite",
      signal, strength,
      entryConditions: [
        { condition: `Triple EMA stack ${tripleUp ? "bullish ✅" : tripleDown ? "bearish ✅" : "mixed ❌"}`, met: tripleUp || tripleDown },
        { condition: `Supertrend ${stBull ? "bullish ✅" : "bearish"}`, met: stBull },
        { condition: `MACD ${macdBull ? "bullish ✅" : "bearish"}`, met: macdBull },
        { condition: `RSI in momentum zone: ${rsiVal.toFixed(1)}`, met: rsiMid || rsiMidB },
      ],
      entry: ltp,
      stopLoss: Math.round(signal === "BULLISH" ? ltp - atrVal * 2 : ltp + atrVal * 2),
      target: Math.round(signal === "BULLISH" ? ltp + atrVal * 3 : ltp - atrVal * 3),
      rr: "1:1.5",
      reasoning: `AI composite score ${score > 0 ? "+" : ""}${score}/5. Triple EMA ${tripleUp ? "aligned bullish" : tripleDown ? "aligned bearish" : "mixed"}. Supertrend + MACD ${macdBull === stBull ? "agree" : "disagree"}. RSI ${rsiVal.toFixed(0)} = ${rsiMid ? "bullish zone" : rsiMidB ? "bearish zone" : "neutral"}.`,
    });
  }

  // 12. Iron Condor Zone
  {
    const isRange  = adx[i] < 20;
    const bandW    = bbRes.upper[i] > 0 ? ((bbRes.upper[i] - bbRes.lower[i]) / bbRes.mid[i]) * 100 : 0;
    const lowVol   = bandW < 3;
    const signal   = isRange && lowVol ? "NEUTRAL" as const : isRange ? "NEUTRAL" as const : adx[i] > 30 ? (stRes.trend[i] === 1 ? "BULLISH" as const : "BEARISH" as const) : "NEUTRAL" as const;
    const strength = isRange && lowVol ? "STRONG" as const : isRange ? "MODERATE" as const : "WEAK" as const;
    const step2    = symbol.includes("BANK") ? 100 : 50;
    const atmLevel = Math.round(ltp / step2) * step2;
    signals.push({
      id: "iron_condor", name: "Iron Condor Zone", type: "Options Selling",
      signal, strength,
      entryConditions: [
        { condition: `ADX = ${adx[i].toFixed(1)} (< 20 = range bound)`, met: isRange },
        { condition: `BB width = ${bandW.toFixed(1)}% (< 3% = low vol)`, met: lowVol },
        { condition: `Range-bound market favors premium selling`, met: isRange },
      ],
      entry: ltp,
      stopLoss: null,
      target: null,
      rr: "1:1 (defined risk)",
      reasoning: `ADX ${adx[i].toFixed(1)} — market is ${isRange ? "range-bound (ideal for iron condor)" : "trending (avoid iron condor)"}. BB width ${bandW.toFixed(1)}% — volatility ${lowVol ? "compressed (premium selling opportunity)" : "elevated (wait for compression)"}. Sell ${atmLevel - step2}PE / ${atmLevel + step2}CE zone.`,
    });
  }

  return signals;
}

// ══════════════════════════════════════════════════════════════
//  MAIN COMPUTE FUNCTION
// ══════════════════════════════════════════════════════════════

export function computeAnalytics(symbol: string, candles: Candle[], ltp: number): AnalyticsResult {
  const n = candles.length, i = n - 1;
  const closes = candles.map(c => c.close);

  const e9arr  = ema(closes, 9);
  const e21arr = ema(closes, 21);
  const e50arr = ema(closes, 50);
  const rsi    = rsiArr(closes, 14);
  const macdR  = macd(closes, 12, 26, 9);
  const bbR    = bollingerBands(closes, 20, 2);
  const stR    = supertrendLine(candles, 10, 3);
  const stochR = stochastic(candles, 14, 3);
  const adxR   = adxLine(candles, 14);
  const cciR   = cciLine(candles, 20);
  const wrR    = williamsR(candles, 14);
  const vwapR  = vwapLine(candles);
  const obvR   = obvLine(candles);
  const atrR   = atrLine(candles, 14);
  const hv     = historicalVolatility(closes, 20);

  const e9 = e9arr[i], e21 = e21arr[i], e50 = e50arr[i];
  const rsiV = rsi[i];
  const macdV = macdR.macdLine[i], macdS = macdR.signalLine[i], macdH = macdR.histogram[i];
  const bbU = bbR.upper[i], bbL = bbR.lower[i], bbM = bbR.mid[i];
  const stT = stR.trend[i], stV = stR.st[i];
  const stK = stochR.k[i], stD = stochR.d[i];
  const adxV = adxR[i], cciV = cciR[i], wrV = wrR[i];
  const vwapV = vwapR[i];
  const obvC = obvR[i], obvP = obvR[Math.max(0, i - 5)];
  const atrV = atrR[i];
  const bbPct = bbU > bbL ? ((ltp - bbL) / (bbU - bbL)) * 100 : 50;

  type Sig = 1 | 0 | -1;
  const sigLabel = (s: Sig) => s === 1 ? "BUY" as const : s === -1 ? "SELL" as const : "NEUTRAL" as const;

  const indicators: IndicatorResult[] = [
    (() => { const s: Sig = rsiV < 35 ? 1 : rsiV > 65 ? -1 : 0; return { name: "RSI (14)", value: rsiV.toFixed(1), raw: rsiV, signal: s, label: sigLabel(s), description: rsiV < 35 ? "Oversold — bullish reversal signal" : rsiV > 65 ? "Overbought — bearish reversal signal" : "Neutral RSI zone" }; })(),
    (() => { const s: Sig = macdV > macdS ? 1 : macdV < macdS ? -1 : 0; return { name: "MACD (12,26,9)", value: `${macdV.toFixed(1)} / ${macdS.toFixed(1)}`, raw: macdV - macdS, signal: s, label: sigLabel(s), description: macdV > macdS ? "MACD above signal — bullish momentum" : "MACD below signal — bearish momentum" }; })(),
    (() => { const s: Sig = macdH > 0 ? 1 : macdH < 0 ? -1 : 0; return { name: "MACD Histogram", value: macdH.toFixed(2), raw: macdH, signal: s, label: sigLabel(s), description: macdH > 0 ? "Positive histogram — accelerating up" : "Negative histogram — accelerating down" }; })(),
    (() => { const s: Sig = ltp > e50 ? 1 : ltp < e50 ? -1 : 0; return { name: "EMA Trend (9/21/50)", value: `${e9.toFixed(0)} / ${e21.toFixed(0)} / ${e50.toFixed(0)}`, raw: ltp - e50, signal: s, label: sigLabel(s), description: ltp > e50 ? "Price above EMA50 — uptrend" : "Price below EMA50 — downtrend" }; })(),
    (() => { const s: Sig = e9 > e21 ? 1 : e9 < e21 ? -1 : 0; return { name: "EMA Crossover (9/21)", value: e9 > e21 ? `9>${e9.toFixed(0)} 21>${e21.toFixed(0)} ▲` : `9<${e9.toFixed(0)} 21<${e21.toFixed(0)} ▼`, raw: e9 - e21, signal: s, label: sigLabel(s), description: e9 > e21 ? "Fast EMA above slow — bullish crossover" : "Fast EMA below slow — bearish crossover" }; })(),
    (() => { const s: Sig = ltp < bbL ? 1 : ltp > bbU ? -1 : 0; return { name: "Bollinger Bands (20,2)", value: `${bbPct.toFixed(0)}% of band`, raw: bbPct, signal: s, label: sigLabel(s), description: ltp < bbL ? "Below lower band — oversold" : ltp > bbU ? "Above upper band — overbought" : `Mid-band position (${bbPct.toFixed(0)}%)` }; })(),
    (() => { const s: Sig = stT === 1 ? 1 : -1; return { name: "Supertrend (10,3)", value: stT === 1 ? `▲ ₹${stV.toFixed(0)}` : `▼ ₹${stV.toFixed(0)}`, raw: stT, signal: s, label: sigLabel(s), description: stT === 1 ? "Supertrend bullish — uptrend confirmed" : "Supertrend bearish — downtrend confirmed" }; })(),
    (() => { const s: Sig = ltp > vwapV ? 1 : ltp < vwapV ? -1 : 0; return { name: "VWAP", value: `₹${vwapV.toFixed(0)}`, raw: ltp - vwapV, signal: s, label: sigLabel(s), description: ltp > vwapV ? "Price above VWAP — institutional buying" : "Price below VWAP — institutional selling" }; })(),
    (() => { const s: Sig = stK < 25 ? 1 : stK > 75 ? -1 : 0; return { name: "Stochastic (14,3)", value: `%K ${stK.toFixed(1)} / %D ${stD.toFixed(1)}`, raw: stK, signal: s, label: sigLabel(s), description: stK < 25 ? "Stochastic oversold" : stK > 75 ? "Stochastic overbought" : "Stochastic neutral" }; })(),
    (() => { const s: Sig = adxV > 25 ? (stT === 1 ? 1 : -1) : 0; return { name: "ADX (14)", value: adxV.toFixed(1), raw: adxV, signal: s, label: sigLabel(s), description: adxV > 40 ? `Strong trend (ADX ${adxV.toFixed(0)})` : adxV > 25 ? `Moderate trend (ADX ${adxV.toFixed(0)})` : `Weak/sideways (ADX ${adxV.toFixed(0)} < 25)` }; })(),
    (() => { const s: Sig = cciV < -100 ? 1 : cciV > 100 ? -1 : 0; return { name: "CCI (20)", value: cciV.toFixed(1), raw: cciV, signal: s, label: sigLabel(s), description: cciV < -100 ? "CCI oversold — bullish reversal" : cciV > 100 ? "CCI overbought — bearish reversal" : "CCI neutral zone" }; })(),
    (() => { const s: Sig = wrV < -80 ? 1 : wrV > -20 ? -1 : 0; return { name: "Williams %R (14)", value: wrV.toFixed(1), raw: wrV, signal: s, label: sigLabel(s), description: wrV < -80 ? "Williams %R oversold" : wrV > -20 ? "Williams %R overbought" : "Williams %R neutral" }; })(),
    (() => { const s: Sig = obvC > obvP ? 1 : obvC < obvP ? -1 : 0; return { name: "OBV Trend", value: obvC > obvP ? "Rising ▲" : "Falling ▼", raw: obvC - obvP, signal: s, label: sigLabel(s), description: obvC > obvP ? "OBV rising — accumulation detected" : "OBV falling — distribution detected" }; })(),
  ];

  const weights = [2, 2, 1, 2, 2, 1.5, 2.5, 1.5, 1.5, 1, 1, 1, 1.5];
  const totalW  = weights.reduce((a, b) => a + b, 0);
  const weightedSum = indicators.reduce((s, ind, idx) => s + ind.signal * weights[idx], 0);
  const aiScore = Math.round((weightedSum / totalW) * 100);

  const recommendation: AnalyticsResult["recommendation"] =
    aiScore >= 60 ? "STRONG BUY" : aiScore >= 25 ? "BUY" :
    aiScore <= -60 ? "STRONG SELL" : aiScore <= -25 ? "SELL" : "NEUTRAL";

  const optionsStrategies = buildOptionsStrategies(symbol, ltp, hv, aiScore, atrV);
  const strategySignals   = buildStrategySignals(candles, ltp, symbol);

  return {
    symbol, ltp, hv, timestamp: new Date().toISOString(),
    aiScore, recommendation,
    buySignals: indicators.filter(i => i.signal === 1).length,
    sellSignals: indicators.filter(i => i.signal === -1).length,
    neutralSignals: indicators.filter(i => i.signal === 0).length,
    indicators,
    trend: { ema9: e9, ema21: e21, ema50: e50, atr: atrV, vwap: vwapV },
    optionsStrategies,
    strategySignals,
  };
}
