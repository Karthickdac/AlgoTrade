import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Activity, TrendingUp, TrendingDown, Zap, Plug,
  ArrowUpRight, ArrowDownRight, RefreshCw, Circle,
  Bot, Clock, AlertCircle, ChevronDown, ChevronUp,
  BarChart3, DollarSign, Layers, Brain, ShoppingCart,
  Target, AlertTriangle, CheckCircle2, Loader2,
  Flame, Shield, Scale, Lock, X,
} from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import type { Strategy, Trade } from "@shared/schema";

// ── Types ─────────────────────────────────────────────────────
interface IndicatorResult { name: string; value: string; raw: number; signal: 1 | 0 | -1; label: "BUY" | "SELL" | "NEUTRAL"; description: string; }
interface OptionLeg {
  tradingsymbol: string; exchange: string; strike: number; optionType: "CE" | "PE";
  expiryType: string; expiry: string; daysToExpiry: number;
  premium: number; delta: number; theta: number; gamma: number; vega: number; iv: number;
  transaction_type: "BUY" | "SELL"; quantity: number; lotSize: number;
}
interface OptionsStrategy {
  id: string; name: string; emoji: string;
  bias: "BULLISH" | "BEARISH" | "NEUTRAL" | "VOLATILE";
  riskType: "LIMITED" | "UNLIMITED";
  legs: OptionLeg[];
  netPremium: number; maxRisk: number; maxProfit: number | null;
  breakevenPoints: number[]; rationale: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  conditions: string[];
}
interface StrategySignal {
  id: string; name: string; type: string;
  signal: "BULLISH" | "BEARISH" | "NEUTRAL";
  strength: "STRONG" | "MODERATE" | "WEAK";
  entryConditions: { condition: string; met: boolean }[];
  entry: number | null; stopLoss: number | null; target: number | null;
  rr: string; reasoning: string;
}
interface AnalyticsResult {
  symbol: string; ltp: number; hv: number; timestamp: string;
  aiScore: number;
  recommendation: "STRONG BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG SELL";
  buySignals: number; sellSignals: number; neutralSignals: number;
  indicators: IndicatorResult[];
  trend: { ema9: number; ema21: number; ema50: number; atr: number; vwap: number };
  optionsStrategies: OptionsStrategy[];
  strategySignals: StrategySignal[];
  error?: string;
}

// ── Formatting ────────────────────────────────────────────────
function fmt(n: number) { return "₹" + Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 }); }
function r2(n: number)  { return n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 }); }

// ── Signal badges ─────────────────────────────────────────────
function IndBadge({ label }: { label: "BUY" | "SELL" | "NEUTRAL" }) {
  if (label === "BUY")  return <Badge className="text-[10px] px-2 py-0 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">BUY</Badge>;
  if (label === "SELL") return <Badge className="text-[10px] px-2 py-0 bg-red-500/20 text-red-400 border border-red-500/30 shrink-0">SELL</Badge>;
  return <Badge className="text-[10px] px-2 py-0 bg-muted/60 text-muted-foreground border border-border/50 shrink-0">NEUTRAL</Badge>;
}

function StratSignalBadge({ signal, strength }: { signal: string; strength: string }) {
  const color = signal === "BULLISH" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" :
                signal === "BEARISH" ? "bg-red-500/20 text-red-400 border-red-500/30" :
                "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
  return (
    <div className="flex items-center gap-1.5">
      <Badge className={`text-[10px] px-2 py-0 border ${color}`}>{signal}</Badge>
      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${strength === "STRONG" ? "border-foreground/30 text-foreground" : "text-muted-foreground"}`}>{strength}</Badge>
    </div>
  );
}

function BiasBadge({ bias }: { bias: string }) {
  const map: Record<string, string> = {
    BULLISH: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    BEARISH: "bg-red-500/20 text-red-400 border-red-500/30",
    NEUTRAL: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    VOLATILE: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  };
  return <Badge className={`text-[10px] px-2 py-0 border ${map[bias] ?? ""}`}>{bias}</Badge>;
}

function ConfBadge({ confidence }: { confidence: string }) {
  return <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${confidence === "HIGH" ? "border-emerald-500/40 text-emerald-400" : confidence === "LOW" ? "border-red-500/40 text-red-400" : "text-muted-foreground"}`}>{confidence}</Badge>;
}

function RecommBadge({ rec }: { rec: AnalyticsResult["recommendation"] }) {
  const s: Record<string, string> = {
    "STRONG BUY": "bg-emerald-500 text-white border-emerald-500",
    "BUY": "bg-emerald-500/20 text-emerald-400 border-emerald-500/50",
    "NEUTRAL": "bg-muted/80 text-muted-foreground border-border",
    "SELL": "bg-red-500/20 text-red-400 border-red-500/50",
    "STRONG SELL": "bg-red-500 text-white border-red-500",
  };
  return <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-bold border ${s[rec]}`}>{rec}</span>;
}

function ScoreGauge({ score }: { score: number }) {
  const color = score >= 60 ? "bg-emerald-500" : score >= 25 ? "bg-emerald-400" : score <= -60 ? "bg-red-500" : score <= -25 ? "bg-red-400" : "bg-yellow-500";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>STRONG SELL −100</span>
        <span className={`font-bold text-base ${score >= 25 ? "text-emerald-400" : score <= -25 ? "text-red-400" : "text-yellow-400"}`}>{score > 0 ? "+" : ""}{score}</span>
        <span>STRONG BUY +100</span>
      </div>
      <div className="relative h-3 rounded-full bg-muted/40 overflow-hidden">
        <div className="absolute inset-y-0 left-1/2 w-px bg-border z-10" />
        {score !== 0 && (
          <div className={`absolute inset-y-0 ${color} transition-all duration-500`}
            style={score >= 0
              ? { left: "50%", width: `${score / 2}%` }
              : { right: `${50 + score / 2}%`, left: `${50 + score / 2}%`, width: `${Math.abs(score) / 2}%` }}
          />
        )}
      </div>
    </div>
  );
}

// ── Options Strategy Card ─────────────────────────────────────
function OptionsStrategyCard({ strategy, brokerConnected }: { strategy: OptionsStrategy; brokerConnected: boolean }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);

  const orderMutation = useMutation({
    mutationFn: (leg: OptionLeg) => apiRequest("POST", "/api/zerodha/orders", {
      tradingsymbol: leg.tradingsymbol,
      exchange: leg.exchange,
      transaction_type: leg.transaction_type,
      order_type: "MARKET",
      product: "MIS",
      quantity: leg.quantity,
    }),
    onSuccess: (data: any, leg: OptionLeg) => {
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/positions"] });
      toast({ title: `Order placed — ${leg.tradingsymbol}`, description: `ID: ${data?.order_id || "submitted"}` });
    },
    onError: (e: any) => toast({ title: "Order failed", description: e.message, variant: "destructive" }),
  });

  const isSingle = strategy.legs.length === 1;
  const leg0 = strategy.legs[0];
  const netCost = strategy.netPremium > 0;

  return (
    <div className={`rounded-xl border transition-all ${
      strategy.bias === "BULLISH" ? "border-emerald-500/30 bg-emerald-500/5" :
      strategy.bias === "BEARISH" ? "border-red-500/30 bg-red-500/5" :
      strategy.bias === "VOLATILE" ? "border-purple-500/30 bg-purple-500/5" :
      "border-blue-500/30 bg-blue-500/5"
    }`} data-testid={`card-strategy-${strategy.id}`}>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="text-lg">{strategy.emoji}</span>
            <span className="font-bold text-sm">{strategy.name}</span>
            <BiasBadge bias={strategy.bias} />
            <ConfBadge confidence={strategy.confidence} />
            {strategy.riskType === "UNLIMITED" && (
              <Badge className="text-[10px] bg-orange-500/20 text-orange-400 border-orange-500/30 border px-1.5 py-0">⚠ Unlimited Risk</Badge>
            )}
          </div>
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setOpen(v => !v)}>
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </Button>
        </div>

        {/* Key metrics row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
          <div className="rounded-lg bg-background/60 p-2 text-center">
            <p className="text-[10px] text-muted-foreground">Net Premium</p>
            <p className={`text-xs font-bold ${netCost ? "text-red-400" : "text-emerald-400"}`}>
              {netCost ? "Pay" : "Receive"} ₹{Math.abs(strategy.netPremium).toFixed(0)}/share
            </p>
          </div>
          <div className="rounded-lg bg-background/60 p-2 text-center">
            <p className="text-[10px] text-muted-foreground">Max Risk</p>
            <p className="text-xs font-bold text-red-400">
              {strategy.riskType === "UNLIMITED" ? "∞" : `₹${strategy.maxRisk.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
            </p>
          </div>
          <div className="rounded-lg bg-background/60 p-2 text-center">
            <p className="text-[10px] text-muted-foreground">Max Profit</p>
            <p className="text-xs font-bold text-emerald-400">
              {strategy.maxProfit == null ? "Unlimited ∞" : `₹${strategy.maxProfit.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
            </p>
          </div>
          <div className="rounded-lg bg-background/60 p-2 text-center">
            <p className="text-[10px] text-muted-foreground">Break-even</p>
            <p className="text-xs font-bold">{strategy.breakevenPoints.map(b => `₹${b.toFixed(0)}`).join(" / ")}</p>
          </div>
        </div>

        {/* Rationale */}
        <p className="text-xs text-muted-foreground mt-2.5 leading-relaxed">{strategy.rationale}</p>

        {/* Conditions */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {strategy.conditions.map((c, ci) => (
            <span key={ci} className="text-[10px] px-2 py-0.5 rounded-full bg-muted/40 border border-border/40 text-muted-foreground">{c}</span>
          ))}
        </div>

        {/* Expanded legs */}
        {open && (
          <div className="mt-4 space-y-2">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Option Legs</p>
            {strategy.legs.map((leg, li) => (
              <div key={li} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-background/70 border border-border/50">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono font-bold truncate">{leg.tradingsymbol}</p>
                  <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground flex-wrap">
                    <Badge className={`text-[9px] px-1 py-0 ${leg.transaction_type === "BUY" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30 border" : "bg-red-500/20 text-red-400 border-red-500/30 border"}`}>{leg.transaction_type}</Badge>
                    <span>{leg.optionType} · {leg.expiry} ({leg.daysToExpiry}d)</span>
                    <span>Qty: {leg.quantity}</span>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <p className="text-sm font-bold">₹{leg.premium.toFixed(1)}</p>
                  <div className="flex gap-2 text-[10px] text-muted-foreground">
                    <span>Δ {leg.delta.toFixed(2)}</span>
                    <span>Θ {leg.theta.toFixed(1)}/d</span>
                    <span>IV {leg.iv.toFixed(0)}%</span>
                  </div>
                </div>
              </div>
            ))}

            {/* Execute buttons */}
            <div className="flex gap-2 mt-3">
              {isSingle ? (
                <Button
                  className={`flex-1 h-9 text-xs font-bold ${leg0.transaction_type === "BUY" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-red-600 hover:bg-red-700 text-white"}`}
                  onClick={() => orderMutation.mutate(leg0)}
                  disabled={!brokerConnected || orderMutation.isPending}
                  data-testid={`button-execute-${strategy.id}`}
                >
                  {orderMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <ShoppingCart className="w-3.5 h-3.5 mr-1.5" />}
                  {leg0.transaction_type} {leg0.tradingsymbol}
                </Button>
              ) : (
                <div className="flex-1 space-y-1.5">
                  {strategy.legs.map((leg, li) => (
                    <Button key={li} size="sm"
                      className={`w-full h-8 text-[11px] ${leg.transaction_type === "BUY" ? "bg-emerald-600/80 hover:bg-emerald-700 text-white" : "bg-red-600/80 hover:bg-red-700 text-white"}`}
                      onClick={() => orderMutation.mutate(leg)}
                      disabled={!brokerConnected || orderMutation.isPending}
                      data-testid={`button-leg-${strategy.id}-${li}`}
                    >
                      {leg.transaction_type} {leg.tradingsymbol} @ ₹{leg.premium.toFixed(0)} (Qty {leg.quantity})
                    </Button>
                  ))}
                </div>
              )}
            </div>
            {!brokerConnected && (
              <p className="text-[10px] text-muted-foreground text-center">
                <Link href="/brokers" className="underline text-primary">Connect Zerodha</Link> to place orders
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Strategy Signal Card ──────────────────────────────────────
function StrategySignalCard({ sig }: { sig: StrategySignal }) {
  const [open, setOpen] = useState(false);
  const color = sig.signal === "BULLISH" ? "border-emerald-500/25 bg-emerald-500/5" :
                sig.signal === "BEARISH" ? "border-red-500/25 bg-red-500/5" : "border-border/50 bg-muted/20";

  return (
    <div className={`rounded-xl border transition-all ${color}`} data-testid={`card-strat-${sig.id}`}>
      <div className="p-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold">{sig.name}</span>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0">{sig.type}</Badge>
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <StratSignalBadge signal={sig.signal} strength={sig.strength} />
            </div>
          </div>
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setOpen(v => !v)}>
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </Button>
        </div>

        {/* Key levels */}
        {sig.signal !== "NEUTRAL" && sig.entry != null && (
          <div className="grid grid-cols-3 gap-1.5 mt-2.5">
            <div className="rounded bg-background/60 px-2 py-1.5 text-center">
              <p className="text-[9px] text-muted-foreground">Entry</p>
              <p className="text-xs font-bold tabular-nums">₹{sig.entry.toLocaleString("en-IN")}</p>
            </div>
            <div className="rounded bg-red-500/10 px-2 py-1.5 text-center">
              <p className="text-[9px] text-red-400/70">Stop-Loss</p>
              <p className="text-xs font-bold text-red-400 tabular-nums">{sig.stopLoss ? `₹${sig.stopLoss.toLocaleString("en-IN")}` : "—"}</p>
            </div>
            <div className="rounded bg-emerald-500/10 px-2 py-1.5 text-center">
              <p className="text-[9px] text-emerald-400/70">Target</p>
              <p className="text-xs font-bold text-emerald-400 tabular-nums">{sig.target ? `₹${sig.target.toLocaleString("en-IN")}` : "—"}</p>
            </div>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground mt-2 leading-relaxed">{sig.reasoning}</p>

        {/* Expanded details */}
        {open && (
          <div className="mt-3 space-y-2">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Entry Conditions</p>
            {sig.entryConditions.map((c, ci) => (
              <div key={ci} className={`flex items-center gap-2 text-[11px] ${c.met ? "" : "opacity-50"}`}>
                {c.met ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                <span>{c.condition}</span>
              </div>
            ))}
            <p className="text-[10px] text-muted-foreground mt-1">Risk:Reward = {sig.rr}</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Full Analytics Panel (per symbol tab) ─────────────────────
function AnalyticsPanel({ a, brokerConnected }: { a: AnalyticsResult; brokerConnected: boolean }) {
  const [showAllInd, setShowAllInd] = useState(false);
  const indicators = a.indicators ?? [];
  const optionsStrategies = a.optionsStrategies ?? [];
  const strategySignals = a.strategySignals ?? [];
  const visInd = showAllInd ? indicators : indicators.slice(0, 8);
  const isBull = a.aiScore >= 25, isBear = a.aiScore <= -25;

  if (a.error || !a.recommendation) return (
    <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-sm">
      <AlertCircle className="w-5 h-5" />{a.error ?? "Analytics data not available yet — try refreshing."}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Score summary */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4 items-start">
        <div className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <RecommBadge rec={a.recommendation} />
            <span className="text-xs text-muted-foreground">
              HV: {((a.hv ?? 0) * 100).toFixed(1)}% · {new Date(a.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
          <ScoreGauge score={a.aiScore} />
          <div className="flex items-center gap-4 text-sm">
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium"><CheckCircle2 className="w-4 h-4" />{a.buySignals ?? 0} Buy</span>
            <span className="flex items-center gap-1.5 text-red-400 font-medium"><AlertTriangle className="w-4 h-4" />{a.sellSignals ?? 0} Sell</span>
            <span className="flex items-center gap-1.5 text-muted-foreground"><Circle className="w-3 h-3" />{a.neutralSignals ?? 0} Neutral</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <p className="text-2xl font-bold tabular-nums">₹{r2(a.ltp)}</p>
          <p className="text-xs text-muted-foreground">EMA9 {a.trend?.ema9?.toFixed(0) ?? "—"} · EMA50 {a.trend?.ema50?.toFixed(0) ?? "—"}</p>
          <p className="text-xs text-muted-foreground">VWAP ₹{a.trend?.vwap?.toFixed(0) ?? "—"} · ATR {a.trend?.atr?.toFixed(0) ?? "—"}</p>
        </div>
      </div>

      {/* ── OPTIONS STRATEGIES ─────────────────────────────────── */}
      <div>
        <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
          <Target className="w-4 h-4 text-primary" />
          Options Strategies
          <Badge variant="outline" className="text-[10px]">{optionsStrategies.length} strategies</Badge>
        </h3>
        <div className="space-y-3">
          {optionsStrategies.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground text-sm">No strategies available for current market conditions.</div>
          ) : (
            optionsStrategies.map(s => <OptionsStrategyCard key={s.id} strategy={s} brokerConnected={brokerConnected} />)
          )}
        </div>
      </div>

      {/* ── 12 STRATEGY SIGNALS ────────────────────────────────── */}
      <div>
        <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
          <Bot className="w-4 h-4 text-primary" />
          Strategy Signals
          <Badge variant="outline" className="text-[10px]">{strategySignals.length} strategies</Badge>
          <div className="ml-auto flex gap-2 text-[11px]">
            <span className="text-emerald-400 font-medium">{strategySignals.filter(s => s.signal === "BULLISH").length} Bullish</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-red-400 font-medium">{strategySignals.filter(s => s.signal === "BEARISH").length} Bearish</span>
          </div>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {strategySignals.map(s => <StrategySignalCard key={s.id} sig={s} />)}
        </div>
      </div>

      {/* ── 13 INDICATORS ─────────────────────────────────────── */}
      <div>
        <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-primary" />
          Technical Indicators
          <Badge variant="outline" className="text-[10px]">{indicators.length} indicators</Badge>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {visInd.map(ind => (
            <div key={ind.name} className={`flex items-start justify-between gap-2 p-3 rounded-lg border ${
              ind.signal === 1 ? "bg-emerald-500/5 border-emerald-500/20" :
              ind.signal === -1 ? "bg-red-500/5 border-red-500/20" : "bg-muted/20 border-border/40"
            }`} data-testid={`row-indicator-${ind.name.replace(/\s+/g, "-")}`}>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">{ind.name}</p>
                <p className="text-xs font-mono font-bold mt-0.5 tabular-nums">{ind.value}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{ind.description}</p>
              </div>
              <IndBadge label={ind.label} />
            </div>
          ))}
        </div>
        {indicators.length > 8 && (
          <Button variant="ghost" size="sm" className="w-full mt-2 text-xs text-muted-foreground h-7" onClick={() => setShowAllInd(v => !v)}>
            {showAllInd ? <><ChevronUp className="w-3.5 h-3.5 mr-1" />Show less</> : <><ChevronDown className="w-3.5 h-3.5 mr-1" />Show {indicators.length - 8} more</>}
          </Button>
        )}
      </div>
    </div>
  );
}

// ── Positions Panel ────────────────────────────────────────────
function PositionsPanel({ brokerConnected, positions, dbTrades }: { brokerConnected: boolean; positions: any; dbTrades: Trade[] }) {
  const [showClosed, setShowClosed] = useState(false);
  const [closeDbTrade, setCloseDbTrade] = useState<Trade | null>(null);
  const [closeDbExitPrice, setCloseDbExitPrice] = useState("");
  const [closeZerodhaPos, setCloseZerodhaPos] = useState<any | null>(null);
  const { toast } = useToast();

  const closeDbTradeMutation = useMutation({
    mutationFn: async ({ id, exitPrice, pnl }: { id: string; exitPrice: number; pnl: number }) =>
      apiRequest("PATCH", `/api/trades/${id}`, { exitPrice, pnl, status: "closed", exitTime: new Date().toISOString() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Position closed", description: "Trade marked as closed successfully." });
      setCloseDbTrade(null);
    },
    onError: () => toast({ title: "Error", description: "Failed to close position.", variant: "destructive" }),
  });

  const closeZerodhaMutation = useMutation({
    mutationFn: async (pos: any) => {
      const side = pos.quantity > 0 ? "SELL" : "BUY";
      return apiRequest("POST", "/api/zerodha/orders", {
        tradingsymbol: pos.tradingsymbol,
        exchange: pos.exchange,
        transaction_type: side,
        order_type: "MARKET",
        quantity: Math.abs(pos.quantity),
        product: pos.product,
        validity: "DAY",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/positions"] });
      toast({ title: "Close order placed", description: "Market order to close position submitted to Zerodha." });
      setCloseZerodhaPos(null);
    },
    onError: (err: any) => toast({ title: "Error", description: err?.message ?? "Failed to place close order.", variant: "destructive" }),
  });

  const net: any[] = positions?.net || [];
  const open = net.filter((p: any) => p.quantity !== 0);
  const closedToday = net.filter((p: any) => p.quantity === 0 && ((p.pnl || 0) !== 0));
  const pnlOf = (p: any) => (p.unrealised ?? p.pnl ?? 0) + (p.realised ?? 0);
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
            <Link href="/brokers"><Button size="sm" variant="outline" className="h-7 text-xs gap-1"><Plug className="w-3 h-3" />Connect Broker</Button></Link>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {dbTrades.filter(t => t.status === "open").length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground"><Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />Connect a broker to see live positions.</div>
          ) : (
            <div className="overflow-x-auto"><table className="w-full text-xs">
              <thead><tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
                <th className="text-left py-2.5 px-4 font-medium">Symbol</th>
                <th className="text-center py-2.5 px-2 font-medium">Side</th>
                <th className="text-right py-2.5 px-3 font-medium">Qty</th>
                <th className="text-right py-2.5 px-3 font-medium">Entry</th>
                <th className="text-right py-2.5 px-3 font-medium">SL</th>
                <th className="text-right py-2.5 px-3 font-medium">TP</th>
                <th className="text-right py-2.5 px-3 font-medium">Action</th>
              </tr></thead>
              <tbody>{dbTrades.filter(t => t.status === "open").map((t, idx) => (
                <tr key={t.id} className="border-b border-border/30 last:border-0" data-testid={`row-db-position-${idx}`}>
                  <td className="py-2.5 px-4 font-medium">{t.symbol}</td>
                  <td className="py-2.5 px-2 text-center"><Badge className={`text-[9px] ${t.side === "BUY" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30"}`}>{t.side}</Badge></td>
                  <td className="py-2.5 px-3 text-right">{t.quantity}</td>
                  <td className="py-2.5 px-3 text-right">₹{r2(t.entryPrice ?? 0)}</td>
                  <td className="py-2.5 px-3 text-right text-red-400">{t.stopLoss ? `₹${r2(t.stopLoss)}` : "—"}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-400">{t.takeProfit ? `₹${r2(t.takeProfit)}` : "—"}</td>
                  <td className="py-2.5 px-3 text-right">
                    <Button size="sm" variant="destructive" className="h-6 text-[10px] px-2 gap-1" data-testid={`button-close-db-trade-${idx}`}
                      onClick={() => { setCloseDbTrade(t); setCloseDbExitPrice(String(t.entryPrice ?? "")); }}>
                      <X className="w-3 h-3" />Close
                    </Button>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Unrealized P&L", value: totalUnrealized, sub: `${open.length} open`, icon: BarChart3 },
          { label: "Realized P&L", value: totalRealized, sub: `${closedToday.length} closed`, icon: DollarSign },
          { label: "Net Day P&L", value: totalPnl, sub: "Total", icon: Zap },
        ].map((kpi, ki) => (
          <Card key={ki} className="hover-elevate"><CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <kpi.icon className="w-3.5 h-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{kpi.label}</p>
            </div>
            <p className={`text-xl font-bold tabular-nums ${pColor(kpi.value)}`} data-testid={`text-kpi-${ki}`}>{pSign(kpi.value)}₹{r2(Math.abs(kpi.value))}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{kpi.sub}</p>
          </CardContent></Card>
        ))}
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
            <div className="text-center py-8 text-sm text-muted-foreground px-4"><Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />No open positions.</div>
          ) : (
            <div className="overflow-x-auto"><table className="w-full text-xs">
              <thead><tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
                <th className="text-left py-2.5 px-4 font-medium">Instrument</th>
                <th className="text-center py-2.5 px-2 font-medium">Prod</th>
                <th className="text-center py-2.5 px-2 font-medium">Side</th>
                <th className="text-right py-2.5 px-3 font-medium">Qty</th>
                <th className="text-right py-2.5 px-3 font-medium">Avg</th>
                <th className="text-right py-2.5 px-3 font-medium">LTP</th>
                <th className="text-right py-2.5 px-3 font-medium">Unreal</th>
                <th className="text-right py-2.5 px-3 font-medium">Total P&L</th>
                <th className="text-right py-2.5 px-3 font-medium">Action</th>
              </tr></thead>
              <tbody>{open.map((pos: any, idx: number) => {
                const side = pos.quantity > 0 ? "BUY" : "SELL";
                const unreal = pos.unrealised ?? pos.pnl ?? 0;
                const total  = unreal + (pos.realised ?? 0);
                return (
                  <tr key={idx} className={`border-b border-border/30 last:border-0 hover:bg-muted/20 border-l-2 ${side === "BUY" ? "border-l-emerald-500/40" : "border-l-red-500/40"}`} data-testid={`row-position-${idx}`}>
                    <td className="py-3 px-4 font-semibold">{pos.tradingsymbol}</td>
                    <td className="py-3 px-2 text-center"><Badge variant="secondary" className="text-[9px] px-1">{pos.product}</Badge></td>
                    <td className="py-3 px-2 text-center"><Badge className={`text-[9px] px-1.5 ${side === "BUY" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30"}`}>{side}</Badge></td>
                    <td className="py-3 px-3 text-right tabular-nums">{Math.abs(pos.quantity)}</td>
                    <td className="py-3 px-3 text-right tabular-nums">₹{r2(pos.buy_price ?? pos.average_price ?? 0)}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold">₹{r2(pos.last_price ?? 0)}</td>
                    <td className={`py-3 px-3 text-right tabular-nums font-semibold ${pColor(unreal)}`}>{pSign(unreal)}₹{r2(Math.abs(unreal))}</td>
                    <td className={`py-3 px-3 text-right tabular-nums font-bold ${pColor(total)}`}>{pSign(total)}₹{r2(Math.abs(total))}</td>
                    <td className="py-3 px-3 text-right">
                      <Button size="sm" variant="destructive" className="h-6 text-[10px] px-2 gap-1" data-testid={`button-close-position-${idx}`}
                        onClick={() => setCloseZerodhaPos(pos)}>
                        <X className="w-3 h-3" />Close
                      </Button>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </CardContent>
      </Card>

      {closedToday.length > 0 && (
        <Card>
          <CardHeader className="pb-3 cursor-pointer" onClick={() => setShowClosed(v => !v)}>
            <CardTitle className="text-sm flex items-center justify-between">
              <span>Closed Today <Badge className="ml-1 bg-muted text-muted-foreground text-[10px]">{closedToday.length}</Badge></span>
              {showClosed ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </CardTitle>
          </CardHeader>
          {showClosed && (
            <CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full text-xs">
              <thead><tr className="border-b border-border/60 text-muted-foreground bg-muted/20">
                <th className="text-left py-2.5 px-4 font-medium">Instrument</th>
                <th className="text-right py-2.5 px-3 font-medium">Avg Buy</th>
                <th className="text-right py-2.5 px-3 font-medium">Avg Sell</th>
                <th className="text-right py-2.5 px-3 font-medium">P&L</th>
              </tr></thead>
              <tbody>{closedToday.map((pos: any, idx: number) => {
                const pnl = pos.pnl ?? 0;
                return (
                  <tr key={idx} className="border-b border-border/30 last:border-0 hover:bg-muted/20" data-testid={`row-closed-${idx}`}>
                    <td className="py-2.5 px-4 font-medium">{pos.tradingsymbol}</td>
                    <td className="py-2.5 px-3 text-right">₹{r2(pos.buy_price ?? pos.average_price ?? 0)}</td>
                    <td className="py-2.5 px-3 text-right">₹{r2(pos.sell_price ?? 0)}</td>
                    <td className={`py-2.5 px-3 text-right font-bold ${pColor(pnl)}`}>{pSign(pnl)}₹{r2(Math.abs(pnl))}</td>
                  </tr>
                );
              })}</tbody>
            </table></div></CardContent>
          )}
        </Card>
      )}

      {/* ── Close DB Trade Dialog ─────────────────────── */}
      <Dialog open={!!closeDbTrade} onOpenChange={open => { if (!open) setCloseDbTrade(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><X className="w-4 h-4 text-red-400" />Close Position</DialogTitle>
            <DialogDescription>
              {closeDbTrade && <>Close <strong>{closeDbTrade.symbol}</strong> · {closeDbTrade.side} {closeDbTrade.quantity} lots @ entry ₹{r2(closeDbTrade.entryPrice ?? 0)}</>}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Exit Price (₹)</Label>
              <Input
                type="number"
                step="0.05"
                value={closeDbExitPrice}
                onChange={e => setCloseDbExitPrice(e.target.value)}
                placeholder="Enter exit price"
                className="h-8 text-sm"
                data-testid="input-close-exit-price"
              />
            </div>
            {closeDbTrade && closeDbExitPrice && !isNaN(Number(closeDbExitPrice)) && (
              <div className="rounded-md bg-muted/40 border border-border/60 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Entry</span>
                  <span>₹{r2(closeDbTrade.entryPrice ?? 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Exit</span>
                  <span>₹{r2(Number(closeDbExitPrice))}</span>
                </div>
                <div className="flex justify-between font-semibold border-t border-border/40 pt-1 mt-1">
                  <span className="text-muted-foreground">Estimated P&L</span>
                  {(() => {
                    const exit = Number(closeDbExitPrice);
                    const entry = closeDbTrade.entryPrice ?? 0;
                    const qty = closeDbTrade.quantity ?? 1;
                    const pnl = closeDbTrade.side === "BUY" ? (exit - entry) * qty : (entry - exit) * qty;
                    return <span className={pnl >= 0 ? "text-emerald-400" : "text-red-400"}>{pnl >= 0 ? "+" : "−"}₹{r2(Math.abs(pnl))}</span>;
                  })()}
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setCloseDbTrade(null)}>Cancel</Button>
            <Button
              variant="destructive"
              size="sm"
              data-testid="button-confirm-close-trade"
              disabled={!closeDbExitPrice || isNaN(Number(closeDbExitPrice)) || closeDbTradeMutation.isPending}
              onClick={() => {
                if (!closeDbTrade || !closeDbExitPrice) return;
                const exit = Number(closeDbExitPrice);
                const entry = closeDbTrade.entryPrice ?? 0;
                const qty = closeDbTrade.quantity ?? 1;
                const pnl = closeDbTrade.side === "BUY" ? (exit - entry) * qty : (entry - exit) * qty;
                closeDbTradeMutation.mutate({ id: String(closeDbTrade.id), exitPrice: exit, pnl });
              }}
            >
              {closeDbTradeMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
              Confirm Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Close Zerodha Position Dialog ─────────────── */}
      <Dialog open={!!closeZerodhaPos} onOpenChange={open => { if (!open) setCloseZerodhaPos(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><X className="w-4 h-4 text-red-400" />Square Off Position</DialogTitle>
            <DialogDescription>
              {closeZerodhaPos && (
                <>Place a <strong>MARKET {closeZerodhaPos.quantity > 0 ? "SELL" : "BUY"}</strong> order to close <strong>{closeZerodhaPos.tradingsymbol}</strong> · {Math.abs(closeZerodhaPos.quantity)} qty</>
              )}
            </DialogDescription>
          </DialogHeader>
          {closeZerodhaPos && (
            <div className="rounded-md bg-muted/40 border border-border/60 p-3 text-xs space-y-1.5 my-2">
              <div className="flex justify-between"><span className="text-muted-foreground">Instrument</span><span className="font-semibold">{closeZerodhaPos.tradingsymbol}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Exchange</span><span>{closeZerodhaPos.exchange}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Product</span><span>{closeZerodhaPos.product}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Close Qty</span><span>{Math.abs(closeZerodhaPos.quantity)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Order Type</span><span className="font-semibold">MARKET</span></div>
              <div className={`flex justify-between font-semibold border-t border-border/40 pt-1.5 mt-0.5 ${(closeZerodhaPos.unrealised ?? closeZerodhaPos.pnl ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                <span>Unrealized P&L</span>
                <span>{(closeZerodhaPos.unrealised ?? closeZerodhaPos.pnl ?? 0) >= 0 ? "+" : "−"}₹{r2(Math.abs(closeZerodhaPos.unrealised ?? closeZerodhaPos.pnl ?? 0))}</span>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setCloseZerodhaPos(null)}>Cancel</Button>
            <Button
              variant="destructive"
              size="sm"
              data-testid="button-confirm-squareoff"
              disabled={closeZerodhaMutation.isPending}
              onClick={() => closeZerodhaMutation.mutate(closeZerodhaPos)}
            >
              {closeZerodhaMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
              Square Off
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function LiveTradePage() {
  const { data: stats, isLoading: statsLoading } = useQuery<any>({ queryKey: ["/api/dashboard/stats"], refetchInterval: 5000 });
  const { data: strategies = [] } = useQuery<Strategy[]>({ queryKey: ["/api/strategies"], refetchInterval: 10000 });
  const { data: dbTrades = [] } = useQuery<Trade[]>({ queryKey: ["/api/trades"], refetchInterval: 5000 });
  const { data: positions } = useQuery<any>({ queryKey: ["/api/zerodha/positions"], enabled: !!stats?.brokerConnected, refetchInterval: 5000 });
  const { data: analyticsData = [], isLoading: analyticsLoading, refetch: refetchAnalytics } = useQuery<AnalyticsResult[]>({
    queryKey: ["/api/analytics/signals"], refetchInterval: 120_000, staleTime: 60_000,
  });
  const { data: ticks = [] } = useQuery<any[]>({ queryKey: ["/api/market/ticks"], refetchInterval: 5000 });

  const brokerConnected = stats?.brokerConnected;
  const balance = stats?.margins?.availableBalance ?? 0;
  const activeStrats = (strategies as Strategy[]).filter(s => s.isActive);
  const todayPnl = stats?.todayPnl ?? 0;
  const isMarketOpen = (() => { const now = new Date(), m = now.getHours() * 60 + now.getMinutes(); return now.getDay() >= 1 && now.getDay() <= 5 && m >= 555 && m <= 930; })();

  if (statsLoading) return (
    <div className="p-6 space-y-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-4 gap-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
      <Skeleton className="h-96" />
    </div>
  );

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            Live Trade
          </h1>
          <p className="text-sm text-muted-foreground">AI analytics · Options strategies · 12-strategy signals · One-click execution</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Circle className={`w-2.5 h-2.5 fill-current ${isMarketOpen ? "text-emerald-400" : "text-red-400"}`} />
            <span className="text-xs text-muted-foreground font-medium">{isMarketOpen ? "Market Open" : "Market Closed"}</span>
          </div>
          {brokerConnected && <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">Zerodha · ₹{balance.toLocaleString("en-IN")} free</Badge>}
        </div>
      </div>

      {/* KPI bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="hover-elevate"><CardContent className="p-5">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Active Strategies</p>
          <p className="text-2xl font-bold" data-testid="text-active-strategies-live">{activeStrats.length}</p>
          <p className="text-xs text-muted-foreground mt-1">of {strategies.length} total</p>
        </CardContent></Card>
        <Card className="hover-elevate"><CardContent className="p-5">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Open Positions</p>
          <p className="text-2xl font-bold" data-testid="text-open-positions-live">
            {brokerConnected ? (positions?.net || []).filter((p: any) => p.quantity !== 0).length : (dbTrades as Trade[]).filter(t => t.status === "open").length}
          </p>
        </CardContent></Card>
        <Card className="hover-elevate"><CardContent className="p-5">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Today's P&L</p>
          <p className={`text-2xl font-bold ${todayPnl >= 0 ? "text-emerald-500" : "text-red-500"}`} data-testid="text-today-pnl">
            {todayPnl >= 0 ? "+" : "−"}{fmt(todayPnl)}
          </p>
        </CardContent></Card>
        <Card className="hover-elevate"><CardContent className="p-5">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Broker</p>
          <div className="flex items-center gap-2 mt-1">
            <Circle className={`w-2.5 h-2.5 fill-current ${brokerConnected ? "text-emerald-400" : "text-red-400"}`} />
            <p className="text-sm font-semibold">{brokerConnected ? "Zerodha" : "Not Connected"}</p>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{brokerConnected ? `₹${balance.toLocaleString("en-IN")} available` : "Connect to trade live"}</p>
        </CardContent></Card>
      </div>

      {/* Market ticker */}
      {ticks.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {ticks.map((tick: any) => {
            const up = (tick.change || 0) >= 0;
            return (
              <div key={tick.symbol} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/30 border border-border/40 text-xs" data-testid={`row-tick-${tick.symbol}`}>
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

      {/* ── AI Engine ─────────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-primary" />
              AI Trading Engine
              <Badge variant="outline" className="text-[10px]">13 Indicators · 12 Strategies · Options</Badge>
            </span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => refetchAnalytics()} disabled={analyticsLoading} data-testid="button-refresh-analytics">
              <RefreshCw className={`w-3.5 h-3.5 ${analyticsLoading ? "animate-spin" : ""}`} />
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {analyticsLoading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin" />
              <div className="text-center">
                <p className="text-sm font-medium">Running AI Analytics Engine...</p>
                <p className="text-xs mt-1">Computing 13 indicators, 12 strategy signals and options pricing for NIFTY 50 &amp; NIFTY BANK</p>
              </div>
            </div>
          ) : analyticsData.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              <Brain className="w-10 h-10 mx-auto mb-3 opacity-20" /><p>No analytics data. Click refresh to load.</p>
            </div>
          ) : (
            <Tabs defaultValue={analyticsData[0]?.symbol ?? "NIFTY 50"}>
              <TabsList className="mb-6">
                {analyticsData.map(a => (
                  <TabsTrigger key={a.symbol} value={a.symbol} data-testid={`tab-analytics-${a.symbol}`}>
                    <span className="flex items-center gap-2">
                      {a.symbol}
                      {!a.error && <span className={`w-2 h-2 rounded-full ${a.recommendation?.includes("BUY") ? "bg-emerald-400" : a.recommendation?.includes("SELL") ? "bg-red-400" : "bg-yellow-400"}`} />}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
              {analyticsData.map(a => (
                <TabsContent key={a.symbol} value={a.symbol}>
                  <AnalyticsPanel a={a} brokerConnected={!!brokerConnected} />
                </TabsContent>
              ))}
            </Tabs>
          )}
          <p className="text-[10px] text-muted-foreground mt-4 text-center border-t border-border/30 pt-3">
            RSI · MACD · EMA · Bollinger · Supertrend · VWAP · Stochastic · ADX · CCI · Williams %R · OBV ·&nbsp;
            Black-Scholes options pricing with historical volatility · Refreshes every 2 min
          </p>
        </CardContent>
      </Card>

      {/* Positions */}
      <PositionsPanel brokerConnected={brokerConnected} positions={positions} dbTrades={dbTrades as Trade[]} />
    </div>
  );
}
