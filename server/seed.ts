import { db } from "./db";
import { users, strategies, trades, riskSettings, alerts } from "@shared/schema";
import { eq } from "drizzle-orm";
import { createHash } from "crypto";

function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

export async function seedDatabase() {
  const existingUsers = await db.select().from(users);
  if (existingUsers.length > 0) return;

  const [demoUser] = await db.insert(users).values({
    username: "demo",
    password: hashPassword("demo123"),
    email: "demo@algotrader.com",
    role: "trader",
    plan: "pro",
  }).returning();

  const strategyDefs = [
    { name: "EMA Crossover", type: "ema_crossover", description: "Buy when 9 EMA crosses above 21 EMA, sell on crossover below. Uses 20pt stop loss and 40pt target.", instrument: "NIFTY", parameters: { emaFast: 9, emaSlow: 21, stopLoss: 20, target: 40 }, winRate: 62.5, totalPnl: 15240, totalTrades: 48 },
    { name: "Opening Range Breakout", type: "orb", description: "Trades breakouts above/below the first 15-minute range high/low with midpoint stop loss.", instrument: "BANKNIFTY", parameters: { rangeMinutes: 15, riskRewardRatio: 2 }, winRate: 58.3, totalPnl: 8920, totalTrades: 36 },
    { name: "VWAP Mean Reversion", type: "vwap_reversion", description: "Buy below VWAP when RSI < 30, sell above VWAP when RSI > 70. Mean reversion strategy.", instrument: "NIFTY", parameters: { rsiOversold: 30, rsiOverbought: 70 }, winRate: 55.0, totalPnl: 6750, totalTrades: 40 },
    { name: "Supertrend Follower", type: "supertrend", description: "Follows Supertrend indicator signals. Buy on price crossing above, sell on crossing below.", instrument: "NIFTY", parameters: { period: 10, multiplier: 3 }, winRate: 60.0, totalPnl: 12100, totalTrades: 30 },
    { name: "RSI Volume Breakout", type: "rsi_volume", description: "Buy when RSI > 60 with 150%+ volume spike. Sell when RSI < 40 with support break.", instrument: "BANKNIFTY", parameters: { rsiThresholdBuy: 60, rsiThresholdSell: 40, volumeSpike: 150 }, winRate: 54.2, totalPnl: 4320, totalTrades: 24 },
    { name: "Bollinger Reversal", type: "bollinger", description: "Buy at lower Bollinger Band with RSI < 30, sell at upper band with RSI > 70.", instrument: "NIFTY", parameters: { period: 20, stdDev: 2, rsiLow: 30, rsiHigh: 70 }, winRate: 57.1, totalPnl: 7890, totalTrades: 28 },
    { name: "OI Analysis", type: "oi_analysis", description: "Analyzes option chain open interest to identify support/resistance and trade breakouts.", instrument: "NIFTY", parameters: { lookbackPeriods: 5 }, winRate: 52.0, totalPnl: 3200, totalTrades: 25 },
    { name: "Options Scalper", type: "options_scalp", description: "Scalps ATM options on momentum and volume spikes with RSI confirmation. 30pt target, 15pt SL.", instrument: "BANKNIFTY", parameters: { target: 30, stopLoss: 15 }, winRate: 65.0, totalPnl: 18500, totalTrades: 60 },
    { name: "Gamma Scalper", type: "gamma_scalp", description: "Buys ATM call and put simultaneously, sells profitable leg on strong directional moves.", instrument: "NIFTY", parameters: { deltaThreshold: 0.3 }, winRate: 48.0, totalPnl: -1200, totalTrades: 20 },
    { name: "AI Prediction", type: "ai_prediction", description: "ML model using LSTM, Random Forest, and XGBoost on price, volume, volatility, and OI data.", instrument: "NIFTY", parameters: { confidenceThreshold: 65, modelType: "ensemble" }, winRate: 67.5, totalPnl: 22400, totalTrades: 40 },
  ];

  const insertedStrategies = await db.insert(strategies).values(
    strategyDefs.map((s, i) => ({
      ...s,
      userId: demoUser.id,
      isActive: i < 3,
    }))
  ).returning();

  const now = new Date();
  const tradeData = [];
  const sides = ["BUY", "SELL"];
  const statuses = ["closed", "closed", "closed", "closed", "open"];
  const instruments = ["NIFTY", "BANKNIFTY"];

  for (let i = 0; i < 25; i++) {
    const stratIdx = i % insertedStrategies.length;
    const strat = insertedStrategies[stratIdx];
    const side = sides[i % 2];
    const instrument = instruments[i % 2];
    const entryPrice = instrument === "NIFTY" ? 22400 + Math.random() * 400 : 48200 + Math.random() * 800;
    const pnlValue = (Math.random() - 0.35) * 2000;
    const status = statuses[i % statuses.length];
    const entryTime = new Date(now.getTime() - (25 - i) * 3600000 * 2);

    tradeData.push({
      userId: demoUser.id,
      strategyId: strat.id,
      strategyName: strat.name,
      instrument,
      side,
      entryPrice: Math.round(entryPrice * 100) / 100,
      exitPrice: status === "closed" ? Math.round((entryPrice + (side === "BUY" ? pnlValue : -pnlValue)) * 100) / 100 : null,
      quantity: 50,
      pnl: status === "closed" ? Math.round(pnlValue * 100) / 100 : 0,
      status,
      entryTime,
      exitTime: status === "closed" ? new Date(entryTime.getTime() + Math.random() * 7200000) : null,
    });
  }

  await db.insert(trades).values(tradeData);

  await db.insert(riskSettings).values({
    userId: demoUser.id,
    maxDailyLoss: 10000,
    maxTradesPerDay: 15,
    capitalPerTrade: 75000,
    maxOpenPositions: 5,
  });

  const alertData = [
    { userId: demoUser.id, type: "trade", message: "EMA Crossover: BUY signal triggered for NIFTY at 22,580" },
    { userId: demoUser.id, type: "stoploss", message: "Stop loss hit on BANKNIFTY position. Loss: -450" },
    { userId: demoUser.id, type: "target", message: "Target achieved on NIFTY position. Profit: +840" },
    { userId: demoUser.id, type: "system", message: "Market session started. 3 strategies activated." },
    { userId: demoUser.id, type: "risk", message: "Daily loss at 65% of limit. Consider reducing exposure." },
  ];

  await db.insert(alerts).values(alertData);
}
