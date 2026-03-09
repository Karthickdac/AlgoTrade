import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Wallet, TrendingUp, TrendingDown, Target, PieChart as PieIcon,
  ArrowUpRight, ArrowDownRight, Lock,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from "recharts";
import { useAuth } from "@/lib/auth";
import type { Strategy, Backtest } from "@shared/schema";

const CANONICAL_TYPES = new Set([
  "ema_crossover", "orb", "vwap_reversion", "supertrend", "rsi_mean_reversion",
  "bollinger_bands", "oi_analysis", "options_scalper", "gamma_scalper",
  "ai_prediction", "multi_trend", "ema_pullback",
]);

function StatCard({ title, value, subtitle, trend, icon: Icon, testId }: {
  title: string; value: string; subtitle?: string; trend?: "up" | "down" | "neutral"; icon: any; testId: string;
}) {
  return (
    <Card className="hover-elevate">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-1">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-bold tabular-nums" data-testid={testId}>{value}</p>
            {subtitle && (
              <div className="flex items-center gap-1">
                {trend === "up" && <ArrowUpRight className="w-3 h-3 text-emerald-500" />}
                {trend === "down" && <ArrowDownRight className="w-3 h-3 text-red-500" />}
                <p className={`text-xs ${trend === "up" ? "text-emerald-500" : trend === "down" ? "text-red-500" : "text-muted-foreground"}`}>
                  {subtitle}
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10">
            <Icon className="w-5 h-5 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const CHART_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

export default function PortfolioPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const { data: stats, isLoading: statsLoading } = useQuery<any>({
    queryKey: ["/api/dashboard/stats"],
  });

  const { data: allStrategies = [] } = useQuery<Strategy[]>({
    queryKey: ["/api/strategies"],
  });

  const { data: backtests = [] } = useQuery<Backtest[]>({
    queryKey: ["/api/backtests"],
    enabled: isAdmin,
  });

  const strategies = (allStrategies as Strategy[]).filter(s => CANONICAL_TYPES.has(s.type));

  const canonicalBacktests = (backtests as Backtest[]).filter(
    b => CANONICAL_TYPES.has(b.strategyType) && b.status === "completed"
  );

  const niftyBts = canonicalBacktests.filter(b => b.symbol === "NIFTY 50");
  const bankBts  = canonicalBacktests.filter(b => b.symbol === "NIFTY BANK");

  const totalPnl = stats?.totalPnl ?? 0;
  const winRate  = stats?.winRate ?? 0;
  const totalTrades = stats?.totalTrades ?? 0;

  const CAPITAL = 500000;
  const pnlPct = CAPITAL > 0 ? (totalPnl / CAPITAL) * 100 : 0;

  const strategyPerf = strategies.map((s: Strategy) => {
    const nBt = niftyBts.find(b => b.strategyName === s.name);
    const bnBt = bankBts.find(b => b.strategyName === s.name);
    const bestPnl = Math.max(nBt?.totalPnl ?? 0, bnBt?.totalPnl ?? 0);
    const bestWR  = Math.max(nBt?.winRate ?? 0, bnBt?.winRate ?? 0);
    const bestRet = Math.max(nBt?.totalReturn ?? 0, bnBt?.totalReturn ?? 0);
    return { ...s, backtestPnl: bestPnl, backtestWR: bestWR, backtestReturn: bestRet };
  }).sort((a, b) => b.backtestPnl - a.backtestPnl);

  const equityData = (() => {
    const bestBt = [...canonicalBacktests].sort((a, b) => (b.totalPnl ?? 0) - (a.totalPnl ?? 0))[0];
    if (!bestBt?.equityCurve?.length) return [];
    const curve: any[] = bestBt.equityCurve as any[];
    const step = Math.max(1, Math.floor(curve.length / 60));
    return curve.filter((_, i) => i % step === 0).map((pt: any) => ({
      date: new Date(pt.time).toLocaleDateString("en-IN", { month: "short", day: "numeric" }),
      equity: Math.round(pt.equity),
      drawdown: pt.drawdown,
    }));
  })();

  const allocationData = [
    {
      name: "NIFTY 50",
      value: niftyBts.filter(b => b.totalPnl && b.totalPnl > 0).length,
      pnl: niftyBts.reduce((s, b) => s + (b.totalPnl ?? 0), 0),
    },
    {
      name: "NIFTY BANK",
      value: bankBts.filter(b => b.totalPnl && b.totalPnl > 0).length,
      pnl: bankBts.reduce((s, b) => s + (b.totalPnl ?? 0), 0),
    },
  ].filter(d => d.value > 0);

  const backtestTotalPnl = canonicalBacktests.reduce((s, b) => s + (b.totalPnl ?? 0), 0);
  const backtestWins = canonicalBacktests.filter(b => (b.totalPnl ?? 0) > 0).length;
  const backtestWR = canonicalBacktests.length > 0 ? (backtestWins / canonicalBacktests.length) * 100 : 0;
  const backtestTrades = canonicalBacktests.reduce((s, b) => s + (b.totalTrades ?? 0), 0);

  if (statsLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  const livePnl = stats?.totalPnl ?? 0;
  const liveWR  = stats?.winRate ?? 0;

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Wallet className="w-6 h-6" />
          Portfolio
        </h1>
        <p className="text-sm text-muted-foreground">
          {isAdmin ? "Strategy performance across NIFTY & BankNifty · Backtested 5 years" : "Your live trading performance"}
        </p>
      </div>

      {/* ── STATS ROW ── */}
      {isAdmin ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard title="Base Capital" value="₹5,00,000" subtitle="Backtesting capital" trend="neutral" icon={Wallet} testId="text-capital" />
          <StatCard
            title="Total Backtest P&L"
            value={(backtestTotalPnl >= 0 ? "+" : "−") + "₹" + Math.abs(backtestTotalPnl).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
            subtitle="Across all strategies" trend={backtestTotalPnl >= 0 ? "up" : "down"}
            icon={backtestTotalPnl >= 0 ? TrendingUp : TrendingDown} testId="text-total-pnl"
          />
          <StatCard
            title="Strategy Win Rate" value={backtestWR.toFixed(1) + "%"}
            subtitle={`${backtestWins} profitable strategies`} trend={backtestWR >= 50 ? "up" : "down"}
            icon={Target} testId="text-win-rate-portfolio"
          />
          <StatCard
            title="Total Backtested Trades" value={backtestTrades.toLocaleString("en-IN")}
            subtitle={`${canonicalBacktests.length} strategy runs`} trend="neutral"
            icon={PieIcon} testId="text-total-trades-portfolio"
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard title="Total P&L" value={(livePnl >= 0 ? "+" : "−") + "₹" + Math.abs(livePnl).toLocaleString("en-IN", { maximumFractionDigits: 0 })} subtitle="All trades" trend={livePnl >= 0 ? "up" : "down"} icon={livePnl >= 0 ? TrendingUp : TrendingDown} testId="text-total-pnl" />
          <StatCard title="Total Trades" value={String(stats?.totalTrades ?? 0)} subtitle="Completed" trend="neutral" icon={Target} testId="text-total-trades-portfolio" />
          <StatCard title="Win Rate" value={liveWR.toFixed(1) + "%"} subtitle="Closed trades" trend={liveWR >= 50 ? "up" : "down"} icon={PieIcon} testId="text-win-rate-portfolio" />
          <StatCard title="Active Strategies" value={String(stats?.activeStrategies ?? 0)} subtitle={`of ${stats?.totalStrategies ?? 0} total`} trend="neutral" icon={Wallet} testId="text-capital" />
        </div>
      )}

      {/* ── CHARTS (admin only) ── */}
      {isAdmin ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Best Strategy — Equity Curve (EMA Crossover, NIFTY 50)</CardTitle>
            </CardHeader>
            <CardContent>
              {equityData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">No data available</div>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={equityData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={v => "₹" + (v / 1000).toFixed(0) + "k"} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 11 }} formatter={(v: any) => ["₹" + v.toLocaleString("en-IN"), "Equity"]} />
                    <Area type="monotone" dataKey="equity" stroke="#6366f1" fill="url(#eqGrad)" strokeWidth={2} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Profitable Strategies by Index</CardTitle>
            </CardHeader>
            <CardContent>
              {allocationData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">No data</div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={180}>
                    <PieChart>
                      <Pie data={allocationData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                        {allocationData.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 11 }} formatter={(v: any) => [v + " profitable", "Strategies"]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-2 mt-2">
                    {allocationData.map((d, i) => (
                      <div key={d.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full" style={{ background: CHART_COLORS[i] }} />
                          <span className="text-muted-foreground">{d.name}</span>
                        </div>
                        <span className={`font-semibold ${d.pnl >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                          {d.pnl >= 0 ? "+" : "−"}₹{Math.abs(d.pnl).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* ── STRATEGY TABLE ── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">
            {isAdmin ? "Strategy Performance — Backtest Summary" : "My Strategies"}
          </CardTitle>
        </CardHeader>
        {isAdmin ? (
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/20 text-muted-foreground">
                  <th className="text-left py-2.5 px-4">Strategy</th>
                  <th className="text-left py-2.5 px-3">Instrument</th>
                  <th className="text-center py-2.5 px-3">Status</th>
                  <th className="text-right py-2.5 px-3">Best Win Rate</th>
                  <th className="text-right py-2.5 px-3">Best Return</th>
                  <th className="text-right py-2.5 px-3">Best P&L</th>
                </tr>
              </thead>
              <tbody>
                {strategyPerf.map((s, i) => {
                  const pnlPos = s.backtestPnl >= 0;
                  return (
                    <tr key={s.id} className={`border-b border-border/40 last:border-0 hover:bg-muted/20 transition-colors ${i % 2 === 0 ? "" : "bg-muted/5"}`} data-testid={`row-perf-${s.id}`}>
                      <td className="py-2.5 px-4 font-medium">{s.name}</td>
                      <td className="py-2.5 px-3 text-muted-foreground">{s.instrument}</td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge variant={s.isActive ? "default" : "secondary"} className="text-[10px] px-1.5">
                          {s.isActive ? "Running" : "Stopped"}
                        </Badge>
                      </td>
                      <td className={`py-2.5 px-3 text-right tabular-nums font-semibold ${s.backtestWR >= 50 ? "text-emerald-500" : s.backtestWR >= 40 ? "text-yellow-400" : "text-red-400"}`}>
                        {s.backtestWR > 0 ? s.backtestWR.toFixed(1) + "%" : "—"}
                      </td>
                      <td className={`py-2.5 px-3 text-right tabular-nums ${pnlPos ? "text-emerald-500" : "text-red-400"}`}>
                        {s.backtestReturn > 0 ? "+" : ""}{s.backtestReturn > 0 ? s.backtestReturn.toFixed(1) + "%" : "—"}
                      </td>
                      <td className={`py-2.5 px-3 text-right tabular-nums font-semibold ${pnlPos ? "text-emerald-500" : "text-red-400"}`}>
                        {s.backtestPnl > 0 ? "+" : s.backtestPnl < 0 ? "−" : ""}
                        {s.backtestPnl !== 0 ? "₹" + Math.abs(s.backtestPnl).toLocaleString("en-IN", { maximumFractionDigits: 0 }) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        ) : (
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/20 text-muted-foreground">
                  <th className="text-left py-2.5 px-4">Strategy</th>
                  <th className="text-left py-2.5 px-3">Instrument</th>
                  <th className="text-center py-2.5 px-3">Status</th>
                  <th className="text-right py-2.5 px-3">P&L</th>
                  <th className="text-right py-2.5 px-3">Trades</th>
                </tr>
              </thead>
              <tbody>
                {strategies.map((s: Strategy, i: number) => {
                  const pnlPos = (s.totalPnl ?? 0) >= 0;
                  return (
                    <tr key={s.id} className={`border-b border-border/40 last:border-0 hover:bg-muted/20 transition-colors ${i % 2 === 0 ? "" : "bg-muted/5"}`} data-testid={`row-perf-${s.id}`}>
                      <td className="py-2.5 px-4 font-medium">{s.name}</td>
                      <td className="py-2.5 px-3 text-muted-foreground">{s.instrument}</td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge variant={s.isActive ? "default" : "secondary"} className="text-[10px] px-1.5">
                          {s.isActive ? "Running" : "Stopped"}
                        </Badge>
                      </td>
                      <td className={`py-2.5 px-3 text-right tabular-nums font-semibold ${pnlPos ? "text-emerald-500" : "text-red-400"}`}>
                        {pnlPos ? "+" : "−"}₹{Math.abs(s.totalPnl ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-muted-foreground">{s.totalTrades ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        )}
      </Card>

      {/* ── Backtest locked notice for non-admins ── */}
      {!isAdmin && (
        <Card className="border-dashed border-border/50">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-muted shrink-0">
              <Lock className="w-5 h-5 text-muted-foreground" />
            </div>
            <div>
              <p className="text-sm font-semibold">Backtesting is admin-only</p>
              <p className="text-xs text-muted-foreground">Historical strategy simulations and equity curves are available to administrators only.</p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
