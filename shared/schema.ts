import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, real, jsonb, uniqueIndex, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  email: text("email").notNull().unique(),
  role: text("role").notNull().default("trader"),
  plan: text("plan").notNull().default("free"),
});

export const brokerConnections = pgTable("broker_connections", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  broker: text("broker").notNull(),
  apiKey: text("api_key").notNull(),
  apiSecret: text("api_secret").notNull().default(""),
  accessToken: text("access_token"),
  isActive: boolean("is_active").notNull().default(false),
  balance: real("balance").default(0),
  lastConnected: timestamp("last_connected"),
  extra: jsonb("extra").$type<Record<string, string>>().default({}),
});

export const strategies = pgTable("strategies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  description: text("description").notNull(),
  isActive: boolean("is_active").notNull().default(false),
  instrument: text("instrument").notNull().default("NIFTY"),
  parameters: jsonb("parameters").$type<Record<string, any>>().default({}),
  winRate: real("win_rate").default(0),
  totalPnl: real("total_pnl").default(0),
  totalTrades: integer("total_trades").default(0),
});

export const trades = pgTable("trades", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  strategyId: varchar("strategy_id").notNull(),
  strategyName: text("strategy_name").notNull(),
  instrument: text("instrument").notNull(),
  side: text("side").notNull(),
  entryPrice: real("entry_price").notNull(),
  exitPrice: real("exit_price"),
  quantity: integer("quantity").notNull(),
  pnl: real("pnl").default(0),
  status: text("status").notNull().default("open"),
  entryTime: timestamp("entry_time").notNull().defaultNow(),
  exitTime: timestamp("exit_time"),
});

export const riskSettings = pgTable("risk_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().unique(),
  maxDailyLoss: real("max_daily_loss").notNull().default(5000),
  maxTradesPerDay: integer("max_trades_per_day").notNull().default(10),
  capitalPerTrade: real("capital_per_trade").notNull().default(50000),
  maxOpenPositions: integer("max_open_positions").notNull().default(3),
  stopLossAtrMultiplier: real("stop_loss_atr_multiplier").notNull().default(1.5),
  takeProfitRRRatio: real("take_profit_rr_ratio").notNull().default(2.0),
  trailingStopPct: real("trailing_stop_pct").notNull().default(0),
  squareOffTime: text("square_off_time").notNull().default("15:15"),
  maxCapitalRiskPct: real("max_capital_risk_pct").notNull().default(1.5),
});

export const alerts = pgTable("alerts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  type: text("type").notNull(),
  message: text("message").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const marketData = pgTable("market_data", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  symbol: text("symbol").notNull(),
  exchange: text("exchange").notNull().default("NSE"),
  interval: text("interval").notNull(),
  timestamp: timestamp("timestamp").notNull(),
  open: real("open").notNull(),
  high: real("high").notNull(),
  low: real("low").notNull(),
  close: real("close").notNull(),
  volume: integer("volume").default(0),
  oi: real("oi").default(0),
  fetchedAt: timestamp("fetched_at").notNull().defaultNow(),
}, (table) => ({
  uniqCandle: uniqueIndex("market_data_uniq_idx").on(table.userId, table.symbol, table.interval, table.timestamp),
}));

export const backtests = pgTable("backtests", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  strategyId: varchar("strategy_id").notNull(),
  strategyName: text("strategy_name").notNull(),
  strategyType: text("strategy_type").notNull(),
  symbol: text("symbol").notNull(),
  interval: text("interval").notNull(),
  fromDate: timestamp("from_date").notNull(),
  toDate: timestamp("to_date").notNull(),
  parameters: jsonb("parameters").$type<Record<string, any>>().default({}),
  status: text("status").notNull().default("pending"),
  totalReturn: real("total_return").default(0),
  totalPnl: real("total_pnl").default(0),
  winRate: real("win_rate").default(0),
  totalTrades: integer("total_trades").default(0),
  maxDrawdown: real("max_drawdown").default(0),
  sharpeRatio: real("sharpe_ratio").default(0),
  profitFactor: real("profit_factor").default(0),
  trades: jsonb("trades").$type<any[]>().default([]),
  equityCurve: jsonb("equity_curve").$type<any[]>().default([]),
  createdAt: timestamp("created_at").defaultNow(),
});

export const watchlist = pgTable("watchlist", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  tradingsymbol: text("tradingsymbol").notNull(),
  exchange: text("exchange").notNull().default("NFO"),
  label: text("label"),
  addedAt: timestamp("added_at").notNull().defaultNow(),
}, (t) => ({ uniq: unique().on(t.userId, t.tradingsymbol, t.exchange) }));

export const insertWatchlistSchema = createInsertSchema(watchlist).pick({
  tradingsymbol: true, exchange: true, label: true,
}).partial({ label: true });

export type WatchlistItem = typeof watchlist.$inferSelect;
export type InsertWatchlist = z.infer<typeof insertWatchlistSchema>;

export const insertBacktestSchema = createInsertSchema(backtests).pick({
  strategyId: true,
  symbol: true,
  interval: true,
  fromDate: true,
  toDate: true,
  parameters: true,
});

export type Backtest = typeof backtests.$inferSelect;
export type InsertBacktest = z.infer<typeof insertBacktestSchema>;

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
  email: true,
});

export const insertBrokerSchema = createInsertSchema(brokerConnections).pick({
  broker: true,
  apiKey: true,
  apiSecret: true,
  extra: true,
}).partial({ apiSecret: true, extra: true });

export const insertStrategySchema = createInsertSchema(strategies).pick({
  name: true,
  type: true,
  description: true,
  instrument: true,
  parameters: true,
});

export const insertTradeSchema = createInsertSchema(trades).pick({
  strategyId: true,
  strategyName: true,
  instrument: true,
  side: true,
  entryPrice: true,
  quantity: true,
});

export const insertRiskSettingsSchema = createInsertSchema(riskSettings).pick({
  maxDailyLoss: true,
  maxTradesPerDay: true,
  capitalPerTrade: true,
  maxOpenPositions: true,
  stopLossAtrMultiplier: true,
  takeProfitRRRatio: true,
  trailingStopPct: true,
  squareOffTime: true,
  maxCapitalRiskPct: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type BrokerConnection = typeof brokerConnections.$inferSelect;
export type InsertBroker = z.infer<typeof insertBrokerSchema>;
export type Strategy = typeof strategies.$inferSelect;
export type InsertStrategy = z.infer<typeof insertStrategySchema>;
export type Trade = typeof trades.$inferSelect;
export type InsertTrade = z.infer<typeof insertTradeSchema>;
export type RiskSettings = typeof riskSettings.$inferSelect;
export type InsertRiskSettings = z.infer<typeof insertRiskSettingsSchema>;
export type Alert = typeof alerts.$inferSelect;
export type MarketData = typeof marketData.$inferSelect;
