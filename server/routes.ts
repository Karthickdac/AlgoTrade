import type { Express } from "express";
import { createServer, type Server } from "http";
import { randomBytes } from "crypto";
import { storage } from "./storage";
import { setupAuth, requireAuth, requireAdmin } from "./auth";
import { insertBrokerSchema, insertRiskSettingsSchema, type BrokerConnection } from "@shared/schema";
import { z } from "zod";
import * as zerodha from "./zerodha";
import { TRACKED_INSTRUMENTS } from "./zerodha";
import * as nse from "./nse";
import { getBrokerAdapter, connectBrokerDirect, SUPPORTED_BROKERS } from "./broker-adapter";
import { runBacktest, generateSignals, DEFAULT_PARAMS, type Candle } from "./backtest";
import { computeAnalytics } from "./analytics";

let schedulerStarted = false;

interface SignalState {
  lastSignal: 0 | 1 | -1;
  lastSignalTime: Date | null;
  status: "idle" | "long" | "short" | "waiting";
  openTradeId: string | null;
  openEntryPrice: number | null;
  openQuantity: number | null;
  stopLossPrice: number | null;
  takeProfitPrice: number | null;
  trailingHighLow: number | null;
  lastChecked: Date | null;
  lastOrderId: string | null;
  error: string | null;
}
const liveSignalMap = new Map<string, SignalState>();

function defaultSignalState(): SignalState {
  return {
    lastSignal: 0, lastSignalTime: null, status: "idle",
    openTradeId: null, openEntryPrice: null, openQuantity: null,
    stopLossPrice: null, takeProfitPrice: null, trailingHighLow: null,
    lastChecked: null, lastOrderId: null, error: null,
  };
}

function istNow(): { h: number; m: number } {
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  return { h: ist.getHours(), m: ist.getMinutes() };
}

function isSquareOffTime(squareOffTime: string): boolean {
  const [sqH, sqM] = squareOffTime.split(":").map(Number);
  const { h, m } = istNow();
  return h > sqH || (h === sqH && m >= sqM);
}

function calcAtr(candles: import("./backtest").Candle[], period = 14): number {
  if (candles.length < period + 1) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

function isNseMarketOpen(): boolean {
  const now = new Date();
  const utcHour = now.getUTCHours();
  const utcMin = now.getUTCMinutes();
  const utcDay = now.getUTCDay();
  if (utcDay === 0 || utcDay === 6) return false;
  const utcMinutes = utcHour * 60 + utcMin;
  const openUTC = 3 * 60 + 45;
  const closeUTC = 10 * 60 + 0;
  return utcMinutes >= openUTC && utcMinutes <= closeUTC;
}

const INSTR_SYMBOL: Record<string, string> = {
  NIFTY: "NIFTY 50",
  BANKNIFTY: "NIFTY BANK",
};
const LOT_SIZE: Record<string, number> = {
  NIFTY: 50,
  BANKNIFTY: 15,
};

const zerodhaOrderSchema = z.object({
  tradingsymbol: z.string().min(1).max(100),
  exchange: z.enum(["NSE", "BSE", "NFO", "CDS", "BFO", "MCX"]),
  transaction_type: z.enum(["BUY", "SELL"]),
  order_type: z.enum(["MARKET", "LIMIT", "SL", "SL-M"]),
  quantity: z.number().int().positive().max(10000),
  product: z.enum(["CNC", "MIS", "NRML"]),
  price: z.number().nonnegative().optional(),
  trigger_price: z.number().nonnegative().optional(),
  validity: z.enum(["DAY", "IOC"]).optional(),
});

function sanitizeBroker(conn: any) {
  const key = conn.apiKey as string;
  const sec = conn.apiSecret as string;
  return {
    ...conn,
    apiKey: key.length > 8 ? key.slice(0, 4) + "••••" + key.slice(-4) : key.slice(0, 2) + "••••",
    apiKeyLength: key.length,
    apiSecret: sec.length > 8 ? sec.slice(0, 2) + "••••" + sec.slice(-2) : "••••••••",
    apiSecretLength: sec.length,
    accessToken: conn.accessToken ? "active" : null,
  };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  setupAuth(app);

  // Public endpoint — no auth required for landing page ticker
  app.get("/api/public/ticks", async (_req, res) => {
    try {
      const ticks = await nse.getNseIndexTicks();
      const DISPLAY: Record<string, string> = { "NIFTY BANK": "BANK NIFTY" };
      res.json(ticks.map(t => ({
        name: DISPLAY[t.symbol] ?? t.symbol,
        price: t.ltp,
        change: t.changePct,
        up: t.changePct >= 0,
      })));
    } catch {
      res.json([]);
    }
  });

  app.get("/api/brokers/supported", (_req, res) => {
    res.json(SUPPORTED_BROKERS);
  });

  app.get("/api/brokers", requireAuth, async (req, res) => {
    const user = req.user as any;
    const connections = await storage.getBrokerConnections(user.id);
    res.json(connections.map(sanitizeBroker));
  });

  app.post("/api/brokers", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { broker, apiKey, apiSecret, extra } = req.body;
    if (!broker || !apiKey) return res.status(400).json({ message: "broker and apiKey are required" });
    const conn = await storage.createBrokerConnection(user.id, {
      broker,
      apiKey,
      apiSecret: apiSecret ?? "",
      extra: extra ?? {},
    });
    res.json(sanitizeBroker(conn));
  });

  app.post("/api/brokers/:id/connect", requireAuth, async (req, res) => {
    const user = req.user as any;
    const rawConn = await storage.getBrokerConnectionRaw(req.params.id, user.id);
    if (!rawConn) return res.status(404).json({ message: "Broker not found" });
    if (rawConn.broker === "zerodha") {
      return res.status(400).json({ message: "Zerodha uses OAuth login, not direct connect" });
    }
    try {
      const extra: Record<string, string> = {
        ...(rawConn.extra ?? {}),
        ...req.body,
        clientId: rawConn.extra?.clientId ?? req.body.clientId ?? "",
        clientCode: rawConn.apiSecret ?? req.body.clientCode ?? "",
      };
      const { accessToken } = await connectBrokerDirect(rawConn.broker, rawConn.apiKey, extra);
      await storage.updateBrokerConnection(rawConn.id, user.id, {
        accessToken,
        isActive: true,
        lastConnected: new Date(),
      });
      res.json({ message: "Connected successfully" });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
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

  app.get("/api/brokers/:id/login-url", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await storage.getBrokerConnectionRaw(req.params.id, user.id);
    if (!conn) return res.status(404).json({ message: "Not found" });
    if (conn.broker !== "zerodha") return res.status(400).json({ message: "Only Zerodha supports OAuth login" });

    const stateNonce = randomBytes(16).toString("hex");
    const statePayload = `${conn.id}:${stateNonce}`;
    (req.session as any).zerodhaOAuthState = statePayload;

    const loginUrl = zerodha.getLoginUrl(conn.apiKey);

    await new Promise<void>((resolve) => req.session.save(() => resolve()));

    res.json({ loginUrl, brokerId: conn.id });
  });

  app.get("/api/brokers/zerodha/callback", async (req, res) => {
    const { request_token, status } = req.query;
    if (status !== "success" || !request_token) {
      return res.redirect("/brokers?broker_error=login_failed");
    }

    if (!req.isAuthenticated()) {
      return res.redirect("/brokers?broker_error=not_authenticated");
    }

    const user = req.user as any;

    let rawConn: BrokerConnection | undefined;

    const savedState = (req.session as any).zerodhaOAuthState;
    if (savedState) {
      delete (req.session as any).zerodhaOAuthState;
      const brokerId = savedState.split(":")[0];
      rawConn = await storage.getBrokerConnectionRaw(brokerId, user.id);
    }

    if (!rawConn) {
      const allConns = await storage.getBrokerConnections(user.id);
      rawConn = allConns.find(c => c.broker === "zerodha") as BrokerConnection | undefined;
    }

    if (!rawConn) {
      return res.redirect("/brokers?broker_error=no_broker");
    }

    try {
      const { accessToken } = await zerodha.generateAccessToken(
        rawConn.apiKey,
        rawConn.apiSecret,
        request_token as string
      );
      await storage.updateBrokerConnection(rawConn.id, user.id, {
        accessToken,
        isActive: true,
        lastConnected: new Date(),
      });
      console.log(`[zerodha] Access token refreshed for user ${user.id}`);
      return res.redirect("/brokers?connected=true");
    } catch (err: any) {
      console.error("Zerodha token exchange error:", err.message);
      return res.redirect(`/brokers?broker_error=${encodeURIComponent(err.message)}`);
    }
  });

  app.post("/api/brokers/:id/manual-token", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await storage.getBrokerConnectionRaw(req.params.id, user.id);
    if (!conn) return res.status(404).json({ message: "Not found" });
    const { requestToken } = req.body;
    if (!requestToken || typeof requestToken !== "string" || requestToken.trim().length < 10) {
      return res.status(400).json({ message: "Invalid request token" });
    }
    try {
      const { accessToken, userName } = await zerodha.generateAccessToken(
        conn.apiKey,
        conn.apiSecret,
        requestToken.trim()
      );
      await storage.updateBrokerConnection(conn.id, user.id, {
        accessToken,
        isActive: true,
        lastConnected: new Date(),
      });
      console.log(`[zerodha] Manual token exchanged & saved for user ${user.id} (${userName})`);
      res.json({ message: "Token saved", userName });
    } catch (err: any) {
      console.error("[zerodha] Manual token exchange failed:", err.message);
      res.status(400).json({ message: `Token rejected by Zerodha: ${err.message}` });
    }
  });

  app.get("/api/zerodha/margins", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) return res.status(400).json({ message: "No active Zerodha connection" });
    try {
      const data = await zerodha.getMargins(conn.apiKey, conn.accessToken!);
      res.json(data);
    } catch (err: any) {
      handleZerodhaError(err, res);
    }
  });

  app.get("/api/zerodha/positions", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) return res.status(400).json({ message: "No active Zerodha connection" });
    try {
      const data = await zerodha.getPositions(conn.apiKey, conn.accessToken!);
      // Inject live LTP into open positions so P&L is real-time
      const injectLivePrices = async (positions: any[]) => {
        const open = positions.filter(p => p.quantity !== 0);
        if (open.length === 0) return positions;
        try {
          const instruments = open.map(p => `${p.exchange}:${p.tradingsymbol}`);
          const ltpData = await zerodha.getLTP(conn.apiKey, conn.accessToken!, instruments);
          return positions.map(p => {
            if (p.quantity === 0) return p;
            const key = `${p.exchange}:${p.tradingsymbol}`;
            const livePrice = ltpData[key]?.last_price;
            if (!livePrice) return p;
            const livePnl = (livePrice - p.average_price) * p.quantity;
            return { ...p, last_price: livePrice, pnl: livePnl, m2m: livePnl, unrealised: livePnl };
          });
        } catch {
          return positions;
        }
      };
      const [netLive, dayLive] = await Promise.all([
        injectLivePrices(data?.net || []),
        injectLivePrices(data?.day || []),
      ]);
      res.json({ net: netLive, day: dayLive });
    } catch (err: any) {
      handleZerodhaError(err, res);
    }
  });

  app.get("/api/zerodha/orders", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) return res.status(400).json({ message: "No active Zerodha connection" });
    try {
      const data = await zerodha.getOrders(conn.apiKey, conn.accessToken!);
      res.json(data);
    } catch (err: any) {
      handleZerodhaError(err, res);
    }
  });

  app.get("/api/zerodha/holdings", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) return res.status(400).json({ message: "No active Zerodha connection" });
    try {
      const data = await zerodha.getHoldings(conn.apiKey, conn.accessToken!);
      res.json(data);
    } catch (err: any) {
      handleZerodhaError(err, res);
    }
  });

  app.get("/api/zerodha/profile", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) return res.status(400).json({ message: "No active Zerodha connection" });
    try {
      const data = await zerodha.getProfile(conn.apiKey, conn.accessToken!);
      res.json(data);
    } catch (err: any) {
      handleZerodhaError(err, res);
    }
  });

  app.post("/api/zerodha/orders", requireAuth, async (req, res) => {
    const user = req.user as any;
    const parsed = zerodhaOrderSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid order data", errors: parsed.error.flatten().fieldErrors });
    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) return res.status(400).json({ message: "No active Zerodha connection" });
    try {
      const data = await zerodha.placeOrder(conn.apiKey, conn.accessToken!, parsed.data);
      await storage.createAlert(user.id, "trade", `Order placed: ${parsed.data.transaction_type} ${parsed.data.quantity} ${parsed.data.tradingsymbol}`);
      res.json(data);
    } catch (err: any) {
      handleZerodhaError(err, res);
    }
  });

  app.delete("/api/zerodha/orders/:orderId", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) return res.status(400).json({ message: "No active Zerodha connection" });
    try {
      const data = await zerodha.cancelOrder(conn.apiKey, conn.accessToken!, req.params.orderId);
      await storage.createAlert(user.id, "trade", `Order cancelled: ${req.params.orderId}`);
      res.json(data);
    } catch (err: any) {
      handleZerodhaError(err, res);
    }
  });

  // ── WATCHLIST ──────────────────────────────────────────────
  app.get("/api/watchlist", requireAuth, async (req, res) => {
    const user = req.user as any;
    const items = await storage.getWatchlist(user.id);
    res.json(items);
  });

  app.post("/api/watchlist", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { tradingsymbol, exchange, label } = req.body;
    if (!tradingsymbol || !exchange) return res.status(400).json({ message: "tradingsymbol and exchange are required" });
    const item = await storage.addToWatchlist(user.id, {
      tradingsymbol: tradingsymbol.toUpperCase().trim(),
      exchange: exchange.toUpperCase().trim(),
      label: label || null,
    });
    res.json(item);
  });

  app.delete("/api/watchlist/:id", requireAuth, async (req, res) => {
    const user = req.user as any;
    await storage.removeFromWatchlist(req.params.id, user.id);
    res.json({ success: true });
  });

  app.get("/api/watchlist/quotes", requireAuth, async (req, res) => {
    const user = req.user as any;
    const items = await storage.getWatchlist(user.id);
    if (items.length === 0) return res.json([]);

    const conn = await getActiveZerodhaConnection(user.id);
    const quoteMap: Record<string, { ltp: number; change: number; changePct: number; open: number | null; high: number | null; low: number | null }> = {};

    // Try Zerodha for all items if connected
    if (conn) {
      try {
        const instruments = items.map(i => `${i.exchange}:${i.tradingsymbol}`);
        const ltpData = await zerodha.getLTP(conn.apiKey, conn.accessToken!, instruments);
        for (const i of items) {
          const key = `${i.exchange}:${i.tradingsymbol}`;
          const q = ltpData[key] || {};
          if (q.last_price != null) {
            const ltp = q.last_price;
            const close = q.ohlc?.close ?? ltp;
            const change = ltp - close;
            const changePct = close !== 0 ? (change / close) * 100 : 0;
            quoteMap[key] = { ltp, change, changePct, open: q.ohlc?.open ?? null, high: q.ohlc?.high ?? null, low: q.ohlc?.low ?? null };
          }
        }
      } catch {}
    }

    // For NSE/BSE equity items not yet priced, use Yahoo Finance
    const equityItems = items.filter(i =>
      (i.exchange === "NSE" || i.exchange === "BSE") &&
      !quoteMap[`${i.exchange}:${i.tradingsymbol}`]
    );
    if (equityItems.length > 0) {
      await Promise.allSettled(equityItems.map(async item => {
        try {
          const q = await nse.getStockQuote(item.tradingsymbol);
          if (q) quoteMap[`${item.exchange}:${item.tradingsymbol}`] = q;
        } catch {}
      }));
    }

    const quotes = items.map(i => {
      const key = `${i.exchange}:${i.tradingsymbol}`;
      const q = quoteMap[key];
      return { ...i, ltp: q?.ltp ?? null, change: q?.change ?? null, changePct: q?.changePct ?? null, open: q?.open ?? null, high: q?.high ?? null, low: q?.low ?? null };
    });
    res.json(quotes);
  });

  async function getActiveBrokerAdapter(userId: string) {
    const conns = await storage.getBrokerConnections(userId);
    const active = conns.find(c => c.isActive && c.accessToken);
    return active ? { conn: active, adapter: getBrokerAdapter(active) } : null;
  }

  app.get("/api/broker/margins", requireAuth, async (req, res) => {
    const user = req.user as any;
    const result = await getActiveBrokerAdapter(user.id);
    if (!result?.adapter) return res.status(400).json({ message: "No active broker connection" });
    try { res.json(await result.adapter.getMargins()); }
    catch (err: any) { res.status(500).json({ message: err.message }); }
  });

  app.get("/api/broker/positions", requireAuth, async (req, res) => {
    const user = req.user as any;
    const result = await getActiveBrokerAdapter(user.id);
    if (!result?.adapter) return res.status(400).json({ message: "No active broker connection" });
    try { res.json(await result.adapter.getPositions()); }
    catch (err: any) { res.status(500).json({ message: err.message }); }
  });

  app.get("/api/broker/orders", requireAuth, async (req, res) => {
    const user = req.user as any;
    const result = await getActiveBrokerAdapter(user.id);
    if (!result?.adapter) return res.status(400).json({ message: "No active broker connection" });
    try { res.json(await result.adapter.getOrders()); }
    catch (err: any) { res.status(500).json({ message: err.message }); }
  });

  app.get("/api/strategies", requireAuth, async (req, res) => {
    const user = req.user as any;
    let strats = await storage.getStrategies(user.id);
    if (strats.length === 0) {
      strats = await initDefaultStrategies(user.id);
    } else {
      await ensureNewStrategies(user.id, strats);
      strats = await storage.getStrategies(user.id);
    }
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
    const updates: Partial<any> = {};
    if (req.body.isActive !== undefined) updates.isActive = !!req.body.isActive;
    if (req.body.instrument !== undefined) updates.instrument = req.body.instrument;
    if (req.body.name !== undefined) updates.name = req.body.name;
    const strategy = await storage.updateStrategy(req.params.id, user.id, updates);
    if (!strategy) return res.status(404).json({ message: "Not found" });
    res.json(strategy);
  });

  app.delete("/api/strategies/:id", requireAuth, async (req, res) => {
    const user = req.user as any;
    await storage.deleteStrategy(req.params.id, user.id);
    res.json({ message: "Deleted" });
  });

  app.get("/api/strategies/signals", requireAuth, async (req, res) => {
    const user = req.user as any;
    const strats = await storage.getStrategies(user.id);
    const result = strats.map(s => {
      const state = liveSignalMap.get(s.id) ?? defaultSignalState();
      return {
        id: s.id,
        name: s.name,
        type: s.type,
        instrument: s.instrument,
        isActive: s.isActive,
        signal: state.lastSignal,
        status: state.status,
        lastSignalTime: state.lastSignalTime,
        lastChecked: state.lastChecked,
        openTradeId: state.openTradeId,
        openEntryPrice: state.openEntryPrice,
        stopLossPrice: state.stopLossPrice,
        takeProfitPrice: state.takeProfitPrice,
        lastOrderId: state.lastOrderId,
        error: state.error,
        marketOpen: isNseMarketOpen(),
      };
    });
    res.json(result);
  });

  app.get("/api/backtests", requireAdmin, async (req, res) => {
    const user = req.user as any;
    const list = await storage.getBacktests(user.id);
    res.json(list);
  });

  app.get("/api/backtests/:id", requireAdmin, async (req, res) => {
    const user = req.user as any;
    const bt = await storage.getBacktest(req.params.id, user.id);
    if (!bt) return res.status(404).json({ message: "Not found" });
    res.json(bt);
  });

  app.delete("/api/backtests/:id", requireAdmin, async (req, res) => {
    const user = req.user as any;
    await storage.deleteBacktest(req.params.id, user.id);
    res.json({ message: "Deleted" });
  });

  app.post("/api/backtests", requireAdmin, async (req, res) => {
    const user = req.user as any;
    const { strategyId, symbol, interval, fromDate, toDate, parameters } = req.body;

    if (!strategyId || !symbol || !interval || !fromDate || !toDate) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const strategy = await storage.getStrategy(strategyId);
    if (!strategy || strategy.userId !== user.id) {
      return res.status(404).json({ message: "Strategy not found" });
    }

    const from = new Date(fromDate);
    const to = new Date(toDate);
    const mergedParams = { ...DEFAULT_PARAMS[strategy.type] ?? {}, ...(parameters ?? {}) };

    const bt = await storage.createBacktest(user.id, {
      strategyId,
      strategyName: strategy.name,
      strategyType: strategy.type,
      symbol,
      interval,
      fromDate: from,
      toDate: to,
      parameters: mergedParams,
      status: "running",
      totalReturn: 0, totalPnl: 0, winRate: 0, totalTrades: 0,
      maxDrawdown: 0, sharpeRatio: 0, profitFactor: 0,
      trades: [], equityCurve: [],
    });

    try {
      let candles: Candle[] = [];
      const stored = await storage.getMarketCandles(user.id, symbol, interval, from, to);
      if (stored.length >= 30) {
        candles = stored.map(c => ({
          timestamp: new Date(c.timestamp),
          open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume ?? 0,
        }));
      } else {
        const fetched = await nse.getNseCandles(symbol, interval);
        const filtered = fetched.filter(c => c.timestamp >= from && c.timestamp <= to);
        if (filtered.length === 0 && fetched.length > 0) {
          candles = fetched.map(c => ({
            timestamp: c.timestamp, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume,
          }));
        } else {
          candles = filtered.map(c => ({
            timestamp: c.timestamp, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume,
          }));
        }
      }

      const result = runBacktest(candles, strategy.type, symbol, mergedParams);
      const updated = await storage.updateBacktest(bt.id, user.id, {
        status: "completed",
        ...result,
      });
      await storage.updateStrategy(strategy.id, user.id, {
        winRate: result.winRate,
        totalPnl: result.totalPnl,
        totalTrades: result.totalTrades,
      });
      res.json(updated);
    } catch (err: any) {
      await storage.updateBacktest(bt.id, user.id, { status: "failed" });
      res.status(500).json({ message: err.message });
    }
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
    const strats = await storage.getStrategies(user.id);
    const activeStrategies = strats.filter(s => s.isActive).length;

    const conn = await getActiveZerodhaConnection(user.id);
    if (!conn) {
      const tradesList = await storage.getTrades(user.id);
      const totalPnl = tradesList.reduce((sum, t) => sum + (t.pnl || 0), 0);
      const openTrades = tradesList.filter(t => t.status === "open").length;
      const closedTrades = tradesList.filter(t => t.status === "closed");
      const wins = closedTrades.filter(t => (t.pnl || 0) > 0).length;
      const winRate = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : 0;

      return res.json({
        totalPnl,
        todayPnl: 0,
        totalTrades: tradesList.length,
        openTrades,
        winRate: Math.round(winRate * 10) / 10,
        activeStrategies,
        totalStrategies: strats.length,
        brokerConnected: false,
        margins: null,
      });
    }

    try {
      const [margins, positions, orders] = await Promise.all([
        zerodha.getMargins(conn.apiKey, conn.accessToken!),
        zerodha.getPositions(conn.apiKey, conn.accessToken!),
        zerodha.getOrders(conn.apiKey, conn.accessToken!),
      ]);

      const netPositions = positions?.net || [];
      const openPositions = netPositions.filter((p: any) => p.quantity !== 0);
      const openPositionCount = openPositions.length;

      // P&L from positions closed today — Zerodha puts same-day closed P&L in `pnl`, not `realised`
      const closedPositions = netPositions.filter((p: any) => p.quantity === 0);
      const closedPnl = closedPositions.reduce((sum: number, p: any) => sum + (p.pnl ?? 0), 0);

      // Live unrealized P&L: fetch fresh LTP for open positions
      let unrealisedPnl = 0;
      if (openPositions.length > 0) {
        try {
          const instruments = openPositions.map((p: any) => `${p.exchange}:${p.tradingsymbol}`);
          const ltpData = await zerodha.getLTP(conn.apiKey, conn.accessToken!, instruments);
          unrealisedPnl = openPositions.reduce((sum: number, p: any) => {
            const key = `${p.exchange}:${p.tradingsymbol}`;
            const livePrice = ltpData[key]?.last_price ?? p.last_price ?? p.average_price;
            return sum + (livePrice - p.average_price) * p.quantity;
          }, 0);
        } catch {
          unrealisedPnl = openPositions.reduce((sum: number, p: any) => sum + (p.pnl ?? 0), 0);
        }
      }

      // Consolidated today's P&L = live unrealized (open positions) + closed position P&L
      const todayPnl = unrealisedPnl + closedPnl;

      const completedOrders = (orders || []).filter((o: any) => o.status === "COMPLETE");
      const totalTrades = completedOrders.length;

      const equityMargin = margins?.equity || {};
      const availableBalance = equityMargin?.available?.live_balance || equityMargin?.net || 0;

      res.json({
        totalPnl: todayPnl,
        todayPnl,
        totalTrades,
        openTrades: openPositionCount,
        winRate: 0,
        activeStrategies,
        totalStrategies: strats.length,
        brokerConnected: true,
        margins: {
          availableBalance,
          usedMargin: equityMargin?.utilised?.debits || 0,
          totalBalance: availableBalance + (equityMargin?.utilised?.debits || 0),
        },
      });
    } catch (err: any) {
      console.error("Zerodha stats error:", err.message);
      res.json({
        totalPnl: 0,
        todayPnl: 0,
        totalTrades: 0,
        openTrades: 0,
        winRate: 0,
        activeStrategies,
        totalStrategies: strats.length,
        brokerConnected: true,
        brokerError: err.message,
        margins: null,
      });
    }
  });

  app.post("/api/market-data/fetch", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);
    if (conn) {
      try {
        const result = await fetchAndStoreMarketData(user.id, conn.apiKey, conn.accessToken!);
        res.json(result);
      } catch (err: any) {
        handleZerodhaError(err, res);
      }
    } else {
      try {
        const result = await fetchAndStoreNseData(user.id);
        res.json(result);
      } catch (err: any) {
        res.status(500).json({ message: err.message });
      }
    }
  });

  app.get("/api/market/ticks", requireAuth, async (req, res) => {
    const user = req.user as any;
    try {
      const conn = await getActiveZerodhaConnection(user.id);
      if (conn) {
        try {
          const quoteKeys = TRACKED_INSTRUMENTS.map(i => i.quoteKey);
          const quotes = await zerodha.getQuotes(conn.apiKey, conn.accessToken!, quoteKeys);
          const result = TRACKED_INSTRUMENTS.map(instr => {
            const q = quotes[instr.quoteKey];
            if (!q) return null;
            return {
              symbol: instr.symbol,
              exchange: instr.exchange,
              source: "zerodha",
              ltp: q.last_price,
              open: q.ohlc?.open ?? 0,
              high: q.ohlc?.high ?? 0,
              low: q.ohlc?.low ?? 0,
              close: q.ohlc?.close ?? 0,
              change: q.last_price - (q.ohlc?.close ?? q.last_price),
              changePct: q.ohlc?.close ? ((q.last_price - q.ohlc.close) / q.ohlc.close) * 100 : 0,
              volume: q.volume ?? 0,
            };
          }).filter(Boolean);
          return res.json(result);
        } catch {
        }
      }
      const ticks = await nse.getNseIndexTicks();
      res.json(ticks);
    } catch (err: any) {
      res.json([]);
    }
  });

  // ── AI ANALYTICS ─────────────────────────────────────────────
  const analyticsCache: Map<string, { data: any; ts: number }> = new Map();

  app.get("/api/analytics/signals", requireAuth, async (req, res) => {
    const symbols = ["NIFTY 50", "NIFTY BANK"];
    const results: any[] = [];

    for (const sym of symbols) {
      const cacheKey = sym;
      const cached = analyticsCache.get(cacheKey);
      // Cache for 2 minutes
      if (cached && Date.now() - cached.ts < 120_000) {
        results.push(cached.data);
        continue;
      }
      try {
        const candles = await nse.getNseCandles(sym, "day");
        if (candles.length < 50) {
          results.push({ symbol: sym, error: "Not enough historical data" });
          continue;
        }
        // Get latest LTP
        let ltp = candles[candles.length - 1].close;
        try {
          const ticks = await nse.getNseIndexTicks();
          const tick = ticks.find(t => t.symbol === sym);
          if (tick) ltp = tick.ltp;
        } catch {}

        const mapped: import("./backtest").Candle[] = candles.map(c => ({
          timestamp: c.timestamp,
          open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume,
        }));
        const analytics = computeAnalytics(sym, mapped, ltp);
        analyticsCache.set(cacheKey, { data: analytics, ts: Date.now() });
        results.push(analytics);
      } catch (err: any) {
        results.push({ symbol: sym, error: err.message });
      }
    }
    res.json(results);
  });

  app.get("/api/market-data/quotes", requireAuth, async (req, res) => {
    const user = req.user as any;
    const quotes = await storage.getLatestQuotes(user.id);
    res.json(quotes);
  });

  app.get("/api/market-data/stream", requireAuth, async (req, res) => {
    const user = req.user as any;
    const conn = await getActiveZerodhaConnection(user.id);

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();

    const sendEvent = (data: any) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    const pollZerodha = async () => {
      const quoteKeys = TRACKED_INSTRUMENTS.map(i => i.quoteKey);
      const quotes = await zerodha.getQuotes(conn!.apiKey, conn!.accessToken!, quoteKeys);
      const ticks: Record<string, any> = {};
      for (const instr of TRACKED_INSTRUMENTS) {
        const q = quotes[instr.quoteKey];
        if (!q) continue;
        ticks[instr.symbol] = {
          symbol: instr.symbol,
          exchange: instr.exchange,
          source: "zerodha",
          ltp: q.last_price,
          open: q.ohlc.open,
          high: q.ohlc.high,
          low: q.ohlc.low,
          close: q.ohlc.close,
          change: q.last_price - q.ohlc.close,
          changePct: ((q.last_price - q.ohlc.close) / q.ohlc.close) * 100,
          volume: q.volume || 0,
          oi: q.oi || 0,
          timestamp: q.timestamp || new Date().toISOString(),
        };
      }
      return ticks;
    };

    const pollNse = async () => {
      const nseTicks = await nse.getNseIndexTicks();
      const ticks: Record<string, any> = {};
      for (const t of nseTicks) {
        ticks[t.symbol] = { ...t, source: "nse" };
      }
      return ticks;
    };

    const poll = async () => {
      try {
        let ticks: Record<string, any>;
        if (conn) {
          try {
            ticks = await pollZerodha();
          } catch {
            ticks = await pollNse();
          }
        } else {
          ticks = await pollNse();
        }
        sendEvent({ type: "tick", data: ticks });
      } catch (err: any) {
        sendEvent({ type: "error", message: err.message });
      }
    };

    await poll();
    const timer = setInterval(poll, 3000);

    const cleanup = () => {
      clearInterval(timer);
      res.end();
    };

    req.on("close", cleanup);
    req.on("end", cleanup);
    req.socket.on("close", cleanup);
  });

  app.get("/api/market-data/candles", requireAuth, async (req, res) => {
    const user = req.user as any;
    const { symbol = "NIFTY 50", interval = "5minute", from, to } = req.query;
    const iv = interval as string;
    const now = new Date();
    let defaultFrom: Date;
    if (iv === "day") {
      defaultFrom = new Date(now); defaultFrom.setFullYear(defaultFrom.getFullYear() - 1);
    } else if (iv === "60minute") {
      defaultFrom = new Date(now); defaultFrom.setDate(defaultFrom.getDate() - 30);
    } else if (iv === "15minute") {
      defaultFrom = new Date(now); defaultFrom.setDate(defaultFrom.getDate() - 7);
    } else if (iv === "5minute" || iv === "minute") {
      defaultFrom = new Date(now); defaultFrom.setDate(defaultFrom.getDate() - 5);
    } else {
      defaultFrom = new Date(now); defaultFrom.setHours(0, 0, 0, 0);
    }
    const fromDate = from ? new Date(from as string) : defaultFrom;
    const toDate = to ? new Date(to as string) : now;
    const candles = await storage.getMarketCandles(
      user.id, symbol as string, iv, fromDate, toDate
    );
    res.json(candles);
  });

  if (!schedulerStarted) {
    schedulerStarted = true;
    setInterval(async () => {
      try {
        const connections = await storage.getAllActiveConnections();
        const zerodhaConns = connections.filter(c => c.broker === "zerodha" && c.accessToken);
        const nonZerodhaUserIds = Array.from(new Set(
          connections.filter(c => c.broker !== "zerodha").map(c => c.userId)
        ));
        for (const conn of zerodhaConns) {
          await fetchAndStoreMarketData(conn.userId, conn.apiKey, conn.accessToken!).catch(err => {
            console.error(`[scheduler] Zerodha market fetch failed for user ${conn.userId}:`, err.message);
          });
        }
        for (const userId of nonZerodhaUserIds) {
          await fetchAndStoreNseData(userId).catch(err => {
            console.error(`[scheduler] NSE/Yahoo market fetch failed for user ${userId}:`, err.message);
          });
        }
      } catch (err: any) {
        console.error("[scheduler] error:", err.message);
      }
    }, 60_000);
    console.log("[scheduler] Market data scheduler started — fetching every 60s");

    setInterval(async () => {
      try {
        const connections = await storage.getAllActiveConnections();
        const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        for (const conn of connections) {
          await storage.pruneMarketData(conn.userId, cutoff).catch(() => {});
        }
      } catch {}
    }, 6 * 60 * 60 * 1000);

    setInterval(async () => {
      if (!isNseMarketOpen()) return;
      try {
        const allUsers = await storage.getAllActiveConnections();
        const uniqueUserIds = Array.from(new Set(allUsers.map(c => c.userId)));
        const allStrategies: any[] = [];
        for (const userId of uniqueUserIds) {
          const strats = await storage.getStrategies(userId);
          strats.filter(s => s.isActive).forEach(s => allStrategies.push({ ...s, userId }));
        }
        if (allStrategies.length === 0) return;

        const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);

        const closePosition = async (
          state: SignalState, strategy: any, exitPrice: number, reason: string
        ) => {
          if (!state.openTradeId || state.openEntryPrice == null) return;
          const qty = state.openQuantity ?? 1;
          const pnl = state.lastSignal === 1
            ? (exitPrice - state.openEntryPrice) * qty
            : (state.openEntryPrice - exitPrice) * qty;
          await storage.updateTrade(state.openTradeId, strategy.userId, {
            exitPrice, pnl, status: "closed", exitTime: new Date(),
          });
          console.log(`[risk] ${strategy.name}: EXIT (${reason}) @ ₹${exitPrice.toFixed(2)} PnL=₹${pnl.toFixed(0)}`);
          state.openTradeId = null;
          state.openEntryPrice = null;
          state.openQuantity = null;
          state.stopLossPrice = null;
          state.takeProfitPrice = null;
          state.trailingHighLow = null;
          state.lastSignal = 0;
          state.status = "idle";
        }

        for (const strategy of allStrategies) {
          const state = liveSignalMap.get(strategy.id) ?? defaultSignalState();
          state.lastChecked = new Date();
          liveSignalMap.set(strategy.id, state);

          const instrSymbol = INSTR_SYMBOL[strategy.instrument] ?? "NIFTY 50";
          const fromDate = new Date(Date.now() - 2 * 60 * 60 * 1000);
          const toDate = new Date();
          const candles = await storage.getMarketCandles(strategy.userId, instrSymbol, "5minute", fromDate, toDate);
          if (candles.length < 10) { state.status = "waiting"; continue; }

          const candleData: Candle[] = candles.map(c => ({
            timestamp: new Date(c.timestamp),
            open: c.open, high: c.high, low: c.low,
            close: c.close, volume: c.volume ?? 0,
          }));
          const lastCandle = candleData[candleData.length - 1];

          const riskCfg = await storage.getRiskSettings(strategy.userId);
          const maxDailyLoss    = riskCfg?.maxDailyLoss       ?? 5000;
          const maxTrades       = riskCfg?.maxTradesPerDay     ?? 10;
          const maxOpenPos      = riskCfg?.maxOpenPositions    ?? 3;
          const slAtrMult       = riskCfg?.stopLossAtrMultiplier ?? 1.5;
          const tpRR            = riskCfg?.takeProfitRRRatio   ?? 2.0;
          const trailPct        = riskCfg?.trailingStopPct     ?? 0;
          const squareOff       = riskCfg?.squareOffTime       ?? "15:15";

          const isSquareOff = isSquareOffTime(squareOff);

          if (state.openTradeId && state.openEntryPrice != null) {
            if (isSquareOff) {
              await closePosition(state, strategy, lastCandle.close, "square-off");
              liveSignalMap.set(strategy.id, state);
              continue;
            }

            if (state.stopLossPrice != null && state.takeProfitPrice != null) {
              const hitSL = state.lastSignal === 1
                ? lastCandle.low  <= state.stopLossPrice
                : lastCandle.high >= state.stopLossPrice;
              const hitTP = state.lastSignal === 1
                ? lastCandle.high >= state.takeProfitPrice
                : lastCandle.low  <= state.takeProfitPrice;

              if (hitTP) {
                await closePosition(state, strategy, state.takeProfitPrice, "take-profit");
                liveSignalMap.set(strategy.id, state);
                continue;
              }
              if (hitSL) {
                await closePosition(state, strategy, state.stopLossPrice, "stop-loss");
                liveSignalMap.set(strategy.id, state);
                continue;
              }
            }

            if (trailPct > 0 && state.trailingHighLow != null) {
              if (state.lastSignal === 1) {
                state.trailingHighLow = Math.max(state.trailingHighLow, lastCandle.high);
                const trailStop = state.trailingHighLow * (1 - trailPct / 100);
                if (lastCandle.low <= trailStop) {
                  await closePosition(state, strategy, trailStop, "trailing-stop");
                  liveSignalMap.set(strategy.id, state);
                  continue;
                }
                state.stopLossPrice = Math.max(state.stopLossPrice ?? 0, trailStop);
              } else if (state.lastSignal === -1) {
                state.trailingHighLow = Math.min(state.trailingHighLow, lastCandle.low);
                const trailStop = state.trailingHighLow * (1 + trailPct / 100);
                if (lastCandle.high >= trailStop) {
                  await closePosition(state, strategy, trailStop, "trailing-stop");
                  liveSignalMap.set(strategy.id, state);
                  continue;
                }
                state.stopLossPrice = Math.min(state.stopLossPrice ?? Infinity, trailStop);
              }
            }
          }

          if (isSquareOff) { liveSignalMap.set(strategy.id, state); continue; }

          const todayTrades = (await storage.getTrades(strategy.userId)).filter(
            t => new Date(t.entryTime) >= todayStart
          );
          const todayLoss = Math.abs(
            todayTrades.filter(t => (t.pnl ?? 0) < 0).reduce((s, t) => s + (t.pnl ?? 0), 0)
          );
          if (todayLoss >= maxDailyLoss) {
            state.error = `Daily loss limit hit (₹${todayLoss.toFixed(0)} / ₹${maxDailyLoss})`;
            console.warn(`[risk] ${strategy.name}: BLOCKED — daily loss limit reached`);
            liveSignalMap.set(strategy.id, state);
            continue;
          }
          if (todayTrades.length >= maxTrades) {
            state.error = `Max trades/day reached (${todayTrades.length}/${maxTrades})`;
            console.warn(`[risk] ${strategy.name}: BLOCKED — max trades per day`);
            liveSignalMap.set(strategy.id, state);
            continue;
          }
          const allOpenTrades = (await storage.getTrades(strategy.userId)).filter(t => t.status === "open");
          if (allOpenTrades.length >= maxOpenPos && !state.openTradeId) {
            state.error = `Max open positions reached (${allOpenTrades.length}/${maxOpenPos})`;
            console.warn(`[risk] ${strategy.name}: BLOCKED — max open positions`);
            liveSignalMap.set(strategy.id, state);
            continue;
          }

          state.error = null;

          const params = DEFAULT_PARAMS[strategy.type] ?? {};
          const signals = generateSignals(strategy.type, candleData, params);
          const latestSignal = signals[signals.length - 1] ?? 0;

          if (latestSignal !== 0 && latestSignal !== state.lastSignal && !state.openTradeId) {
            const side = latestSignal === 1 ? "BUY" : "SELL";
            const lotSize = LOT_SIZE[strategy.instrument] ?? 50;
            const entryPrice = lastCandle.close;

            const atrVal = calcAtr(candleData, 14);
            const slPoints = atrVal > 0 ? atrVal * slAtrMult : entryPrice * 0.005;
            const tpPoints = slPoints * tpRR;
            const stopLossPrice   = side === "BUY" ? entryPrice - slPoints : entryPrice + slPoints;
            const takeProfitPrice = side === "BUY" ? entryPrice + tpPoints : entryPrice - tpPoints;

            try {
              const userConns = await storage.getBrokerConnections(strategy.userId);
              const activeConn = userConns.find(c => c.isActive && c.accessToken);
              if (activeConn) {
                const adapter = getBrokerAdapter(activeConn);
                if (adapter) {
                  const yr = new Date().getFullYear().toString().slice(-2);
                  const mo = String(new Date().getMonth() + 1).padStart(2, "0");
                  const tradingSymbol = strategy.instrument === "BANKNIFTY"
                    ? `BANKNIFTY${yr}${mo}FUT` : `NIFTY${yr}${mo}FUT`;
                  const order = await adapter.placeOrder({
                    tradingsymbol: tradingSymbol,
                    exchange: "NFO",
                    transaction_type: side,
                    order_type: "MARKET",
                    quantity: lotSize,
                    product: "MIS",
                    validity: "DAY",
                  });
                  state.lastOrderId = order?.order_id ?? null;
                  console.log(`[live] ${strategy.name}: ${activeConn.broker} ${side} order placed - ${tradingSymbol}`);
                }
              }
            } catch (orderErr: any) {
              state.error = `Order failed: ${orderErr.message}`;
              console.error(`[live] ${strategy.name}: order error:`, orderErr.message);
            }

            const trade = await storage.createTrade(strategy.userId, {
              strategyId: strategy.id,
              strategyName: strategy.name,
              instrument: strategy.instrument,
              side,
              entryPrice,
              quantity: lotSize,
            });
            state.lastSignal = latestSignal as 1 | -1;
            state.lastSignalTime = new Date();
            state.openTradeId = trade.id;
            state.openEntryPrice = entryPrice;
            state.openQuantity = lotSize;
            state.stopLossPrice = stopLossPrice;
            state.takeProfitPrice = takeProfitPrice;
            state.trailingHighLow = trailPct > 0 ? entryPrice : null;
            state.status = side === "BUY" ? "long" : "short";
            console.log(
              `[live] ${strategy.name}: ${side} @ ₹${entryPrice.toFixed(2)} | SL=₹${stopLossPrice.toFixed(2)} TP=₹${takeProfitPrice.toFixed(2)}`
            );
          } else if (latestSignal === 0 && state.lastSignal !== 0 && state.openTradeId) {
            await closePosition(state, strategy, lastCandle.close, "signal-exit");
          }

          liveSignalMap.set(strategy.id, state);
        }
      } catch (err: any) {
        console.error("[live-engine] error:", err.message);
      }
    }, 60_000);
    console.log("[live-engine] Live trading engine started — checking every 60s during market hours");
  }

  async function fetchAndStoreMarketData(userId: string, apiKey: string, accessToken: string) {
    const now = new Date();
    // Use a 5-day lookback in UTC; Zerodha fmt() converts to IST internally
    const fiveDaysAgo = new Date(now); fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
    const todayEnd = now;
    const yearAgo = new Date(now);    yearAgo.setFullYear(yearAgo.getFullYear() - 1);

    const quoteKeys = TRACKED_INSTRUMENTS.map(i => i.quoteKey);
    const quotes = await zerodha.getQuotes(apiKey, accessToken, quoteKeys);

    const quoteRows: any[] = [];
    for (const instr of TRACKED_INSTRUMENTS) {
      const q = quotes[instr.quoteKey];
      if (!q) continue;
      quoteRows.push({
        symbol: instr.symbol,
        exchange: instr.exchange,
        interval: "quote",
        timestamp: new Date(q.timestamp || now),
        open: q.ohlc.open,
        high: q.ohlc.high,
        low: q.ohlc.low,
        close: q.last_price,
        volume: q.volume || 0,
        oi: q.oi || 0,
      });
    }
    await storage.saveMarketCandles(userId, quoteRows);

    const intradayIntervals = ["minute", "5minute", "15minute", "60minute"];
    let totalCandles = 0;

    for (const instr of TRACKED_INSTRUMENTS) {
      for (const tfInterval of intradayIntervals) {
        try {
          const candles = await zerodha.getHistoricalData(
            apiKey, accessToken, instr.token, tfInterval, fiveDaysAgo, todayEnd
          );
          const rows = candles.map(([ts, o, h, l, c, vol, oi]) => ({
            symbol: instr.symbol,
            exchange: instr.exchange,
            interval: tfInterval,
            timestamp: new Date(ts),
            open: o, high: h, low: l, close: c,
            volume: vol || 0,
            oi: oi || 0,
          }));
          await storage.saveMarketCandles(userId, rows);
          totalCandles += rows.length;
        } catch (err: any) {
          console.error(`[market] ${instr.symbol} ${tfInterval} fetch failed:`, err.message);
        }
      }

      try {
        const dailyCandles = await zerodha.getHistoricalData(
          apiKey, accessToken, instr.token, "day", yearAgo, now
        );
        const rows = dailyCandles.map(([ts, o, h, l, c, vol, oi]) => ({
          symbol: instr.symbol,
          exchange: instr.exchange,
          interval: "day",
          timestamp: new Date(ts),
          open: o, high: h, low: l, close: c,
          volume: vol || 0,
          oi: oi || 0,
        }));
        await storage.saveMarketCandles(userId, rows);
        totalCandles += rows.length;
      } catch (err: any) {
        console.error(`[market] ${instr.symbol} day fetch failed:`, err.message);
      }
    }

    return {
      saved: totalCandles + quoteRows.length,
      symbols: TRACKED_INSTRUMENTS.map(i => i.symbol),
      quotes: quoteRows.length,
      candles: totalCandles,
    };
  }

  async function fetchAndStoreNseData(userId: string) {
    const SYMBOLS = ["NIFTY 50", "NIFTY BANK"];
    const ALL_INTERVALS = ["minute", "5minute", "15minute", "60minute", "day"];
    let totalCandles = 0;

    const ticks = await nse.getNseIndexTicks();
    const quoteRows = ticks.map(t => ({
      symbol: t.symbol,
      exchange: t.exchange,
      interval: "quote",
      timestamp: new Date(t.timestamp),
      open: t.open,
      high: t.high,
      low: t.low,
      close: t.ltp,
      volume: t.volume,
      oi: 0,
    }));
    await storage.saveMarketCandles(userId, quoteRows);

    for (const sym of SYMBOLS) {
      for (const iv of ALL_INTERVALS) {
        try {
          const candles = await nse.getNseCandles(sym, iv);
          await storage.saveMarketCandles(userId, candles);
          totalCandles += candles.length;
        } catch (err: any) {
          console.error(`[nse] ${sym} ${iv} fetch failed:`, err.message);
        }
      }
    }

    return {
      saved: totalCandles + quoteRows.length,
      symbols: SYMBOLS,
      quotes: quoteRows.length,
      candles: totalCandles,
      source: "nse",
    };
  }

  const ALL_DEFAULT_STRATEGIES = [
    { name: "EMA Crossover", type: "ema_crossover", instrument: "NIFTY", description: "Trades Nifty futures when the 9-EMA crosses above or below the 21-EMA, filtering on volume confirmation." },
    { name: "Opening Range Breakout", type: "orb", instrument: "NIFTY", description: "Captures momentum by trading breakouts above or below the first 15-minute high/low range." },
    { name: "VWAP Reversion", type: "vwap_reversion", instrument: "BANKNIFTY", description: "Mean-reversion strategy that fades extreme deviations from intraday VWAP on BankNifty." },
    { name: "Supertrend Trend Following", type: "supertrend", instrument: "NIFTY", description: "Follows the dominant trend using the Supertrend indicator with ATR-based stops." },
    { name: "RSI Mean Reversion", type: "rsi_mean_reversion", instrument: "BANKNIFTY", description: "Detects RSI extremes (oversold/overbought) and fades the move back to the mean with volume confirmation." },
    { name: "Bollinger Band Squeeze", type: "bollinger_bands", instrument: "NIFTY", description: "Trades volatility expansions after a period of consolidation detected via Bollinger Band width compression." },
    { name: "OI Analysis", type: "oi_analysis", instrument: "BANKNIFTY", description: "Uses open interest changes at key strikes to identify support/resistance and directional bias." },
    { name: "Options Scalper", type: "options_scalper", instrument: "NIFTY", description: "Scalps ATM option premiums using 1-minute momentum with delta hedging." },
    { name: "Gamma Scalper", type: "gamma_scalper", instrument: "BANKNIFTY", description: "Profits from high gamma near expiry by dynamically hedging short option positions." },
    { name: "AI Trend Prediction", type: "ai_prediction", instrument: "NIFTY", description: "Uses an ML model trained on price action, volume and derivatives data to predict short-term direction." },
    {
      name: "Multi-Trend Confluence ⭐",
      type: "multi_trend",
      instrument: "NIFTY",
      description: "High win-rate strategy requiring all three EMAs (9/21/50) to be aligned in the same direction, confirmed by RSI zone and bullish/bearish candle body. Also catches EMA21 pullbacks in an established trend.",
    },
    {
      name: "EMA Pullback Rider ⭐",
      type: "ema_pullback",
      instrument: "NIFTY",
      description: "High win-rate swing strategy. Waits for price to pull back within 1.2% of the 21 EMA while the 21/50/100 EMAs are aligned. Enters on the bounce with ATR stop and 2.5:1 reward-to-risk. Best on Daily charts.",
    },
  ];

  async function initDefaultStrategies(userId: string) {
    const created = await Promise.all(
      ALL_DEFAULT_STRATEGIES.map(d => storage.createStrategy(userId, { ...d, parameters: {} }))
    );
    return created;
  }

  async function ensureNewStrategies(userId: string, existing: any[]) {
    const existingTypes = new Set(existing.map((s: any) => s.type));
    const missing = ALL_DEFAULT_STRATEGIES.filter(d => !existingTypes.has(d.type));
    if (missing.length === 0) return;
    await Promise.all(missing.map(d => storage.createStrategy(userId, { ...d, parameters: {} })));
  }

  async function getActiveZerodhaConnection(userId: string) {
    const connections = await storage.getBrokerConnections(userId);
    const conn = connections.find(c => c.broker === "zerodha" && c.isActive && c.accessToken);
    if (!conn) return null;
    return { ...conn, apiKey: conn.apiKey, accessToken: conn.accessToken };
  }

  // ─── NSE MARKET SCREENER ─────────────────────────────────────────────────────
  app.get("/api/nse/screener", requireAuth, async (req, res) => {
    try {
      const stocks = await nse.getNseScreener();
      res.json(stocks);
    } catch (err: any) {
      console.error("Screener error:", err.message);
      res.status(500).json({ message: err.message });
    }
  });

  // ─── INSTRUMENT SEARCH / AUTOCOMPLETE ───────────────────────────────────────
  app.get("/api/instruments/search", requireAuth, (req, res) => {
    const q = String(req.query.q || "").trim().toUpperCase();
    const exchange = String(req.query.exchange || "NFO").toUpperCase();

    if (q.length < 2) return res.json([]);

    interface Suggestion { symbol: string; display: string; expiry: string; isWeekly: boolean; exchange: string; }
    const results: Suggestion[] = [];

    if (exchange === "NFO" || exchange === "BFO") {
      const isBFO = exchange === "BFO";
      const now = new Date(Date.now() + 5.5 * 3600000); // IST
      const MONTH_CODES = ["1","2","3","4","5","6","7","8","9","O","N","D"];
      const MONTH_NAMES = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
      function pad2(n: number) { return String(n).padStart(2, "0"); }
      function ord(n: number) { return n===1?"st":n===2?"nd":n===3?"rd":"th"; }

      function lastThursdayOfMonth(year: number, month: number): Date {
        const d = new Date(year, month + 1, 0);
        while (d.getDay() !== 4) d.setDate(d.getDate() - 1);
        return d;
      }

      // Build ordered list of upcoming expiry dates (weekly + monthly merged chronologically)
      const expiryDates: { date: Date; isMonthly: boolean }[] = [];
      let d = new Date(now); d.setHours(0,0,0,0);
      // If today is Thursday before 15:30 IST, include today; otherwise start from next day
      const istHour = now.getHours(); const isThursday = d.getDay() === 4;
      if (isThursday && istHour >= 16) d.setDate(d.getDate() + 1);
      for (let i = 0; i < 90 && expiryDates.length < 12; i++, d.setDate(d.getDate() + 1)) {
        if (d.getDay() !== 4) continue;
        const lt = lastThursdayOfMonth(d.getFullYear(), d.getMonth());
        const isMonthly = d.getDate() === lt.getDate() && d.getMonth() === lt.getMonth();
        expiryDates.push({ date: new Date(d), isMonthly });
      }

      const STRIKE_STEPS: Record<string, number> = { NIFTY: 50, BANKNIFTY: 100, FINNIFTY: 50, MIDCPNIFTY: 25, SENSEX: 100 };
      // Typical price ranges — skip strike if it's outside a reasonable range for the base
      const STRIKE_RANGES: Record<string, [number, number]> = {
        NIFTY: [15000, 35000], BANKNIFTY: [35000, 70000], FINNIFTY: [18000, 32000],
        MIDCPNIFTY: [8000, 20000], SENSEX: [50000, 100000],
      };
      const bases = isBFO ? ["SENSEX"] : ["NIFTY", "FINNIFTY", "BANKNIFTY", "MIDCPNIFTY"];

      function makeWeeklySymbol(base: string, date: Date, strike: number, opt: "CE"|"PE") {
        const yy = String(date.getFullYear()).slice(-2);
        return `${base}${yy}${MONTH_CODES[date.getMonth()]}${pad2(date.getDate())}${strike}${opt}`;
      }
      function makeMonthlySymbol(base: string, date: Date, strike: number, opt: "CE"|"PE") {
        const yy = String(date.getFullYear()).slice(-2);
        return `${base}${yy}${MONTH_NAMES[date.getMonth()]}${strike}${opt}`;
      }
      function makeDisplay(base: string, date: Date, strike: number, opt: "CE"|"PE", isMonthly: boolean) {
        const mon = MONTH_NAMES[date.getMonth()];
        if (isMonthly) return `${base} ${mon} ${strike} ${opt}`;
        const day = date.getDate();
        return `${base} ${day}${ord(day)} W ${mon} ${strike} ${opt}`;
      }
      function makeExpiry(date: Date, isMonthly: boolean) {
        if (isMonthly) return "";
        const mon = MONTH_NAMES[date.getMonth()];
        return `${date.getDate()} ${mon} WEEKLY`;
      }

      const numMatch = q.match(/^(\d{4,6})$/);
      const symMatch = q.match(/^(NIFTY|BANKNIFTY|FINNIFTY|MIDCPNIFTY|SENSEX)(.*)$/);

      if (numMatch) {
        const strike = parseInt(numMatch[1]);
        for (const base of bases) {
          const step = STRIKE_STEPS[base] || 50;
          if (strike % step !== 0) continue; // skip if not valid strike for this base
          const [minS, maxS] = STRIKE_RANGES[base] || [0, 999999];
          if (strike < minS || strike > maxS) continue; // skip if out of typical range
          for (const { date, isMonthly } of expiryDates) {
            const sym = isMonthly ? makeMonthlySymbol(base, date, strike, "CE") : makeWeeklySymbol(base, date, strike, "CE");
            const symPE = isMonthly ? makeMonthlySymbol(base, date, strike, "PE") : makeWeeklySymbol(base, date, strike, "PE");
            results.push({ symbol: sym, display: makeDisplay(base, date, strike, "CE", isMonthly), expiry: makeExpiry(date, isMonthly), isWeekly: !isMonthly, exchange });
            results.push({ symbol: symPE, display: makeDisplay(base, date, strike, "PE", isMonthly), expiry: makeExpiry(date, isMonthly), isWeekly: !isMonthly, exchange });
          }
        }
      } else if (symMatch) {
        const symBase = symMatch[1];
        const step = STRIKE_STEPS[symBase] || 50;
        const suffix = symMatch[2]; // everything after the base name

        // Try to extract strike from suffix
        // suffix might look like: "26317" (yy+mc+dd), "26MAR" (yy+month), "26317" + strike, partial number
        // If suffix is purely a number, treat as strike
        const pureSuffix = suffix.replace(/[^0-9]/g, "");
        const strikeFromSuffix = parseInt(pureSuffix) || 0;

        // Try parsing suffix as strike directly (user typed "NIFTY23250")
        const directStrike = parseInt(suffix);
        if (!isNaN(directStrike) && directStrike >= 1000 && directStrike % step === 0) {
          for (const { date, isMonthly } of expiryDates) {
            results.push({ symbol: isMonthly ? makeMonthlySymbol(symBase, date, directStrike, "CE") : makeWeeklySymbol(symBase, date, directStrike, "CE"), display: makeDisplay(symBase, date, directStrike, "CE", isMonthly), expiry: makeExpiry(date, isMonthly), isWeekly: !isMonthly, exchange });
            results.push({ symbol: isMonthly ? makeMonthlySymbol(symBase, date, directStrike, "PE") : makeWeeklySymbol(symBase, date, directStrike, "PE"), display: makeDisplay(symBase, date, directStrike, "PE", isMonthly), expiry: makeExpiry(date, isMonthly), isWeekly: !isMonthly, exchange });
          }
        } else {
          // suffix is partial — just show next few expiries with no strike yet
          for (const { date, isMonthly } of expiryDates.slice(0, 4)) {
            const display = isMonthly ? `${symBase} ${MONTH_NAMES[date.getMonth()]} [STRIKE] CE/PE` : `${symBase} ${date.getDate()}${ord(date.getDate())} W ${MONTH_NAMES[date.getMonth()]} [STRIKE] CE/PE`;
            if (display.toUpperCase().startsWith(q) || q.startsWith(symBase)) {
              results.push({ symbol: "", display, expiry: makeExpiry(date, isMonthly), isWeekly: !isMonthly, exchange });
            }
          }
        }
      }
    } else {
      // Equity / MCX / CDS — return plain symbol results
      interface Suggestion { symbol: string; display: string; expiry: string; isWeekly: boolean; exchange: string; }
      const equityList: Record<string, string[]> = {
        NSE: ["RELIANCE","TCS","INFY","HDFCBANK","ICICIBANK","SBIN","WIPRO","BAJFINANCE","HINDUNILVR","ITC","KOTAKBANK","LT","HCLTECH","AXISBANK","MARUTI","TITAN","ASIANPAINT","TECHM","SUNPHARMA","POWERGRID","NTPC","ULTRACEMCO","COALINDIA","ONGC","BPCL","GRASIM","TATAMOTORS","TATASTEEL","JSWSTEEL","ADANIENT","ADANIPORTS","DIVISLAB","DRREDDY","CIPLA","EICHERMOT","APOLLOHOSP","BAJAJ-AUTO","BAJAJFINSV","BRITANNIA","HEROMOTOCO","M&M","NESTLEIND","TATACONSUM","UPL","VEDL","HINDALCO","INDUSINDBK","HDFCLIFE","SBILIFE","NIFTY","BANKNIFTY","FINNIFTY","SENSEX"],
        BSE: ["RELIANCE","TCS","HDFCBANK","INFY","ICICIBANK","HINDUNILVR","SBIN","BHARTIARTL","ITC","LT","WIPRO","AXISBANK","ULTRACEMCO","BAJFINANCE","KOTAKBANK","MARUTI","TITAN","HCLTECH","TECHM","SUNPHARMA"],
        MCX: ["GOLD","GOLDM","SILVER","SILVERMIC","CRUDEOIL","NATURALGAS","COPPER","ZINC","ALUMINIUM","LEAD","NICKEL"],
        CDS: ["USDINR","EURINR","GBPINR","JPYINR"],
      };
      const list = equityList[exchange] || [];
      for (const s of list.filter(x => x.startsWith(q))) {
        results.push({ symbol: s, display: s, expiry: "", isWeekly: false, exchange });
      }
    }

    const seen = new Set<string>();
    const deduped = results.filter(r => {
      if (!r.symbol || seen.has(r.symbol)) return false;
      seen.add(r.symbol); return true;
    }).slice(0, 30);

    res.json(deduped);
  });

  function handleZerodhaError(err: any, res: any) {
    console.error("Zerodha API error:", err.message);
    if (err.message?.includes("Token") || err.message?.includes("session")) {
      res.status(401).json({ message: "Zerodha session expired. Please login again.", code: "SESSION_EXPIRED" });
    } else {
      res.status(500).json({ message: err.message || "Zerodha API error" });
    }
  }

  return httpServer;
}
