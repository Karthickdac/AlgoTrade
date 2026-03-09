import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendingUp, BarChart3, Target, Activity,
  Zap, Brain, Layers, ArrowUpDown, LineChart, Waves,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Strategy } from "@shared/schema";

const strategyIcons: Record<string, any> = {
  ema_crossover: TrendingUp,
  orb: BarChart3,
  vwap_reversion: Waves,
  supertrend: Activity,
  rsi_volume: Zap,
  bollinger: ArrowUpDown,
  oi_analysis: Layers,
  options_scalp: Target,
  gamma_scalp: LineChart,
  ai_prediction: Brain,
};

export default function StrategiesPage() {
  const { data: strategies = [], isLoading } = useQuery<Strategy[]>({
    queryKey: ["/api/strategies"],
  });
  const { toast } = useToast();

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
            <p className="text-sm text-muted-foreground">Your 10 built-in strategies are being initialised</p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {strategies.map((strategy) => {
          const Icon = strategyIcons[strategy.type] || TrendingUp;
          const pnl = strategy.totalPnl || 0;
          const isPositive = pnl >= 0;

          return (
            <Card key={strategy.id} className="hover-elevate" data-testid={`card-strategy-${strategy.id}`}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`mt-0.5 flex items-center justify-center w-10 h-10 rounded-lg shrink-0 ${strategy.isActive ? "bg-primary/10" : "bg-muted"}`}>
                      <Icon className={`w-5 h-5 ${strategy.isActive ? "text-primary" : "text-muted-foreground"}`} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm" data-testid={`text-strategy-name-${strategy.id}`}>{strategy.name}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{strategy.description}</p>
                    </div>
                  </div>
                  <Switch
                    checked={strategy.isActive}
                    onCheckedChange={(checked) => toggleMutation.mutate({ id: strategy.id, isActive: checked })}
                    data-testid={`switch-strategy-${strategy.id}`}
                  />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Win Rate</p>
                    <p className="text-sm font-semibold tabular-nums" data-testid={`text-win-rate-${strategy.id}`}>
                      {strategy.winRate?.toFixed(1)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">P&L</p>
                    <p className={`text-sm font-semibold tabular-nums ${isPositive ? "text-emerald-500" : "text-red-500"}`} data-testid={`text-pnl-${strategy.id}`}>
                      {isPositive ? "+" : ""}{pnl.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Trades</p>
                    <p className="text-sm font-semibold tabular-nums">{strategy.totalTrades}</p>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="text-xs">{strategy.instrument}</Badge>
                  <Badge variant={strategy.isActive ? "default" : "secondary"} className="text-xs">
                    {strategy.isActive ? "Running" : "Stopped"}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
