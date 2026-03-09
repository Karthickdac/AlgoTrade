import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  ShieldCheck, AlertTriangle, Save, TrendingDown,
  Ban, Clock, Target, Sliders, TrendingUp, BarChart2,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import type { RiskSettings, Trade } from "@shared/schema";

const DEFAULT_FORM = {
  maxDailyLoss: 5000,
  maxTradesPerDay: 10,
  capitalPerTrade: 50000,
  maxOpenPositions: 3,
  stopLossAtrMultiplier: 1.5,
  takeProfitRRRatio: 2.0,
  trailingStopPct: 0,
  squareOffTime: "15:15",
  maxCapitalRiskPct: 1.5,
};

export default function RiskPage() {
  const { toast } = useToast();
  const { data: settings, isLoading } = useQuery<RiskSettings>({
    queryKey: ["/api/risk-settings"],
  });

  const { data: trades = [] } = useQuery<Trade[]>({
    queryKey: ["/api/trades"],
    refetchInterval: 10000,
  });

  const [form, setForm] = useState(DEFAULT_FORM);

  useEffect(() => {
    if (settings) {
      setForm({
        maxDailyLoss: settings.maxDailyLoss,
        maxTradesPerDay: settings.maxTradesPerDay,
        capitalPerTrade: settings.capitalPerTrade,
        maxOpenPositions: settings.maxOpenPositions,
        stopLossAtrMultiplier: (settings as any).stopLossAtrMultiplier ?? 1.5,
        takeProfitRRRatio: (settings as any).takeProfitRRRatio ?? 2.0,
        trailingStopPct: (settings as any).trailingStopPct ?? 0,
        squareOffTime: (settings as any).squareOffTime ?? "15:15",
        maxCapitalRiskPct: (settings as any).maxCapitalRiskPct ?? 1.5,
      });
    }
  }, [settings]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(p => ({ ...p, [key]: e.target.type === "number" ? Number(e.target.value) : e.target.value }));

  const saveMutation = useMutation({
    mutationFn: async (data: typeof form) => {
      await apiRequest("POST", "/api/risk-settings", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/risk-settings"] });
      toast({ title: "Settings saved", description: "Risk management settings updated." });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayTrades = (trades as Trade[]).filter(t => new Date(t.entryTime) >= today);
  const todayLoss = Math.abs(todayTrades.filter(t => (t.pnl || 0) < 0).reduce((s, t) => s + (t.pnl || 0), 0));
  const todayProfit = todayTrades.filter(t => (t.pnl || 0) > 0).reduce((s, t) => s + (t.pnl || 0), 0);
  const openPositions = (trades as Trade[]).filter(t => t.status === "open").length;

  const lossPercent      = form.maxDailyLoss     > 0 ? Math.min((todayLoss / form.maxDailyLoss) * 100, 100) : 0;
  const tradesPercent    = form.maxTradesPerDay   > 0 ? Math.min((todayTrades.length / form.maxTradesPerDay) * 100, 100) : 0;
  const positionsPercent = form.maxOpenPositions  > 0 ? Math.min((openPositions / form.maxOpenPositions) * 100, 100) : 0;

  const riskPerTrade = form.capitalPerTrade > 0
    ? (form.capitalPerTrade * form.maxCapitalRiskPct / 100).toFixed(0)
    : "0";

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <Card key={i}><CardContent className="p-5"><Skeleton className="h-20" /></CardContent></Card>)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2" data-testid="text-risk-title">
          <ShieldCheck className="w-6 h-6 text-primary" />
          Risk Management
        </h1>
        <p className="text-sm text-muted-foreground">
          Automated circuit breakers, position limits, and stop-loss controls enforced by the live trading engine
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className={`hover-elevate ${lossPercent >= 100 ? "border-red-500/50" : lossPercent > 75 ? "border-amber-500/30" : ""}`}>
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5" />
                Daily Loss
              </p>
              {lossPercent >= 100 && <Badge className="bg-red-500/20 text-red-400 border-red-500/30 text-[10px]">BLOCKED</Badge>}
              {lossPercent > 75 && lossPercent < 100 && <AlertTriangle className="w-4 h-4 text-amber-500" />}
            </div>
            <p className="text-lg font-bold tabular-nums" data-testid="text-daily-loss">
              ₹{todayLoss.toLocaleString("en-IN")}
              <span className="text-sm font-normal text-muted-foreground"> / ₹{form.maxDailyLoss.toLocaleString("en-IN")}</span>
            </p>
            <Progress
              value={lossPercent}
              className={`h-1.5 ${lossPercent >= 100 ? "[&>div]:bg-red-500" : lossPercent > 75 ? "[&>div]:bg-amber-500" : ""}`}
            />
            <p className="text-xs text-muted-foreground">
              {lossPercent.toFixed(0)}% used · Today's profit: ₹{todayProfit.toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>

        <Card className={`hover-elevate ${tradesPercent >= 100 ? "border-amber-500/30" : ""}`}>
          <CardContent className="p-5 space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <BarChart2 className="w-3.5 h-3.5" />
              Today's Trades
            </p>
            <p className="text-lg font-bold tabular-nums" data-testid="text-today-trades">
              {todayTrades.length}
              <span className="text-sm font-normal text-muted-foreground"> / {form.maxTradesPerDay}</span>
            </p>
            <Progress value={tradesPercent} className={`h-1.5 ${tradesPercent >= 100 ? "[&>div]:bg-amber-500" : ""}`} />
            <p className="text-xs text-muted-foreground">
              {tradesPercent.toFixed(0)}% of daily limit
              {tradesPercent >= 100 && " · No new entries"}
            </p>
          </CardContent>
        </Card>

        <Card className={`hover-elevate ${positionsPercent >= 100 ? "border-amber-500/30" : ""}`}>
          <CardContent className="p-5 space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" />
              Open Positions
            </p>
            <p className="text-lg font-bold tabular-nums" data-testid="text-open-pos">
              {openPositions}
              <span className="text-sm font-normal text-muted-foreground"> / {form.maxOpenPositions}</span>
            </p>
            <Progress value={positionsPercent} className={`h-1.5 ${positionsPercent >= 100 ? "[&>div]:bg-amber-500" : ""}`} />
            <p className="text-xs text-muted-foreground">
              {positionsPercent.toFixed(0)}% capacity used
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Ban className="w-4 h-4 text-red-400" />
              <CardTitle className="text-sm">Circuit Breakers</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Engine automatically blocks all new trades when these limits are hit
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="maxDailyLoss">Max Daily Loss (₹)</Label>
              <Input id="maxDailyLoss" type="number" value={form.maxDailyLoss} onChange={set("maxDailyLoss")} data-testid="input-max-daily-loss" />
              <p className="text-xs text-muted-foreground">Engine halts all new entries if daily loss exceeds this amount</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maxTradesPerDay">Max Trades Per Day</Label>
              <Input id="maxTradesPerDay" type="number" value={form.maxTradesPerDay} onChange={set("maxTradesPerDay")} data-testid="input-max-trades" />
              <p className="text-xs text-muted-foreground">No new position opened after this many trades in a day</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maxOpenPositions">Max Open Positions</Label>
              <Input id="maxOpenPositions" type="number" min={1} value={form.maxOpenPositions} onChange={set("maxOpenPositions")} data-testid="input-max-positions" />
              <p className="text-xs text-muted-foreground">Maximum number of simultaneous open positions across all strategies</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-primary" />
              <CardTitle className="text-sm">Stop Loss & Take Profit</CardTitle>
            </div>
            <CardDescription className="text-xs">
              ATR-based dynamic SL/TP applied to every live trade automatically
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="slAtrMult">Stop Loss — ATR Multiplier</Label>
              <Input id="slAtrMult" type="number" step={0.1} min={0.5} value={form.stopLossAtrMultiplier} onChange={set("stopLossAtrMultiplier")} data-testid="input-sl-atr" />
              <p className="text-xs text-muted-foreground">
                SL = Entry ± (ATR14 × {form.stopLossAtrMultiplier}). Higher = wider SL = fewer early exits
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpRR">Take Profit — Reward : Risk Ratio</Label>
              <Input id="tpRR" type="number" step={0.1} min={0.5} value={form.takeProfitRRRatio} onChange={set("takeProfitRRRatio")} data-testid="input-tp-rr" />
              <p className="text-xs text-muted-foreground">
                TP placed at {form.takeProfitRRRatio}× the SL distance. 2.0 = 2:1 reward-to-risk
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trailPct">Trailing Stop (%)</Label>
              <Input id="trailPct" type="number" step={0.1} min={0} value={form.trailingStopPct} onChange={set("trailingStopPct")} data-testid="input-trail-stop" />
              <p className="text-xs text-muted-foreground">
                {form.trailingStopPct === 0
                  ? "Disabled — set above 0 to activate (e.g. 0.5 = trail 0.5% below peak)"
                  : `Trailing stop trails ${form.trailingStopPct}% below peak price (long) or above trough (short)`}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <CardTitle className="text-sm">Position Sizing</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Controls how much capital is allocated per trade
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="capitalPerTrade">Capital Per Trade (₹)</Label>
              <Input id="capitalPerTrade" type="number" value={form.capitalPerTrade} onChange={set("capitalPerTrade")} data-testid="input-capital-per-trade" />
              <p className="text-xs text-muted-foreground">Reference capital amount for position sizing calculations</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maxCapRisk">Max Risk Per Trade (%)</Label>
              <Input id="maxCapRisk" type="number" step={0.1} min={0.1} max={5} value={form.maxCapitalRiskPct} onChange={set("maxCapitalRiskPct")} data-testid="input-max-risk-pct" />
              <p className="text-xs text-muted-foreground">
                {form.maxCapitalRiskPct}% of ₹{form.capitalPerTrade.toLocaleString("en-IN")} = max ₹{Number(riskPerTrade).toLocaleString("en-IN")} risk per trade
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              <CardTitle className="text-sm">Intraday Auto Square-Off</CardTitle>
            </div>
            <CardDescription className="text-xs">
              All open positions are force-closed at this time to avoid overnight risk
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="squareOff">Square-Off Time (IST)</Label>
              <Input id="squareOff" type="time" value={form.squareOffTime} onChange={set("squareOffTime")} data-testid="input-square-off-time" />
              <p className="text-xs text-muted-foreground">
                All open MIS positions are closed at {form.squareOffTime} IST regardless of P&L. NSE closes at 15:30.
              </p>
            </div>
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-3">
              <p className="text-xs text-amber-400 font-medium flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Recommended: 15:15 IST to ensure Zerodha auto-exits MIS orders before 15:20 cutoff
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button
          size="lg"
          onClick={() => saveMutation.mutate(form)}
          disabled={saveMutation.isPending}
          data-testid="button-save-risk"
        >
          <Save className="w-4 h-4 mr-2" />
          {saveMutation.isPending ? "Saving..." : "Save All Risk Settings"}
        </Button>
      </div>

      <Card className="border-dashed">
        <CardContent className="p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">How the risk engine works</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-muted-foreground">
            <p>① Every 60 seconds, the engine checks all active strategies during market hours (9:15–15:30 IST)</p>
            <p>② Before placing any order, it checks daily loss, trade count, and open position limits</p>
            <p>③ On entry, ATR-based stop-loss and take-profit are calculated and monitored every tick</p>
            <p>④ If price hits SL, the position is closed at the SL price to protect capital</p>
            <p>⑤ If price hits TP, the position is closed at the TP price to lock profits</p>
            <p>⑥ At square-off time, all remaining open positions are closed at market price</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
