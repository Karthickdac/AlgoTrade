import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendingUp, BarChart3, Target, Activity,
  Zap, Brain, Layers, ArrowUpDown, LineChart, Waves,
  FlaskConical, Trophy,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import type { Strategy } from "@shared/schema";

const strategyIcons: Record<string, any> = {
  ema_crossover:      TrendingUp,
  orb:                BarChart3,
  vwap_reversion:     Waves,
  supertrend:         Activity,
  rsi_mean_reversion: Zap,
  bollinger_bands:    ArrowUpDown,
  oi_analysis:        Layers,
  options_scalper:    Target,
  gamma_scalper:      LineChart,
  ai_prediction:      Brain,
  multi_trend:        Trophy,
  ema_pullback:       TrendingUp,
};

const CANONICAL_TYPES = new Set([
  "ema_crossover", "orb", "vwap_reversion", "supertrend", "rsi_mean_reversion",
  "bollinger_bands", "oi_analysis", "options_scalper", "gamma_scalper",
  "ai_prediction", "multi_trend", "ema_pullback",
]);

const HIGH_WIN_RATE_TYPES = new Set(["multi_trend", "ema_pullback"]);

const EXPECTED_WIN_RATES: Record<string, string> = {
  multi_trend:  "60–68%",
  ema_pullback: "65–72%",
  supertrend:   "50–58%",
  ai_prediction:"52–60%",
};

const INSTRUMENTS = ["NIFTY", "BANKNIFTY"] as const;

export default function StrategiesPage() {
  const { data: allStrategies = [], isLoading } = useQuery<Strategy[]>({
    queryKey: ["/api/strategies"],
  });
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const strategies = allStrategies
    .filter(s => CANONICAL_TYPES.has(s.type))
    .sort((a, b) => (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0));

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await apiRequest("PATCH", `/api/strategies/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategies"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const instrumentMutation = useMutation({
    mutationFn: async ({ id, instrument }: { id: string; instrument: string }) => {
      const res = await apiRequest("PATCH", `/api/strategies/${id}`, { instrument });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategies"] });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i}><CardContent className="p-5"><Skeleton className="h-32 w-full" /></CardContent></Card>
          ))}
        </div>
      </div>
    );
  }

  const highWinRate = strategies.filter(s => HIGH_WIN_RATE_TYPES.has(s.type));
  const standard    = strategies.filter(s => !HIGH_WIN_RATE_TYPES.has(s.type));

  const StrategyCard = ({ strategy }: { strategy: Strategy }) => {
    const Icon = strategyIcons[strategy.type] || TrendingUp;
    const pnl = strategy.totalPnl || 0;
    const isPositive = pnl >= 0;
    const isHighWR = HIGH_WIN_RATE_TYPES.has(strategy.type);
    const expectedWR = EXPECTED_WIN_RATES[strategy.type];
    const displayWinRate = strategy.totalTrades && strategy.totalTrades > 0
      ? (strategy.winRate ?? 0).toFixed(1) + "%"
      : expectedWR ?? "—";
    const currentInstrument = strategy.instrument ?? "NIFTY";

    return (
      <Card
        className={`hover-elevate transition-all ${isHighWR ? "ring-1 ring-amber-500/40" : ""}`}
        data-testid={`card-strategy-${strategy.id}`}
      >
        <CardContent className="p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-3 min-w-0">
              <div className={`mt-0.5 flex items-center justify-center w-10 h-10 rounded-lg shrink-0 ${strategy.isActive ? "bg-primary/10" : "bg-muted"}`}>
                <Icon className={`w-5 h-5 ${strategy.isActive ? "text-primary" : "text-muted-foreground"}`} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold text-sm" data-testid={`text-strategy-name-${strategy.id}`}>
                    {strategy.name}
                  </h3>
                  {isHighWR && (
                    <Badge className="text-[10px] px-1.5 py-0 bg-amber-500/20 text-amber-400 border-amber-500/30" variant="outline">
                      High Win Rate
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{strategy.description}</p>
              </div>
            </div>
            <Switch
              checked={strategy.isActive}
              onCheckedChange={(checked) => toggleMutation.mutate({ id: strategy.id, isActive: checked })}
              data-testid={`switch-strategy-${strategy.id}`}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-[11px] text-muted-foreground mb-0.5">Win Rate</p>
              <p
                className={`text-sm font-semibold tabular-nums ${strategy.totalTrades && strategy.totalTrades > 0 ? (strategy.winRate ?? 0) >= 50 ? "text-emerald-500" : "text-red-500" : ""}`}
                data-testid={`text-win-rate-${strategy.id}`}
              >
                {displayWinRate}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground mb-0.5">P&L</p>
              <p className={`text-sm font-semibold tabular-nums ${isPositive ? "text-emerald-500" : "text-red-500"}`} data-testid={`text-pnl-${strategy.id}`}>
                {strategy.totalTrades ? (isPositive ? "+" : "") + pnl.toLocaleString("en-IN") : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground mb-0.5">Trades</p>
              <p className="text-sm font-semibold tabular-nums">{strategy.totalTrades || "—"}</p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-muted-foreground font-medium">Product:</span>
              <div
                className="flex items-center rounded-md border border-border overflow-hidden text-[11px] font-semibold"
                data-testid={`toggle-instrument-${strategy.id}`}
              >
                {INSTRUMENTS.map(inst => (
                  <button
                    key={inst}
                    onClick={() => {
                      if (currentInstrument !== inst) {
                        instrumentMutation.mutate({ id: strategy.id, instrument: inst });
                      }
                    }}
                    disabled={instrumentMutation.isPending}
                    className={`px-2.5 py-1 transition-colors ${
                      currentInstrument === inst
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                    data-testid={`button-instrument-${inst.toLowerCase()}-${strategy.id}`}
                  >
                    {inst}
                  </button>
                ))}
              </div>
              <Badge variant={strategy.isActive ? "default" : "secondary"} className="text-[11px]">
                {strategy.isActive ? "Running" : "Stopped"}
              </Badge>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs gap-1.5 shrink-0"
              onClick={() => navigate(`/backtest?strategyId=${strategy.id}`)}
              data-testid={`button-backtest-${strategy.id}`}
            >
              <FlaskConical className="w-3 h-3" />
              Backtest
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-strategies-title">Strategies</h1>
        <p className="text-sm text-muted-foreground">
          {strategies.filter(s => s.isActive).length} of {strategies.length} strategies active
        </p>
      </div>

      {strategies.length === 0 && (
        <Card>
          <CardContent className="p-12 text-center">
            <TrendingUp className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-1">Loading strategies...</h3>
            <p className="text-sm text-muted-foreground">Your built-in strategies are being initialised</p>
          </CardContent>
        </Card>
      )}

      {highWinRate.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-amber-400">High Win Rate Strategies</h2>
            <span className="text-xs text-muted-foreground">— optimised for maximum signal quality on NIFTY Daily</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {highWinRate.map(s => <StrategyCard key={s.id} strategy={s} />)}
          </div>
        </div>
      )}

      {standard.length > 0 && (
        <div className="space-y-3">
          {highWinRate.length > 0 && <h2 className="text-sm font-semibold text-muted-foreground">All Strategies</h2>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {standard.map(s => <StrategyCard key={s.id} strategy={s} />)}
          </div>
        </div>
      )}
    </div>
  );
}
