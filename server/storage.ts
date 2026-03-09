import { eq, desc, and } from "drizzle-orm";
import { db } from "./db";
import {
  users, brokerConnections, strategies, trades, riskSettings, alerts,
  type User, type InsertUser,
  type BrokerConnection, type InsertBroker,
  type Strategy, type InsertStrategy,
  type Trade, type InsertTrade,
  type RiskSettings, type InsertRiskSettings,
  type Alert,
} from "@shared/schema";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getBrokerConnections(userId: string): Promise<BrokerConnection[]>;
  getBrokerConnectionRaw(id: string, userId: string): Promise<BrokerConnection | undefined>;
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
}

export const storage = new DatabaseStorage();
