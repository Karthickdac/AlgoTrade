import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendingUp, TrendingDown, Activity, BarChart3,
  Target, Layers, ArrowUpRight, ArrowDownRight,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell,
} from "recharts";
import type { Trade, Strategy } from "@shared/schema";

const COLORS = ["hsl(142, 76%, 36%)", "hsl(0, 84%, 60%)", "hsl(217, 91%, 60%)", "hsl(35, 91%, 50%)", "hsl(271, 91%, 55%)"];

function StatCard({ title, value, subtitle, icon: Icon, trend, testId }: {
  title: string; value: string; subtitle?: string; icon: any; trend?: "up" | "down" | "neutral"; testId: string;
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

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery<any>({
    queryKey: ["/api/dashboard/stats"],
  });

  const { data: trades = [], isLoading: tradesLoading } = useQuery<Trade[]>({
    queryKey: ["/api/trades"],
  });

  const { data: strategiesList = [] } = useQuery<Strategy[]>({
    queryKey: ["/api/strategies"],
  });

  const equityData = trades
    .filter(t => t.status === "closed")
    .sort((a, b) => new Date(a.entryTime).getTime() - new Date(b.entryTime).getTime())
    .reduce((acc: any[], trade, i) => {
      const prevEquity = acc.length > 0 ? acc[acc.length - 1].equity : 500000;
      acc.push({
        name: `T${i + 1}`,
        equity: Math.round(prevEquity + (trade.pnl || 0)),
        pnl: trade.pnl || 0,
      });
      return acc;
    }, []);

  const stratPerformance = strategiesList
    .filter(s => (s.totalTrades || 0) > 0)
    .sort((a, b) => (b.totalPnl || 0) - (a.totalPnl || 0))
    .slice(0, 5)
    .map(s => ({
      name: s.name.length > 12 ? s.name.slice(0, 12) + "..." : s.name,
      pnl: s.totalPnl || 0,
      winRate: s.winRate || 0,
    }));

  const winLossData = [
    { name: "Wins", value: trades.filter(t => t.status === "closed" && (t.pnl || 0) > 0).length },
    { name: "Losses", value: trades.filter(t => t.status === "closed" && (t.pnl || 0) <= 0).length },
  ];

  const recentTrades = trades.slice(0, 8);

  if (statsLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i}><CardContent className="p-5"><Skeleton className="h-20 w-full" /></CardContent></Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Real-time trading performance overview</p>
        </div>
        <Badge variant="secondary" data-testid="badge-market-status">
          <Activity className="w-3 h-3 mr-1" />
          Market Open
        </Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total P&L"
          value={`${stats?.totalPnl >= 0 ? "+" : ""}${stats?.totalPnl?.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }) || "0"}`}
          subtitle={`Today: ${stats?.todayPnl >= 0 ? "+" : ""}${stats?.todayPnl?.toFixed(0) || "0"}`}
          icon={stats?.totalPnl >= 0 ? TrendingUp : TrendingDown}
          trend={stats?.totalPnl >= 0 ? "up" : "down"}
          testId="text-total-pnl"
        />
        <StatCard
          title="Win Rate"
          value={`${stats?.winRate || 0}%`}
          subtitle={`${stats?.totalTrades || 0} total trades`}
          icon={Target}
          trend={(stats?.winRate || 0) > 50 ? "up" : "down"}
          testId="text-win-rate"
        />
        <StatCard
          title="Open Positions"
          value={`${stats?.openTrades || 0}`}
          subtitle="Active right now"
          icon={Layers}
          trend="neutral"
          testId="text-open-positions"
        />
        <StatCard
          title="Active Strategies"
          value={`${stats?.activeStrategies || 0}/${stats?.totalStrategies || 0}`}
          subtitle="Strategies running"
          icon={BarChart3}
          trend="neutral"
          testId="text-active-strategies"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Equity Curve</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equityData}>
                  <defs>
                    <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(217, 91%, 60%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(217, 91%, 60%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Area type="monotone" dataKey="equity" stroke="hsl(217, 91%, 60%)" fill="url(#equityGradient)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Win/Loss Ratio</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={winLossData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} dataKey="value" paddingAngle={4}>
                    {winLossData.map((_, i) => (
                      <Cell key={i} fill={i === 0 ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 50%)"} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-center gap-4 -mt-2">
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm" style={{ background: "hsl(142, 76%, 36%)" }} />
                <span className="text-xs text-muted-foreground">Wins ({winLossData[0]?.value})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-sm" style={{ background: "hsl(0, 84%, 50%)" }} />
                <span className="text-xs text-muted-foreground">Losses ({winLossData[1]?.value})</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Strategy Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stratPerformance} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis type="number" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="pnl" radius={[0, 4, 4, 0]}>
                    {stratPerformance.map((entry, i) => (
                      <Cell key={i} fill={entry.pnl >= 0 ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 50%)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Recent Trades</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {recentTrades.map((trade) => (
                <div key={trade.id} className="flex items-center justify-between gap-1 py-1.5 border-b border-border/50 last:border-0" data-testid={`trade-row-${trade.id}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant={trade.side === "BUY" ? "default" : "destructive"} className="text-xs">
                        {trade.side}
                      </Badge>
                      <span className="text-sm font-medium">{trade.instrument}</span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{trade.strategyName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-semibold tabular-nums ${(trade.pnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                      {(trade.pnl || 0) >= 0 ? "+" : ""}{trade.pnl?.toFixed(0) || "0"}
                    </p>
                    <Badge variant="outline" className="text-xs">{trade.status}</Badge>
                  </div>
                </div>
              ))}
              {recentTrades.length === 0 && (
                <p className="text-sm text-center text-muted-foreground py-8">No trades yet</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
