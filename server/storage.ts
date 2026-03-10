import { eq, desc, and, gte, lt } from "drizzle-orm";
import { db } from "./db";
import {
  users, brokerConnections, strategies, trades, riskSettings, alerts, marketData, backtests, watchlist,
  type User, type InsertUser,
  type BrokerConnection, type InsertBroker,
  type Strategy, type InsertStrategy,
  type Trade, type InsertTrade,
  type RiskSettings, type InsertRiskSettings,
  type Alert, type MarketData, type Backtest,
  type WatchlistItem, type InsertWatchlist,
} from "@shared/schema";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getBrokerConnections(userId: string): Promise<BrokerConnection[]>;
  getBrokerConnectionRaw(id: string, userId: string): Promise<BrokerConnection | undefined>;
  getAllActiveZerodhaConnections(): Promise<BrokerConnection[]>;
  getAllActiveConnections(): Promise<BrokerConnection[]>;
  createBrokerConnection(userId: string, broker: InsertBroker): Promise<BrokerConnection>;
  updateBrokerConnection(id: string, userId: string, data: Partial<BrokerConnection>): Promise<BrokerConnection | undefined>;
  deleteBrokerConnection(id: string, userId: string): Promise<void>;

  getStrategies(userId: string): Promise<Strategy[]>;
  getStrategy(id: string): Promise<Strategy | undefined>;
  createStrategy(userId: string, strategy: InsertStrategy): Promise<Strategy>;
  updateStrategy(id: string, userId: string, data: Partial<Strategy>): Promise<Strategy | undefined>;
  deleteStrategy(id: string, userId: string): Promise<void>;

  getTrades(userId: string): Promise<Trade[]>;
  createTrade(userId: string, trade: InsertTrade): Promise<Trade>;
  updateTrade(id: string, userId: string, data: Partial<Trade>): Promise<Trade | undefined>;

  getRiskSettings(userId: string): Promise<RiskSettings | undefined>;
  upsertRiskSettings(userId: string, settings: InsertRiskSettings): Promise<RiskSettings>;

  getAlerts(userId: string): Promise<Alert[]>;
  createAlert(userId: string, type: string, message: string): Promise<Alert>;
  markAlertRead(id: string, userId: string): Promise<void>;

  saveMarketCandles(userId: string, rows: Omit<MarketData, "id" | "userId" | "fetchedAt">[]): Promise<void>;
  getMarketCandles(userId: string, symbol: string, interval: string, from?: Date, to?: Date): Promise<MarketData[]>;
  getLatestQuotes(userId: string): Promise<MarketData[]>;
  pruneMarketData(userId: string, olderThan: Date): Promise<void>;

  createBacktest(userId: string, data: Omit<Backtest, "id" | "userId" | "createdAt">): Promise<Backtest>;
  updateBacktest(id: string, userId: string, data: Partial<Backtest>): Promise<Backtest | undefined>;
  getBacktests(userId: string): Promise<Backtest[]>;
  getBacktest(id: string, userId: string): Promise<Backtest | undefined>;
  deleteBacktest(id: string, userId: string): Promise<void>;

  getWatchlist(userId: string): Promise<WatchlistItem[]>;
  addToWatchlist(userId: string, data: InsertWatchlist): Promise<WatchlistItem>;
  removeFromWatchlist(id: string, userId: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getBrokerConnections(userId: string): Promise<BrokerConnection[]> {
    return db.select().from(brokerConnections).where(eq(brokerConnections.userId, userId));
  }

  async getBrokerConnectionRaw(id: string, userId: string): Promise<BrokerConnection | undefined> {
    const [conn] = await db.select().from(brokerConnections)
      .where(and(eq(brokerConnections.id, id), eq(brokerConnections.userId, userId)));
    return conn;
  }

  async getAllActiveZerodhaConnections(): Promise<BrokerConnection[]> {
    return db.select().from(brokerConnections).where(
      and(
        eq(brokerConnections.broker, "zerodha"),
        eq(brokerConnections.isActive, true),
      )
    );
  }

  async getAllActiveConnections(): Promise<BrokerConnection[]> {
    return db.select().from(brokerConnections).where(
      eq(brokerConnections.isActive, true)
    );
  }

  async createBrokerConnection(userId: string, broker: InsertBroker): Promise<BrokerConnection> {
    const [conn] = await db.insert(brokerConnections).values({ ...broker, userId }).returning();
    return conn;
  }

  async updateBrokerConnection(id: string, userId: string, data: Partial<BrokerConnection>): Promise<BrokerConnection | undefined> {
    const { userId: _, id: __, ...safeData } = data as any;
    const [conn] = await db.update(brokerConnections).set(safeData)
      .where(and(eq(brokerConnections.id, id), eq(brokerConnections.userId, userId))).returning();
    return conn;
  }

  async deleteBrokerConnection(id: string, userId: string): Promise<void> {
    await db.delete(brokerConnections).where(and(eq(brokerConnections.id, id), eq(brokerConnections.userId, userId)));
  }

  async getStrategies(userId: string): Promise<Strategy[]> {
    return db.select().from(strategies).where(eq(strategies.userId, userId));
  }

  async getStrategy(id: string): Promise<Strategy | undefined> {
    const [strategy] = await db.select().from(strategies).where(eq(strategies.id, id));
    return strategy;
  }

  async createStrategy(userId: string, strategy: InsertStrategy): Promise<Strategy> {
    const [s] = await db.insert(strategies).values({ ...strategy, userId }).returning();
    return s;
  }

  async updateStrategy(id: string, userId: string, data: Partial<Strategy>): Promise<Strategy | undefined> {
    const { userId: _, id: __, ...safeData } = data as any;
    const [s] = await db.update(strategies).set(safeData)
      .where(and(eq(strategies.id, id), eq(strategies.userId, userId))).returning();
    return s;
  }

  async deleteStrategy(id: string, userId: string): Promise<void> {
    await db.delete(strategies).where(and(eq(strategies.id, id), eq(strategies.userId, userId)));
  }

  async getTrades(userId: string): Promise<Trade[]> {
    return db.select().from(trades).where(eq(trades.userId, userId)).orderBy(desc(trades.entryTime));
  }

  async createTrade(userId: string, trade: InsertTrade): Promise<Trade> {
    const [t] = await db.insert(trades).values({ ...trade, userId }).returning();
    return t;
  }

  async updateTrade(id: string, userId: string, data: Partial<Trade>): Promise<Trade | undefined> {
    const { userId: _, id: __, ...safeData } = data as any;
    const [t] = await db.update(trades).set(safeData)
      .where(and(eq(trades.id, id), eq(trades.userId, userId))).returning();
    return t;
  }

  async getRiskSettings(userId: string): Promise<RiskSettings | undefined> {
    const [settings] = await db.select().from(riskSettings).where(eq(riskSettings.userId, userId));
    return settings;
  }

  async upsertRiskSettings(userId: string, settings: InsertRiskSettings): Promise<RiskSettings> {
    const existing = await this.getRiskSettings(userId);
    if (existing) {
      const [s] = await db.update(riskSettings).set(settings).where(eq(riskSettings.userId, userId)).returning();
      return s;
    }
    const [s] = await db.insert(riskSettings).values({ ...settings, userId }).returning();
    return s;
  }

  async getAlerts(userId: string): Promise<Alert[]> {
    return db.select().from(alerts).where(eq(alerts.userId, userId)).orderBy(desc(alerts.createdAt));
  }

  async createAlert(userId: string, type: string, message: string): Promise<Alert> {
    const [a] = await db.insert(alerts).values({ userId, type, message }).returning();
    return a;
  }

  async markAlertRead(id: string, userId: string): Promise<void> {
    await db.update(alerts).set({ isRead: true }).where(and(eq(alerts.id, id), eq(alerts.userId, userId)));
  }

  async saveMarketCandles(userId: string, rows: Omit<MarketData, "id" | "userId" | "fetchedAt">[]): Promise<void> {
    if (rows.length === 0) return;
    await db.insert(marketData).values(rows.map(r => ({ ...r, userId }))).onConflictDoNothing();
  }

  async getMarketCandles(userId: string, symbol: string, interval: string, from?: Date, to?: Date): Promise<MarketData[]> {
    const conditions = [
      eq(marketData.userId, userId),
      eq(marketData.symbol, symbol),
      eq(marketData.interval, interval),
    ];
    if (from) conditions.push(gte(marketData.timestamp, from));
    if (to) conditions.push(lt(marketData.timestamp, to));
    return db.select().from(marketData)
      .where(and(...conditions))
      .orderBy(marketData.timestamp)
      .limit(2000);
  }

  async getLatestQuotes(userId: string): Promise<MarketData[]> {
    const symbols = ["NIFTY 50", "NIFTY BANK"];
    const results: MarketData[] = [];
    for (const symbol of symbols) {
      const [latest] = await db.select().from(marketData)
        .where(and(eq(marketData.userId, userId), eq(marketData.symbol, symbol), eq(marketData.interval, "quote")))
        .orderBy(desc(marketData.timestamp))
        .limit(1);
      if (latest) results.push(latest);
    }
    return results;
  }

  async pruneMarketData(userId: string, olderThan: Date): Promise<void> {
    await db.delete(marketData).where(
      and(eq(marketData.userId, userId), lt(marketData.fetchedAt, olderThan))
    );
  }

  async createBacktest(userId: string, data: Omit<Backtest, "id" | "userId" | "createdAt">): Promise<Backtest> {
    const [bt] = await db.insert(backtests).values({ ...data, userId }).returning();
    return bt;
  }

  async updateBacktest(id: string, userId: string, data: Partial<Backtest>): Promise<Backtest | undefined> {
    const [bt] = await db.update(backtests).set(data)
      .where(and(eq(backtests.id, id), eq(backtests.userId, userId))).returning();
    return bt;
  }

  async getBacktests(userId: string): Promise<Backtest[]> {
    return db.select().from(backtests)
      .where(eq(backtests.userId, userId))
      .orderBy(desc(backtests.createdAt))
      .limit(50);
  }

  async getBacktest(id: string, userId: string): Promise<Backtest | undefined> {
    const [bt] = await db.select().from(backtests)
      .where(and(eq(backtests.id, id), eq(backtests.userId, userId)));
    return bt;
  }

  async deleteBacktest(id: string, userId: string): Promise<void> {
    await db.delete(backtests).where(and(eq(backtests.id, id), eq(backtests.userId, userId)));
  }

  async getWatchlist(userId: string): Promise<WatchlistItem[]> {
    return db.select().from(watchlist)
      .where(eq(watchlist.userId, userId))
      .orderBy(watchlist.addedAt);
  }

  async addToWatchlist(userId: string, data: InsertWatchlist): Promise<WatchlistItem> {
    const [item] = await db.insert(watchlist)
      .values({ ...data, userId })
      .onConflictDoNothing()
      .returning();
    if (!item) {
      const [existing] = await db.select().from(watchlist)
        .where(and(eq(watchlist.userId, userId), eq(watchlist.tradingsymbol, data.tradingsymbol), eq(watchlist.exchange, data.exchange)));
      return existing;
    }
    return item;
  }

  async removeFromWatchlist(id: string, userId: string): Promise<void> {
    await db.delete(watchlist).where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)));
  }
}

export const storage = new DatabaseStorage();
