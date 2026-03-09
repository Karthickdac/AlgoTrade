import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Activity, TrendingUp, TrendingDown, Zap, Plug,
  ArrowUpRight, ArrowDownRight, RefreshCw, Circle,
} from "lucide-react";
import { Link } from "wouter";
import type { Strategy, Trade } from "@shared/schema";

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
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              Running Strategies
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activeStrategies.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                <TrendingUp className="w-8 h-8 mx-auto mb-2 opacity-30" />
                No strategies are active.
                <div className="mt-2">
                  <Link href="/strategies">
                    <Button variant="outline" size="sm">Go to Strategies</Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {activeStrategies.map((s: Strategy) => (
                  <div key={s.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50" data-testid={`row-strategy-live-${s.id}`}>
                    <div className="flex items-center gap-2">
                      <Circle className="w-2 h-2 fill-emerald-400 text-emerald-400 animate-pulse" />
                      <div>
                        <p className="text-sm font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.instrument} · {s.type}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-sm font-semibold tabular-nums ${(s.totalPnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                        {(s.totalPnl || 0) >= 0 ? "+" : ""}₹{Math.abs(s.totalPnl || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                      </p>
                      <p className="text-xs text-muted-foreground">{s.totalTrades || 0} trades · {(s.winRate || 0).toFixed(1)}% WR</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              Open Positions
            </span>
            {!brokerConnected && (
              <Link href="/brokers">
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                  <Plug className="w-3 h-3" /> Connect Broker
                </Button>
              </Link>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {openPositions.length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
              {brokerConnected ? "No open positions at the moment." : "Connect broker to see live positions. Showing DB trades below."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left py-2 px-3">Instrument</th>
                    <th className="text-left py-2 px-3">Side</th>
                    <th className="text-right py-2 px-3">Qty</th>
                    <th className="text-right py-2 px-3">Entry Price</th>
                    <th className="text-right py-2 px-3">LTP / Exit</th>
                    <th className="text-right py-2 px-3">P&L</th>
                    <th className="text-left py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {openPositions.map((pos: any, i: number) => {
                    const isBroker = brokerConnected;
                    const instrument = isBroker ? pos.tradingsymbol : pos.instrument;
                    const side = isBroker ? (pos.quantity > 0 ? "BUY" : "SELL") : pos.side?.toUpperCase();
                    const qty = isBroker ? Math.abs(pos.quantity) : pos.quantity;
                    const entry = isBroker ? pos.average_price : pos.entryPrice;
                    const ltp = isBroker ? pos.last_price : pos.exitPrice;
                    const pnl = isBroker ? (pos.pnl || 0) : (pos.pnl || 0);
                    const pnlPos = pnl >= 0;
                    return (
                      <tr key={i} className="border-b border-border/40 last:border-0 hover:bg-muted/20 transition-colors" data-testid={`row-position-${i}`}>
                        <td className="py-2.5 px-3 font-medium">{instrument}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={side === "BUY" ? "default" : "secondary"} className="text-[10px] px-1.5">
                            {side}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{qty}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">₹{(entry || 0).toLocaleString("en-IN")}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{ltp ? "₹" + ltp.toLocaleString("en-IN") : "—"}</td>
                        <td className={`py-2.5 px-3 text-right tabular-nums font-semibold ${pnlPos ? "text-emerald-500" : "text-red-500"}`}>
                          {pnlPos ? "+" : "−"}{fmt(pnl)}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant="outline" className="text-[10px] px-1.5 text-emerald-400 border-emerald-500/30">Open</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
