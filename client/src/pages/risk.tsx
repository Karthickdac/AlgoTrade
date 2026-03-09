import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { ShieldCheck, AlertTriangle, Save } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import type { RiskSettings, Trade } from "@shared/schema";

export default function RiskPage() {
  const { toast } = useToast();
  const { data: settings, isLoading } = useQuery<RiskSettings>({
    queryKey: ["/api/risk-settings"],
  });

  const { data: trades = [] } = useQuery<Trade[]>({
    queryKey: ["/api/trades"],
  });

  const [form, setForm] = useState({
    maxDailyLoss: 5000,
    maxTradesPerDay: 10,
    capitalPerTrade: 50000,
    maxOpenPositions: 3,
  });

  useEffect(() => {
    if (settings) {
      setForm({
        maxDailyLoss: settings.maxDailyLoss,
        maxTradesPerDay: settings.maxTradesPerDay,
        capitalPerTrade: settings.capitalPerTrade,
        maxOpenPositions: settings.maxOpenPositions,
      });
    }
  }, [settings]);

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

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTrades = trades.filter(t => new Date(t.entryTime) >= today);
  const todayLoss = Math.abs(todayTrades.filter(t => (t.pnl || 0) < 0).reduce((s, t) => s + (t.pnl || 0), 0));
  const openPositions = trades.filter(t => t.status === "open").length;
  const lossPercent = form.maxDailyLoss > 0 ? Math.min((todayLoss / form.maxDailyLoss) * 100, 100) : 0;
  const tradesPercent = form.maxTradesPerDay > 0 ? Math.min((todayTrades.length / form.maxTradesPerDay) * 100, 100) : 0;
  const positionsPercent = form.maxOpenPositions > 0 ? Math.min((openPositions / form.maxOpenPositions) * 100, 100) : 0;

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => <Card key={i}><CardContent className="p-5"><Skeleton className="h-20" /></CardContent></Card>)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-risk-title">Risk Management</h1>
        <p className="text-sm text-muted-foreground">Configure automated risk controls for your trading</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="hover-elevate">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Daily Loss</p>
              {lossPercent > 75 && <AlertTriangle className="w-4 h-4 text-amber-500" />}
            </div>
            <p className="text-lg font-bold tabular-nums" data-testid="text-daily-loss">
              {todayLoss.toLocaleString("en-IN")} / {form.maxDailyLoss.toLocaleString("en-IN")}
            </p>
            <Progress value={lossPercent} className="h-2" />
            <p className="text-xs text-muted-foreground">{lossPercent.toFixed(0)}% of daily limit</p>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardContent className="p-5 space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Today's Trades</p>
            <p className="text-lg font-bold tabular-nums" data-testid="text-today-trades">
              {todayTrades.length} / {form.maxTradesPerDay}
            </p>
            <Progress value={tradesPercent} className="h-2" />
            <p className="text-xs text-muted-foreground">{tradesPercent.toFixed(0)}% of daily limit</p>
          </CardContent>
        </Card>

        <Card className="hover-elevate">
          <CardContent className="p-5 space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Open Positions</p>
            <p className="text-lg font-bold tabular-nums" data-testid="text-open-pos">
              {openPositions} / {form.maxOpenPositions}
            </p>
            <Progress value={positionsPercent} className="h-2" />
            <p className="text-xs text-muted-foreground">{positionsPercent.toFixed(0)}% of max positions</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <CardTitle className="text-base">Risk Parameters</CardTitle>
          </div>
          <CardDescription>Set your trading risk limits. Strategies will automatically stop when limits are reached.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="maxDailyLoss">Max Daily Loss (INR)</Label>
              <Input
                id="maxDailyLoss"
                type="number"
                value={form.maxDailyLoss}
                onChange={e => setForm(p => ({ ...p, maxDailyLoss: Number(e.target.value) }))}
                data-testid="input-max-daily-loss"
              />
              <p className="text-xs text-muted-foreground">All strategies will stop if this limit is reached</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="maxTradesPerDay">Max Trades Per Day</Label>
              <Input
                id="maxTradesPerDay"
                type="number"
                value={form.maxTradesPerDay}
                onChange={e => setForm(p => ({ ...p, maxTradesPerDay: Number(e.target.value) }))}
                data-testid="input-max-trades"
              />
              <p className="text-xs text-muted-foreground">No new trades after this count is reached</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="capitalPerTrade">Capital Per Trade (INR)</Label>
              <Input
                id="capitalPerTrade"
                type="number"
                value={form.capitalPerTrade}
                onChange={e => setForm(p => ({ ...p, capitalPerTrade: Number(e.target.value) }))}
                data-testid="input-capital-per-trade"
              />
              <p className="text-xs text-muted-foreground">Maximum capital allocated per single trade</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="maxOpenPositions">Max Open Positions</Label>
              <Input
                id="maxOpenPositions"
                type="number"
                value={form.maxOpenPositions}
                onChange={e => setForm(p => ({ ...p, maxOpenPositions: Number(e.target.value) }))}
                data-testid="input-max-positions"
              />
              <p className="text-xs text-muted-foreground">Maximum simultaneous open positions allowed</p>
            </div>
          </div>

          <Button
            className="mt-6"
            onClick={() => saveMutation.mutate(form)}
            disabled={saveMutation.isPending}
            data-testid="button-save-risk"
          >
            <Save className="w-4 h-4 mr-2" />
            {saveMutation.isPending ? "Saving..." : "Save Settings"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
