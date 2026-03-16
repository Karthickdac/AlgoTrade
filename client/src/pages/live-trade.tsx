import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Activity, TrendingUp, TrendingDown, Zap, Plug,
  ArrowUpRight, ArrowDownRight, RefreshCw, Circle,
  Bot, Clock, AlertCircle, ChevronDown, ChevronUp,
  BarChart3, DollarSign, Layers, Brain, ShoppingCart,
  Target, AlertTriangle, CheckCircle2, Loader2,
} from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import type { Strategy, Trade } from "@shared/schema";

// ── Helpers ──────────────────────────────────────────────────
function fmt(n: number) {
  return "₹" + Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}
function r2(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

// ── AI Analytics types (mirrors server/analytics.ts) ─────────
interface IndicatorResult {
  name: string;
  value: string;
  raw: number;
  signal: 1 | 0 | -1;
  label: "BUY" | "SELL" | "NEUTRAL";
  description: string;
}
interface AnalyticsResult {
  symbol: string;
  ltp: number;
  timestamp: string;
  aiScore: number;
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
  error?: string;
}

// ── Signal badge ──────────────────────────────────────────────
function IndBadge({ label }: { label: "BUY" | "SELL" | "NEUTRAL" }) {
  if (label === "BUY") return (
    <Badge className="text-[10px] px-2 py-0 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">BUY</Badge>
  );
  if (label === "SELL") return (
    <Badge className="text-[10px] px-2 py-0 bg-red-500/20 text-red-400 border border-red-500/30 shrink-0">SELL</Badge>
  );
  return (
    <Badge className="text-[10px] px-2 py-0 bg-muted/60 text-muted-foreground border border-border/50 shrink-0">NEUTRAL</Badge>
  );
}

function RecommBadge({ rec }: { rec: AnalyticsResult["recommendation"] }) {
  const styles: Record<string, string> = {
    "STRONG BUY":  "bg-emerald-500 text-white border-emerald-500",
    "BUY":         "bg-emerald-500/20 text-emerald-400 border-emerald-500/50",
    "NEUTRAL":     "bg-muted/80 text-muted-foreground border-border",
    "SELL":        "bg-red-500/20 text-red-400 border-red-500/50",
    "STRONG SELL": "bg-red-500 text-white border-red-500",
  };
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-bold border ${styles[rec]}`}>
      {rec}
    </span>
  );
}

// ── AI Score Gauge ─────────────────────────────────────────────
function ScoreGauge({ score }: { score: number }) {
  const pct = (score + 100) / 2; // 0-100 range for progress bar
  const color =
    score >= 60 ? "bg-emerald-500" :
    score >= 25 ? "bg-emerald-400" :
    score <= -60 ? "bg-red-500" :
    score <= -25 ? "bg-red-400" : "bg-yellow-500";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>STRONG SELL −100</span>
        <span className={`font-bold text-base ${score >= 25 ? "text-emerald-400" : score <= -25 ? "text-red-400" : "text-yellow-400"}`}>
          {score > 0 ? "+" : ""}{score}
        </span>
        <span>STRONG BUY +100</span>
      </div>
      <div className="relative h-3 rounded-full bg-muted/40 overflow-hidden">
        <div className="absolute inset-y-0 left-1/2 w-px bg-border z-10" />
        <div
          className={`absolute inset-y-0 left-1/2 ${color} transition-all duration-500`}
          style={{
            width: `${Math.abs(score) / 2}%`,
            ...(score >= 0 ? { left: "50%" } : { right: `${50 - Math.abs(score) / 2}%`, left: `${50 - Math.abs(score) / 2}%` })
          }}
        />
      </div>
    </div>
  );
}

// ── One-click Trade Panel ─────────────────────────────────────
function OneClickTrade({
  analytics, brokerConnected, balance,
}: {
  analytics: AnalyticsResult;
  brokerConnected: boolean;
  balance: number;
}) {
  const { toast } = useToast();
  const trade = analytics.suggestedTrade;
  const isBull = analytics.aiScore > 0;

  const orderMutation = useMutation({
    mutationFn: (payload: any) => apiRequest("POST", "/api/zerodha/orders", payload),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/positions"] });
      toast({ title: "Order placed!", description: `Order ID: ${data?.order_id || "submitted"}` });
    },
    onError: (e: any) => toast({ title: "Order failed", description: e.message, variant: "destructive" }),
  });

  if (!trade || analytics.recommendation === "NEUTRAL") return null;

  return (
    <div className={`p-4 rounded-xl border-2 ${isBull ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/40 bg-red-500/5"}`}>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">AI Suggested Trade</p>
          <p className="text-sm font-bold mt-0.5 font-mono">{trade.tradingsymbol} · {trade.exchange}</p>
          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
            <span>Qty: {trade.quantity} lots</span>
            <span>·</span>
            <span>Product: MIS</span>
            <span>·</span>
            <span>Market Order</span>
          </div>
        </div>
        <div className="flex gap-2">
          {trade.transaction_type === "BUY" ? (
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-10 px-6"
              onClick={() => orderMutation.mutate(trade)}
              disabled={!brokerConnected || orderMutation.isPending}
              data-testid="button-oneclick-buy"
            >
              {orderMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <TrendingUp className="w-4 h-4 mr-1" />}
              BUY NOW
            </Button>
          ) : (
            <Button
              className="bg-red-600 hover:bg-red-700 text-white font-bold h-10 px-6"
              onClick={() => orderMutation.mutate(trade)}
              disabled={!brokerConnected || orderMutation.isPending}
              data-testid="button-oneclick-sell"
            >
              {orderMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <TrendingDown className="w-4 h-4 mr-1" />}
              SELL NOW
            </Button>
          )}
        </div>
      </div>
      {!brokerConnected && (
        <p className="text-[11px] text-muted-foreground mt-2">
          <Link href="/brokers" className="underline text-primary">Connect Zerodha</Link> to enable one-click trading.
        </p>
      )}
    </div>
  );
}

// ── Analytics Panel for a single symbol ─────────────────────
function AnalyticsPanel({ analytics, brokerConnected, balance }: {
  analytics: AnalyticsResult;
  brokerConnected: boolean;
  balance: number;
}) {
  const [showAll, setShowAll] = useState(false);
  const visibleInds = showAll ? analytics.indicators : analytics.indicators.slice(0, 8);

  if (analytics.error) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground text-sm gap-2">
        <AlertCircle className="w-5 h-5" />
        {analytics.error}
      </div>
    );
  }

  const isBull = analytics.aiScore >= 25;
  const isBear = analytics.aiScore <= -25;

  return (
    <div className="space-y-5">
      {/* Score + Recommendation */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-center">
        <div className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <RecommBadge rec={analytics.recommendation} />
            <span className="text-sm text-muted-foreground">
              as of {new Date(analytics.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          </div>
          <ScoreGauge score={analytics.aiScore} />
          <div className="flex items-center gap-4 text-sm">
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4" /> {analytics.buySignals} Buy
            </span>
            <span className="flex items-center gap-1.5 text-red-400 font-medium">
              <AlertTriangle className="w-4 h-4" /> {analytics.sellSignals} Sell
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Circle className="w-3 h-3" /> {analytics.neutralSignals} Neutral
            </span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <p className="text-2xl font-bold tabular-nums">₹{r2(analytics.ltp)}</p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>EMA9 {analytics.trend.ema9.toFixed(0)}</span>
            <span>·</span>
            <span>EMA50 {analytics.trend.ema50.toFixed(0)}</span>
            <span>·</span>
            <span>ATR {analytics.trend.atr.toFixed(1)}</span>
          </div>
          <p className="text-xs text-muted-foreground">VWAP ₹{analytics.trend.vwap.toFixed(0)}</p>
        </div>
      </div>

      {/* One-click Trade */}
      <OneClickTrade analytics={analytics} brokerConnected={brokerConnected} balance={balance} />

      {/* Indicator grid */}
      <div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {visibleInds.map((ind) => (
            <div
              key={ind.name}
              className={`flex items-start justify-between gap-2 p-3 rounded-lg border transition-colors ${
                ind.signal === 1 ? "bg-emerald-500/5 border-emerald-500/20" :
                ind.signal === -1 ? "bg-red-500/5 border-red-500/20" :
                "bg-muted/20 border-border/40"
              }`}
              data-testid={`row-indicator-${ind.name.replace(/\s+/g, "-")}`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground">{ind.name}</p>
                <p className="text-xs font-mono font-bold mt-0.5 tabular-nums">{ind.value}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{ind.description}</p>
              </div>
              <IndBadge label={ind.label} />
            </div>
          ))}
        </div>
        {analytics.indicators.length > 8 && (
          <Button
            variant="ghost" size="sm" className="w-full mt-2 text-xs text-muted-foreground h-7"
            onClick={() => setShowAll(v => !v)}
          >
            {showAll ? <><ChevronUp className="w-3.5 h-3.5 mr-1" />Show less</> : <><ChevronDown className="w-3.5 h-3.5 mr-1" />Show {analytics.indicators.length - 8} more indicators</>}
          </Button>
        )}
      </div>
    </div>
  );
}

// ── Positions sub-components ────────────────────────────────
function SignalStatusBadge({ signal, status }: { signal: number; status: string }) {
  if (status === "long") return <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px]">▲ LONG</Badge>;
  if (status === "short") return <Badge className="bg-red-500/20 text-red-400 border border-red-500/30 text-[10px]">▼ SHORT</Badge>;
  if (status === "waiting") return <Badge variant="secondary" className="text-[10px]">⏳ Waiting</Badge>;
  return <Badge variant="outline" className="text-[10px] text-muted-foreground">● Idle</Badge>;
}

function DbPositionsTable({ trades }: { trades: Trade[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
            <th className="text-left py-2 px-4 font-medium">Symbol</th>
            <th className="text-center py-2 px-2 font-medium">Side</th>
            <th className="text-right py-2 px-3 font-medium">Qty</th>
            <th className="text-right py-2 px-3 font-medium">Entry</th>
            <th className="text-right py-2 px-3 font-medium">SL</th>
            <th className="text-right py-2 px-3 font-medium">TP</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t, idx) => (
            <tr key={t.id} className="border-b border-border/30 last:border-0" data-testid={`row-db-position-${idx}`}>
              <td className="py-2 px-4 font-medium">{t.symbol}</td>
              <td className="py-2 px-2 text-center">
                <Badge className={`text-[9px] ${t.side === "BUY" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30"}`}>
                  {t.side}
                </Badge>
              </td>
              <td className="py-2 px-3 text-right tabular-nums">{t.quantity}</td>
              <td className="py-2 px-3 text-right tabular-nums">₹{r2(t.entryPrice ?? 0)}</td>
              <td className="py-2 px-3 text-right tabular-nums text-red-400">{t.stopLoss ? `₹${r2(t.stopLoss)}` : "—"}</td>
              <td className="py-2 px-3 text-right tabular-nums text-emerald-400">{t.takeProfit ? `₹${r2(t.takeProfit)}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PositionsPanel({ brokerConnected, positions, dbTrades }: {
  brokerConnected: boolean;
  positions: any;
  dbTrades: Trade[];
}) {
  const [showClosed, setShowClosed] = useState(false);
  const net: any[] = positions?.net || [];
  const open = net.filter((p: any) => p.quantity !== 0);
  const closedToday = net.filter((p: any) => p.quantity === 0 && ((p.pnl || 0) !== 0 || (p.realised || 0) !== 0));

  const totalUnrealized = open.reduce((s: number, p: any) => s + (p.unrealised ?? p.pnl ?? 0), 0);
  const totalRealized   = closedToday.reduce((s: number, p: any) => s + (p.pnl ?? 0), 0);
  const totalPnl        = totalUnrealized + totalRealized;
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
      <div className="grid grid-cols-3 gap-3">
        <Card className="hover-elevate"><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><BarChart3 className="w-3.5 h-3.5 text-muted-foreground" /><p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Unrealized</p></div>
          <p className={`text-xl font-bold tabular-nums ${pColor(totalUnrealized)}`} data-testid="text-unrealized-pnl">{pSign(totalUnrealized)}₹{r2(Math.abs(totalUnrealized))}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">{open.length} open</p>
        </CardContent></Card>
        <Card className="hover-elevate"><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><DollarSign className="w-3.5 h-3.5 text-muted-foreground" /><p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Realized</p></div>
          <p className={`text-xl font-bold tabular-nums ${pColor(totalRealized)}`} data-testid="text-realized-pnl">{pSign(totalRealized)}₹{r2(Math.abs(totalRealized))}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">{closedToday.length} closed</p>
        </CardContent></Card>
        <Card className="hover-elevate"><CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1"><Zap className="w-3.5 h-3.5 text-muted-foreground" /><p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Net Day P&L</p></div>
          <p className={`text-xl font-bold tabular-nums ${pColor(totalPnl)}`} data-testid="text-net-pnl">{pSign(totalPnl)}₹{r2(Math.abs(totalPnl))}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Realized + Unrealized</p>
        </CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Circle className="w-2 h-2 fill-emerald-400 text-emerald-400 animate-pulse" />
            Open Positions
            {open.length > 0 && <Badge className="ml-1 bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">{open.length}</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {open.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground px-4">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />No open positions.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
                    <th className="text-left py-2.5 px-4 font-medium">Instrument</th>
                    <th className="text-center py-2.5 px-2 font-medium">Exch</th>
                    <th className="text-center py-2.5 px-2 font-medium">Prod</th>
                    <th className="text-center py-2.5 px-2 font-medium">Side</th>
                    <th className="text-right py-2.5 px-3 font-medium">Qty</th>
                    <th className="text-right py-2.5 px-3 font-medium">Avg Buy</th>
                    <th className="text-right py-2.5 px-3 font-medium">LTP</th>
                    <th className="text-right py-2.5 px-3 font-medium">Unrealized</th>
                    <th className="text-right py-2.5 px-3 font-medium">Total P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((pos: any, idx: number) => {
                    const side = pos.quantity > 0 ? "BUY" : "SELL";
                    const unreal = pos.unrealised ?? pos.pnl ?? 0;
                    const real   = pos.realised ?? 0;
                    return (
                      <tr key={idx} className={`border-b border-border/30 last:border-0 hover:bg-muted/20 ${
                        side === "BUY" ? "border-l-2 border-l-emerald-500/40" : "border-l-2 border-l-red-500/40"
                      }`} data-testid={`row-position-${idx}`}>
                        <td className="py-3 px-4 font-semibold">{pos.tradingsymbol}</td>
                        <td className="py-3 px-2 text-center"><Badge variant="outline" className="text-[9px] px-1">{pos.exchange}</Badge></td>
                        <td className="py-3 px-2 text-center"><Badge variant="secondary" className="text-[9px] px-1">{pos.product}</Badge></td>
                        <td className="py-3 px-2 text-center">
                          <Badge className={`text-[9px] px-1.5 ${side === "BUY" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30"}`}>{side}</Badge>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">{Math.abs(pos.quantity)}</td>
                        <td className="py-3 px-3 text-right tabular-nums">₹{r2(pos.buy_price ?? pos.average_price ?? 0)}</td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold">₹{r2(pos.last_price ?? 0)}</td>
                        <td className={`py-3 px-3 text-right tabular-nums font-semibold ${pColor(unreal)}`}>{pSign(unreal)}₹{r2(Math.abs(unreal))}</td>
                        <td className={`py-3 px-3 text-right tabular-nums font-bold ${pColor(unreal + real)}`}>{pSign(unreal + real)}₹{r2(Math.abs(unreal + real))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {closedToday.length > 0 && (
        <Card>
          <CardHeader className="pb-3 cursor-pointer" onClick={() => setShowClosed(v => !v)}>
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">Closed Today <Badge className="ml-1 bg-muted text-muted-foreground text-[10px]">{closedToday.length}</Badge></span>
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
                      <th className="text-center py-2.5 px-2 font-medium">Prod</th>
                      <th className="text-right py-2.5 px-3 font-medium">Avg Buy</th>
                      <th className="text-right py-2.5 px-3 font-medium">Avg Sell</th>
                      <th className="text-right py-2.5 px-3 font-medium">P&L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {closedToday.map((pos: any, idx: number) => {
                      const pnl = pos.pnl ?? 0;
                      return (
                        <tr key={idx} className="border-b border-border/30 last:border-0 hover:bg-muted/20" data-testid={`row-closed-${idx}`}>
                          <td className="py-2.5 px-4 font-medium">{pos.tradingsymbol}</td>
                          <td className="py-2.5 px-2 text-center"><Badge variant="secondary" className="text-[9px] px-1">{pos.product}</Badge></td>
                          <td className="py-2.5 px-3 text-right tabular-nums">₹{r2(pos.buy_price ?? pos.average_price ?? 0)}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">₹{r2(pos.sell_price ?? 0)}</td>
                          <td className={`py-2.5 px-3 text-right tabular-nums font-bold ${pColor(pnl)}`}>{pSign(pnl)}₹{r2(Math.abs(pnl))}</td>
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

// ── Main Page ─────────────────────────────────────────────────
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
  const { data: analyticsData = [], isLoading: analyticsLoading, refetch: refetchAnalytics } = useQuery<AnalyticsResult[]>({
    queryKey: ["/api/analytics/signals"],
    refetchInterval: 120_000,
    staleTime: 60_000,
  });
  const { data: ticks = [] } = useQuery<any[]>({
    queryKey: ["/api/market/ticks"],
    refetchInterval: 5000,
  });
  const { data: signals = [] } = useQuery<any[]>({
    queryKey: ["/api/strategies/signals"],
    refetchInterval: 10000,
  });

  const brokerConnected = stats?.brokerConnected;
  const balance = stats?.margins?.availableBalance ?? 0;
  const activeStrategies = (strategies as Strategy[]).filter(s => s.isActive);
  const todayPnl = stats?.todayPnl ?? 0;
  const isMarketOpen = (() => {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    return now.getDay() >= 1 && now.getDay() <= 5 && mins >= 555 && mins <= 930;
  })();

  if (statsLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            Live Trade
          </h1>
          <p className="text-sm text-muted-foreground">AI-powered analytics, real-time signals, one-click execution</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Circle className={`w-2.5 h-2.5 fill-current ${isMarketOpen ? "text-emerald-400" : "text-red-400"}`} />
            <span className="text-xs text-muted-foreground font-medium">{isMarketOpen ? "Market Open" : "Market Closed"}</span>
          </div>
          {brokerConnected && (
            <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
              Zerodha · ₹{balance.toLocaleString("en-IN")} free
            </Badge>
          )}
        </div>
      </div>

      {/* KPI cards */}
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
            <p className="text-2xl font-bold tabular-nums" data-testid="text-open-positions-live">
              {brokerConnected ? (positions?.net || []).filter((p: any) => p.quantity !== 0).length : (dbTrades as Trade[]).filter(t => t.status === "open").length}
            </p>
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
              {brokerConnected ? `₹${balance.toLocaleString("en-IN")} available` : "Connect to trade live"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Live Market Ticker */}
      {ticks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {ticks.map((tick: any) => {
            const up = (tick.change || 0) >= 0;
            return (
              <div key={tick.symbol} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/30 border border-border/40 text-xs" data-testid={`row-tick-${tick.symbol}`}>
                <span className="font-semibold">{tick.symbol}</span>
                <span className="font-bold tabular-nums">₹{(tick.ltp || 0).toLocaleString("en-IN")}</span>
                <span className={`flex items-center gap-0.5 font-medium ${up ? "text-emerald-500" : "text-red-500"}`}>
                  {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {up ? "+" : ""}{(tick.changePct || 0).toFixed(2)}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* ── AI ANALYTICS ─────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-primary" />
              AI Analytics Engine
              <Badge variant="outline" className="text-[10px]">13 Indicators</Badge>
            </span>
            <Button
              variant="ghost" size="icon" className="h-7 w-7"
              onClick={() => refetchAnalytics()}
              disabled={analyticsLoading}
              data-testid="button-refresh-analytics"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${analyticsLoading ? "animate-spin" : ""}`} />
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {analyticsLoading ? (
            <div className="flex items-center justify-center py-16 gap-3 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-sm">Running 13 indicators across NIFTY 50 &amp; NIFTY BANK...</span>
            </div>
          ) : analyticsData.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              <Brain className="w-10 h-10 mx-auto mb-3 opacity-20" />
              <p>No analytics data available.</p>
            </div>
          ) : (
            <Tabs defaultValue={analyticsData[0]?.symbol ?? "NIFTY 50"}>
              <TabsList className="mb-4">
                {analyticsData.map(a => (
                  <TabsTrigger key={a.symbol} value={a.symbol} data-testid={`tab-analytics-${a.symbol}`}>
                    <span className="flex items-center gap-2">
                      {a.symbol}
                      {!a.error && a.recommendation && (
                        <span className={`w-2 h-2 rounded-full ${
                          a.recommendation.includes("BUY") ? "bg-emerald-400" :
                          a.recommendation.includes("SELL") ? "bg-red-400" : "bg-yellow-400"
                        }`} />
                      )}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
              {analyticsData.map(a => (
                <TabsContent key={a.symbol} value={a.symbol}>
                  <AnalyticsPanel analytics={a} brokerConnected={!!brokerConnected} balance={balance} />
                </TabsContent>
              ))}
            </Tabs>
          )}
          <p className="text-[10px] text-muted-foreground mt-4 text-center">
            RSI · MACD · EMA Crossover · Bollinger Bands · Supertrend · VWAP · Stochastic · ADX · CCI · Williams %R · OBV · ATR &nbsp;·&nbsp; Refreshes every 2 min
          </p>
        </CardContent>
      </Card>

      {/* Auto-Trading Engine (strategy signals) */}
      {activeStrategies.length > 0 && (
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
                  Live
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-[10px]">Market Closed</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {signals.filter((s: any) => s.isActive).map((s: any) => (
                <div key={s.id} className={`p-3 rounded-lg border transition-all ${
                  s.status === "long" ? "bg-emerald-500/5 border-emerald-500/20" :
                  s.status === "short" ? "bg-red-500/5 border-red-500/20" :
                  "bg-muted/30 border-border/50"
                }`} data-testid={`row-signal-${s.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Circle className={`w-2 h-2 fill-current shrink-0 ${
                        s.status === "long" ? "text-emerald-400 animate-pulse" :
                        s.status === "short" ? "text-red-400 animate-pulse" : "text-muted-foreground"
                      }`} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.instrument} · {s.type}</p>
                      </div>
                    </div>
                    <SignalStatusBadge signal={s.signal} status={s.status} />
                  </div>
                  {(s.status === "long" || s.status === "short") && s.openEntryPrice != null && (
                    <div className="mt-2 grid grid-cols-3 gap-1 text-[10px]">
                      <div className="rounded bg-background/50 px-2 py-1 text-center">
                        <p className="text-muted-foreground">Entry</p>
                        <p className="font-semibold tabular-nums">₹{s.openEntryPrice.toLocaleString("en-IN")}</p>
                      </div>
                      <div className="rounded bg-red-500/10 px-2 py-1 text-center">
                        <p className="text-red-400/70">SL</p>
                        <p className="font-semibold text-red-400 tabular-nums">{s.stopLossPrice != null ? `₹${s.stopLossPrice.toLocaleString("en-IN")}` : "—"}</p>
                      </div>
                      <div className="rounded bg-emerald-500/10 px-2 py-1 text-center">
                        <p className="text-emerald-400/70">TP</p>
                        <p className="font-semibold text-emerald-400 tabular-nums">{s.takeProfitPrice != null ? `₹${s.takeProfitPrice.toLocaleString("en-IN")}` : "—"}</p>
                      </div>
                    </div>
                  )}
                  {s.lastChecked && (
                    <p className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Clock className="w-2.5 h-2.5" />
                      Checked {new Date(s.lastChecked).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                      {s.error && <span className="text-red-400 ml-2">⚠ {s.error}</span>}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground mt-3 text-center">
              Engine runs every minute · NSE hours 9:15 AM – 3:30 PM IST
            </p>
          </CardContent>
        </Card>
      )}

      {/* Positions */}
      <PositionsPanel
        brokerConnected={brokerConnected}
        positions={positions}
        dbTrades={dbTrades as Trade[]}
      />
    </div>
  );
}
