import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Activity, TrendingUp, TrendingDown, Zap, Plug,
  ArrowUpRight, ArrowDownRight, RefreshCw, Circle,
  Bot, Clock, AlertCircle, ChevronDown, ChevronUp,
  BarChart3, DollarSign, Layers,
} from "lucide-react";
import { useState as useLocalState } from "react";
import { Link } from "wouter";
import type { Strategy, Trade } from "@shared/schema";

interface StrategySignal {
  id: string;
  name: string;
  type: string;
  instrument: string;
  isActive: boolean;
  signal: 0 | 1 | -1;
  status: "idle" | "long" | "short" | "waiting";
  lastSignalTime: string | null;
  lastChecked: string | null;
  openTradeId: string | null;
  openEntryPrice: number | null;
  stopLossPrice: number | null;
  takeProfitPrice: number | null;
  lastOrderId: string | null;
  error: string | null;
  marketOpen: boolean;
}

function SignalBadge({ signal, status }: { signal: number; status: string }) {
  if (status === "long")   return <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px]">▲ LONG</Badge>;
  if (status === "short")  return <Badge className="bg-red-500/20 text-red-400 border border-red-500/30 text-[10px]">▼ SHORT</Badge>;
  if (status === "waiting") return <Badge variant="secondary" className="text-[10px]">⏳ Waiting</Badge>;
  return <Badge variant="outline" className="text-[10px] text-muted-foreground">● Idle</Badge>;
}

function fmt(n: number) {
  return "₹" + Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function pctFmt(n: number) {
  return (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2) + "%";
}

export default function LiveTradePage() {
  const { data: stats, isLoading: statsLoading } = useQuery<any>({
    queryKey: ["/api/dashboard/stats"],
    refetchInterval: 5000,
  });

  const { data: strategies = [] } = useQuery<Strategy[]>({
    queryKey: ["/api/strategies"],
    refetchInterval: 10000,
  });

  const { data: dbTrades = [] } = useQuery<Trade[]>({
    queryKey: ["/api/trades"],
    refetchInterval: 5000,
  });

  const { data: positions } = useQuery<any>({
    queryKey: ["/api/zerodha/positions"],
    enabled: !!stats?.brokerConnected,
    refetchInterval: 5000,
  });

  const { data: orders = [] } = useQuery<any[]>({
    queryKey: ["/api/zerodha/orders"],
    enabled: !!stats?.brokerConnected,
    refetchInterval: 5000,
  });

  const { data: ticks = [] } = useQuery<any[]>({
    queryKey: ["/api/market/ticks"],
    refetchInterval: 5000,
  });

  const { data: signals = [] } = useQuery<StrategySignal[]>({
    queryKey: ["/api/strategies/signals"],
    refetchInterval: 10000,
  });

  const brokerConnected = stats?.brokerConnected;
  const activeStrategies = (strategies as Strategy[]).filter(s => s.isActive);
  const netPositions = positions?.net || [];
  const openPositions = brokerConnected
    ? netPositions.filter((p: any) => p.quantity !== 0)
    : (dbTrades as Trade[]).filter(t => t.status === "open");
  const pendingOrders = brokerConnected
    ? (orders as any[]).filter((o: any) => o.status === "OPEN" || o.status === "TRIGGER PENDING")
    : [];
  const todayPnl = stats?.todayPnl ?? 0;
  const isMarketOpen = (() => {
    const now = new Date();
    const h = now.getHours(), m = now.getMinutes();
    const mins = h * 60 + m;
    const day = now.getDay();
    return day >= 1 && day <= 5 && mins >= 555 && mins <= 930;
  })();

  if (statsLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            Live Trade
          </h1>
          <p className="text-sm text-muted-foreground">Real-time positions, orders and strategy activity</p>
        </div>
        <div className="flex items-center gap-2">
          <Circle className={`w-2.5 h-2.5 fill-current ${isMarketOpen ? "text-emerald-400" : "text-red-400"}`} />
          <span className="text-xs text-muted-foreground font-medium">{isMarketOpen ? "Market Open" : "Market Closed"}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="hover-elevate">
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Active Strategies</p>
            <p className="text-2xl font-bold tabular-nums" data-testid="text-active-strategies-live">{activeStrategies.length}</p>
            <p className="text-xs text-muted-foreground mt-1">of {strategies.length} total</p>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Open Positions</p>
            <p className="text-2xl font-bold tabular-nums" data-testid="text-open-positions-live">{openPositions.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{pendingOrders.length} pending orders</p>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Today's P&L</p>
            <p className={`text-2xl font-bold tabular-nums ${todayPnl >= 0 ? "text-emerald-500" : "text-red-500"}`} data-testid="text-today-pnl">
              {todayPnl >= 0 ? "+" : "−"}{fmt(todayPnl)}
            </p>
            <div className="flex items-center gap-1 mt-1">
              {todayPnl >= 0 ? <ArrowUpRight className="w-3 h-3 text-emerald-500" /> : <ArrowDownRight className="w-3 h-3 text-red-500" />}
              <p className={`text-xs ${todayPnl >= 0 ? "text-emerald-500" : "text-red-500"}`}>Live</p>
            </div>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Broker</p>
            <div className="flex items-center gap-2 mt-1">
              <Circle className={`w-2.5 h-2.5 fill-current ${brokerConnected ? "text-emerald-400" : "text-red-400"}`} />
              <p className="text-sm font-semibold">{brokerConnected ? "Zerodha" : "Not Connected"}</p>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {brokerConnected ? `₹${(stats?.margins?.availableBalance || 0).toLocaleString("en-IN")} available` : "Connect to trade live"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              Live Market
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {ticks.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                <RefreshCw className="w-8 h-8 mx-auto mb-2 opacity-30 animate-spin" />
                Fetching live prices...
              </div>
            ) : (
              ticks.map((tick: any) => {
                const chgPos = (tick.change || 0) >= 0;
                return (
                  <div key={tick.symbol} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50" data-testid={`row-tick-${tick.symbol}`}>
                    <div>
                      <p className="font-semibold text-sm">{tick.symbol}</p>
                      <p className="text-xs text-muted-foreground">{tick.exchange}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold tabular-nums">₹{(tick.ltp || 0).toLocaleString("en-IN")}</p>
                      <div className="flex items-center gap-1 justify-end">
                        {chgPos ? <TrendingUp className="w-3 h-3 text-emerald-500" /> : <TrendingDown className="w-3 h-3 text-red-500" />}
                        <p className={`text-xs font-medium tabular-nums ${chgPos ? "text-emerald-500" : "text-red-500"}`}>
                          {chgPos ? "+" : ""}{(tick.change || 0).toFixed(2)} ({pctFmt(tick.changePct || 0)})
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-primary" />
                Auto-Trading Engine
              </span>
              {signals.length > 0 && signals[0].marketOpen ? (
                <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[10px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse mr-1.5 inline-block" />
                  Market Open
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-[10px]">Market Closed</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activeStrategies.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                <TrendingUp className="w-8 h-8 mx-auto mb-2 opacity-30" />
                No strategies are active. Activate a strategy to start auto-trading.
                <div className="mt-2">
                  <Link href="/strategies">
                    <Button variant="outline" size="sm">Go to Strategies</Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {signals.filter(s => s.isActive).map((s) => (
                  <div key={s.id} className={`p-3 rounded-lg border transition-all ${
                    s.status === "long" ? "bg-emerald-500/5 border-emerald-500/20" :
                    s.status === "short" ? "bg-red-500/5 border-red-500/20" :
                    "bg-muted/30 border-border/50"
                  }`} data-testid={`row-signal-${s.id}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Circle className={`w-2 h-2 fill-current shrink-0 ${
                          s.status === "long" ? "text-emerald-400 animate-pulse" :
                          s.status === "short" ? "text-red-400 animate-pulse" :
                          "text-muted-foreground"
                        }`} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{s.name}</p>
                          <p className="text-xs text-muted-foreground">{s.instrument} · {s.type}</p>
                        </div>
                      </div>
                      <SignalBadge signal={s.signal} status={s.status} />
                    </div>
                    {(s.lastChecked || s.error) && (
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {s.lastChecked && (
                          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                            <Clock className="w-2.5 h-2.5" />
                            Checked {new Date(s.lastChecked).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        )}
                        {s.error && (
                          <span className="flex items-center gap-1 text-[10px] text-red-400">
                            <AlertCircle className="w-2.5 h-2.5" />
                            {s.error}
                          </span>
                        )}
                        {s.lastOrderId && !s.error && (
                          <span className="text-[10px] text-blue-400">Order: {s.lastOrderId}</span>
                        )}
                      </div>
                    )}
                    {(s.status === "long" || s.status === "short") && s.openEntryPrice != null && (
                      <div className="mt-2 grid grid-cols-3 gap-1 text-[10px]">
                        <div className="rounded bg-background/50 px-2 py-1 text-center">
                          <p className="text-muted-foreground">Entry</p>
                          <p className="font-semibold tabular-nums">₹{s.openEntryPrice.toLocaleString("en-IN")}</p>
                        </div>
                        <div className="rounded bg-red-500/10 px-2 py-1 text-center">
                          <p className="text-red-400/70">SL</p>
                          <p className="font-semibold text-red-400 tabular-nums">
                            {s.stopLossPrice != null ? `₹${s.stopLossPrice.toLocaleString("en-IN")}` : "—"}
                          </p>
                        </div>
                        <div className="rounded bg-emerald-500/10 px-2 py-1 text-center">
                          <p className="text-emerald-400/70">TP</p>
                          <p className="font-semibold text-emerald-400 tabular-nums">
                            {s.takeProfitPrice != null ? `₹${s.takeProfitPrice.toLocaleString("en-IN")}` : "—"}
                          </p>
                        </div>
                      </div>
                    )}
                    {s.lastSignalTime && (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        Signal fired at {new Date(s.lastSignalTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            <p className="text-[10px] text-muted-foreground mt-3 text-center">
              Engine runs every minute · NSE hours 9:15 AM – 3:30 PM IST · Paper trades recorded automatically
            </p>
          </CardContent>
        </Card>
      </div>

      <PositionsPanel
        brokerConnected={brokerConnected}
        positions={positions}
        dbTrades={dbTrades as Trade[]}
      />
    </div>
  );
}

function PositionsPanel({ brokerConnected, positions, dbTrades }: {
  brokerConnected: boolean;
  positions: any;
  dbTrades: Trade[];
}) {
  const [showClosed, setShowClosed] = useLocalState(false);
  const net: any[] = positions?.net || [];
  const open = net.filter((p: any) => p.quantity !== 0);
  const closedToday = net.filter((p: any) => p.quantity === 0 && ((p.pnl || 0) !== 0 || (p.realised || 0) !== 0));

  // Zerodha: closed same-day positions carry P&L in `pnl` field (not `realised`)
  const totalUnrealized = open.reduce((s: number, p: any) => s + (p.unrealised ?? p.pnl ?? 0), 0);
  const totalRealized   = closedToday.reduce((s: number, p: any) => s + (p.pnl ?? 0), 0);
  const totalPnl        = totalUnrealized + totalRealized;

  const r2 = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const pColor = (n: number) => n >= 0 ? "text-emerald-500" : "text-red-500";
  const pSign  = (n: number) => n >= 0 ? "+" : "−";

  if (!brokerConnected) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center justify-between">
            <span className="flex items-center gap-2"><Layers className="w-4 h-4 text-primary" />Positions</span>
            <Link href="/brokers">
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                <Plug className="w-3 h-3" /> Connect Broker
              </Button>
            </Link>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {dbTrades.filter(t => t.status === "open").length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
              Connect a broker to see live positions.
            </div>
          ) : (
            <DbPositionsTable trades={dbTrades.filter(t => t.status === "open")} />
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <BarChart3 className="w-3.5 h-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Unrealized P&L</p>
            </div>
            <p className={`text-xl font-bold tabular-nums ${pColor(totalUnrealized)}`} data-testid="text-unrealized-pnl">
              {pSign(totalUnrealized)}₹{r2(Math.abs(totalUnrealized))}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{open.length} open position{open.length !== 1 ? "s" : ""}</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign className="w-3.5 h-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Realized P&L</p>
            </div>
            <p className={`text-xl font-bold tabular-nums ${pColor(totalRealized)}`} data-testid="text-realized-pnl">
              {pSign(totalRealized)}₹{r2(Math.abs(totalRealized))}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{closedToday.length} closed today</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <Zap className="w-3.5 h-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Net Day P&L</p>
            </div>
            <p className={`text-xl font-bold tabular-nums ${pColor(totalPnl)}`} data-testid="text-net-pnl">
              {pSign(totalPnl)}₹{r2(Math.abs(totalPnl))}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Realized + Unrealized</p>
          </CardContent>
        </Card>
      </div>

      {/* Open positions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Circle className="w-2 h-2 fill-emerald-400 text-emerald-400 animate-pulse" />
            Open Positions
            {open.length > 0 && (
              <Badge className="ml-1 bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">{open.length}</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {open.length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground px-4">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
              No open positions at the moment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
                    <th className="text-left py-2.5 px-4 font-medium">Instrument</th>
                    <th className="text-center py-2.5 px-2 font-medium">Exch</th>
                    <th className="text-center py-2.5 px-2 font-medium">Product</th>
                    <th className="text-center py-2.5 px-2 font-medium">Side</th>
                    <th className="text-right py-2.5 px-3 font-medium">Net Qty</th>
                    <th className="text-right py-2.5 px-3 font-medium">Day Qty</th>
                    <th className="text-right py-2.5 px-3 font-medium">O/N Qty</th>
                    <th className="text-right py-2.5 px-3 font-medium">Avg Buy</th>
                    <th className="text-right py-2.5 px-3 font-medium">Avg Sell</th>
                    <th className="text-right py-2.5 px-3 font-medium">LTP</th>
                    <th className="text-right py-2.5 px-3 font-medium">Cur. Value</th>
                    <th className="text-right py-2.5 px-3 font-medium">Unrealized</th>
                    <th className="text-right py-2.5 px-3 font-medium">Realized</th>
                    <th className="text-right py-2.5 px-3 font-medium">Total P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((pos: any, i: number) => {
                    const side = pos.quantity > 0 ? "BUY" : "SELL";
                    const netQty = Math.abs(pos.quantity);
                    const dayQty = Math.abs(pos.day_quantity ?? pos.quantity);
                    const onQty  = Math.abs(pos.overnight_quantity ?? 0);
                    const avgBuy  = pos.buy_price ?? pos.average_price ?? 0;
                    const avgSell = pos.sell_price ?? 0;
                    const ltp     = pos.last_price ?? 0;
                    const value   = pos.value ?? (ltp * netQty * (pos.multiplier ?? 1));
                    const unreal  = pos.unrealised ?? pos.pnl ?? 0;
                    const real    = pos.realised ?? 0;
                    const total   = unreal + real;
                    return (
                      <tr key={i} className={`border-b border-border/30 last:border-0 transition-colors hover:bg-muted/20 ${
                        side === "BUY" ? "border-l-2 border-l-emerald-500/40" : "border-l-2 border-l-red-500/40"
                      }`} data-testid={`row-position-${i}`}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-foreground">{pos.tradingsymbol}</p>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <Badge variant="outline" className="text-[9px] px-1 py-0">{pos.exchange}</Badge>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <Badge variant="secondary" className={`text-[9px] px-1 py-0 ${
                            pos.product === "MIS" ? "bg-blue-500/15 text-blue-400 border-blue-500/20" :
                            pos.product === "NRML" ? "bg-purple-500/15 text-purple-400 border-purple-500/20" :
                            "bg-muted text-muted-foreground"
                          }`}>{pos.product || "—"}</Badge>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <Badge className={`text-[9px] px-1.5 py-0 ${
                            side === "BUY"
                              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                              : "bg-red-500/20 text-red-400 border border-red-500/30"
                          }`}>{side}</Badge>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold">{netQty}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-muted-foreground">{dayQty}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-muted-foreground">{onQty}</td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {avgBuy > 0 ? `₹${r2(avgBuy)}` : "—"}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {avgSell > 0 ? `₹${r2(avgSell)}` : "—"}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium">
                          {ltp > 0 ? `₹${r2(ltp)}` : "—"}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {value !== 0 ? `₹${r2(Math.abs(value))}` : "—"}
                        </td>
                        <td className={`py-3 px-3 text-right tabular-nums font-semibold ${pColor(unreal)}`}>
                          {pSign(unreal)}₹{r2(Math.abs(unreal))}
                        </td>
                        <td className={`py-3 px-3 text-right tabular-nums ${pColor(real)}`}>
                          {pSign(real)}₹{r2(Math.abs(real))}
                        </td>
                        <td className={`py-3 px-3 text-right tabular-nums font-bold ${pColor(total)}`}>
                          {pSign(total)}₹{r2(Math.abs(total))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {open.length > 1 && (
                  <tfoot>
                    <tr className="border-t-2 border-border bg-muted/30">
                      <td colSpan={11} className="py-2.5 px-4 text-xs font-semibold text-muted-foreground">Totals</td>
                      <td className={`py-2.5 px-3 text-right tabular-nums text-xs font-bold ${pColor(totalUnrealized)}`}>
                        {pSign(totalUnrealized)}₹{r2(Math.abs(totalUnrealized))}
                      </td>
                      <td className={`py-2.5 px-3 text-right tabular-nums text-xs font-bold ${pColor(totalRealized)}`}>
                        {pSign(totalRealized)}₹{r2(Math.abs(totalRealized))}
                      </td>
                      <td className={`py-2.5 px-3 text-right tabular-nums text-xs font-bold ${pColor(totalPnl)}`}>
                        {pSign(totalPnl)}₹{r2(Math.abs(totalPnl))}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Closed today */}
      {closedToday.length > 0 && (
        <Card>
          <CardHeader className="pb-3 cursor-pointer" onClick={() => setShowClosed(v => !v)}>
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-muted-foreground" />
                Closed Today
                <Badge variant="secondary" className="text-[10px]">{closedToday.length}</Badge>
              </span>
              {showClosed ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </CardTitle>
          </CardHeader>
          {showClosed && (
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
                      <th className="text-left py-2.5 px-4 font-medium">Instrument</th>
                      <th className="text-center py-2.5 px-2 font-medium">Exch</th>
                      <th className="text-center py-2.5 px-2 font-medium">Product</th>
                      <th className="text-right py-2.5 px-3 font-medium">Buy Qty</th>
                      <th className="text-right py-2.5 px-3 font-medium">Sell Qty</th>
                      <th className="text-right py-2.5 px-3 font-medium">Avg Buy</th>
                      <th className="text-right py-2.5 px-3 font-medium">Avg Sell</th>
                      <th className="text-right py-2.5 px-3 font-medium">Realized P&L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {closedToday.map((pos: any, i: number) => {
                      const real = pos.pnl ?? 0;
                      return (
                        <tr key={i} className="border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors" data-testid={`row-closed-${i}`}>
                          <td className="py-2.5 px-4 font-medium">{pos.tradingsymbol}</td>
                          <td className="py-2.5 px-2 text-center">
                            <Badge variant="outline" className="text-[9px] px-1 py-0">{pos.exchange}</Badge>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <Badge variant="secondary" className="text-[9px] px-1 py-0">{pos.product || "—"}</Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{pos.buy_quantity ?? "—"}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{pos.sell_quantity ?? "—"}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{(pos.buy_price ?? 0) > 0 ? `₹${r2(pos.buy_price)}` : "—"}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{(pos.sell_price ?? 0) > 0 ? `₹${r2(pos.sell_price)}` : "—"}</td>
                          <td className={`py-2.5 px-3 text-right tabular-nums font-bold ${pColor(real)}`}>
                            {pSign(real)}₹{r2(Math.abs(real))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  );
}

function DbPositionsTable({ trades }: { trades: Trade[] }) {
  const r2 = (n: number) => (n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const pColor = (n: number) => n >= 0 ? "text-emerald-500" : "text-red-500";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
            <th className="text-left py-2.5 px-4 font-medium">Instrument</th>
            <th className="text-center py-2.5 px-2 font-medium">Side</th>
            <th className="text-right py-2.5 px-3 font-medium">Qty</th>
            <th className="text-right py-2.5 px-3 font-medium">Entry Price</th>
            <th className="text-right py-2.5 px-3 font-medium">Strategy</th>
            <th className="text-right py-2.5 px-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t: any, i: number) => (
            <tr key={i} className="border-b border-border/30 last:border-0 hover:bg-muted/20" data-testid={`row-dbtrade-${i}`}>
              <td className="py-2.5 px-4 font-medium">{t.instrument}</td>
              <td className="py-2.5 px-2 text-center">
                <Badge className={`text-[9px] px-1.5 ${t.side === "buy" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-red-500/20 text-red-400 border border-red-500/30"}`}>
                  {t.side?.toUpperCase()}
                </Badge>
              </td>
              <td className="py-2.5 px-3 text-right tabular-nums">{t.quantity}</td>
              <td className="py-2.5 px-3 text-right tabular-nums">₹{r2(t.entryPrice)}</td>
              <td className="py-2.5 px-3 text-right text-muted-foreground">{t.strategyName || "—"}</td>
              <td className="py-2.5 px-3 text-right">
                <Badge variant="outline" className="text-[9px] text-emerald-400 border-emerald-500/30">Open</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
