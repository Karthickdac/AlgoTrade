import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, requireAuth } from "./auth";
import { insertBrokerSchema, insertRiskSettingsSchema } from "@shared/schema";

function sanitizeBroker(conn: any) {
  return {
    ...conn,
    apiKey: "***" + conn.apiKey.slice(-4),
    apiSecret: "***" + conn.apiSecret.slice(-4),
  };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  setupAuth(app);

  app.get("/api/brokers", requireAuth, async (req, res) => {
    const user = req.user as any;
    const connections = await storage.getBrokerConnections(user.id);
    res.json(connections.map(sanitizeBroker));
  });

  app.post("/api/brokers", requireAuth, async (req, res) => {
    const user = req.user as any;
    const parsed = insertBrokerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid data" });
    const conn = await storage.createBrokerConnection(user.id, parsed.data);
    res.json(sanitizeBroker(conn));
  });

  app.patch("/api/brokers/:id", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { isActive } = req.body;
    const conn = await storage.updateBrokerConnection(req.params.id, user.id, { isActive: !!isActive });
    if (!conn) return res.status(404).json({ message: "Not found" });
    res.json(sanitizeBroker(conn));
  });

  app.delete("/api/brokers/:id", requireAuth, async (req, res) => {
    const user = req.user as any;
    await storage.deleteBrokerConnection(req.params.id, user.id);
    res.json({ message: "Deleted" });
  });

  app.get("/api/strategies", requireAuth, async (req, res) => {
    const user = req.user as any;
    const strats = await storage.getStrategies(user.id);
    res.json(strats);
  });

  app.post("/api/strategies", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { name, type, description, instrument, parameters } = req.body;
    const strategy = await storage.createStrategy(user.id, { name, type, description, instrument, parameters });
    res.json(strategy);
  });

  app.patch("/api/strategies/:id", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { isActive } = req.body;
    const strategy = await storage.updateStrategy(req.params.id, user.id, { isActive: !!isActive });
    if (!strategy) return res.status(404).json({ message: "Not found" });
    res.json(strategy);
  });

  app.delete("/api/strategies/:id", requireAuth, async (req, res) => {
    const user = req.user as any;
    await storage.deleteStrategy(req.params.id, user.id);
    res.json({ message: "Deleted" });
  });

  app.get("/api/trades", requireAuth, async (req, res) => {
    const user = req.user as any;
    const tradesList = await storage.getTrades(user.id);
    res.json(tradesList);
  });

  app.post("/api/trades", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { strategyId, strategyName, instrument, side, entryPrice, quantity } = req.body;
    const trade = await storage.createTrade(user.id, { strategyId, strategyName, instrument, side, entryPrice, quantity });
    res.json(trade);
  });

  app.patch("/api/trades/:id", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { exitPrice, pnl, status, exitTime } = req.body;
    const trade = await storage.updateTrade(req.params.id, user.id, { exitPrice, pnl, status, exitTime });
    if (!trade) return res.status(404).json({ message: "Not found" });
    res.json(trade);
  });

  app.get("/api/risk-settings", requireAuth, async (req, res) => {
    const user = req.user as any;
    const settings = await storage.getRiskSettings(user.id);
    res.json(settings || { maxDailyLoss: 5000, maxTradesPerDay: 10, capitalPerTrade: 50000, maxOpenPositions: 3 });
  });

  app.post("/api/risk-settings", requireAuth, async (req, res) => {
    const user = req.user as any;
    const parsed = insertRiskSettingsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid data" });
    const settings = await storage.upsertRiskSettings(user.id, parsed.data);
    res.json(settings);
  });

  app.get("/api/alerts", requireAuth, async (req, res) => {
    const user = req.user as any;
    const alertsList = await storage.getAlerts(user.id);
    res.json(alertsList);
  });

  app.patch("/api/alerts/:id/read", requireAuth, async (req, res) => {
    const user = req.user as any;
    await storage.markAlertRead(req.params.id, user.id);
    res.json({ message: "Marked as read" });
  });

  app.get("/api/dashboard/stats", requireAuth, async (req, res) => {
    const user = req.user as any;
    const tradesList = await storage.getTrades(user.id);
    const strats = await storage.getStrategies(user.id);

    const totalPnl = tradesList.reduce((sum, t) => sum + (t.pnl || 0), 0);
    const openTrades = tradesList.filter(t => t.status === "open").length;
    const closedTrades = tradesList.filter(t => t.status === "closed");
    const winningTrades = closedTrades.filter(t => (t.pnl || 0) > 0).length;
    const winRate = closedTrades.length > 0 ? (winningTrades / closedTrades.length) * 100 : 0;
    const activeStrategies = strats.filter(s => s.isActive).length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTrades = tradesList.filter(t => new Date(t.entryTime) >= today);
    const todayPnl = todayTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);

    res.json({
      totalPnl,
      todayPnl,
      totalTrades: tradesList.length,
      openTrades,
      winRate: Math.round(winRate * 10) / 10,
      activeStrategies,
      totalStrategies: strats.length,
    });
  });

  return httpServer;
}
