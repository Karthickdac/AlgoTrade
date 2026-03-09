import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendingUp, TrendingDown, Activity, BarChart3,
  Target, Layers, ArrowUpRight, ArrowDownRight,
  Plug, IndianRupee, Wallet, AlertTriangle,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell,
} from "recharts";
import { Link } from "wouter";
import type { Strategy } from "@shared/schema";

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

  const { data: positions } = useQuery<any>({
    queryKey: ["/api/zerodha/positions"],
    enabled: !!stats?.brokerConnected,
    refetchInterval: 30000,
  });

  const { data: orders } = useQuery<any>({
    queryKey: ["/api/zerodha/orders"],
    enabled: !!stats?.brokerConnected,
    refetchInterval: 30000,
  });

  const { data: strategiesList = [] } = useQuery<Strategy[]>({
    queryKey: ["/api/strategies"],
  });

  const netPositions = positions?.net || [];
  const openPositions = netPositions.filter((p: any) => p.quantity !== 0);
  const allOrders = orders || [];
  const completedOrders = allOrders.filter((o: any) => o.status === "COMPLETE");

  const positionPnlData = openPositions.map((p: any, i: number) => ({
    name: p.tradingsymbol?.length > 10 ? p.tradingsymbol.slice(0, 10) + "..." : p.tradingsymbol,
    pnl: p.pnl || 0,
    unrealised: p.unrealised || 0,
  }));

  const buyOrders = completedOrders.filter((o: any) => o.transaction_type === "BUY").length;
  const sellOrders = completedOrders.filter((o: any) => o.transaction_type === "SELL").length;
  const orderTypeData = [
    { name: "Buy", value: buyOrders },
    { name: "Sell", value: sellOrders },
  ];

  const stratPerformance = strategiesList
    .filter(s => (s.totalTrades || 0) > 0)
    .sort((a, b) => (b.totalPnl || 0) - (a.totalPnl || 0))
    .slice(0, 5)
    .map(s => ({
      name: s.name.length > 12 ? s.name.slice(0, 12) + "..." : s.name,
      pnl: s.totalPnl || 0,
      winRate: s.winRate || 0,
    }));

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

  const brokerConnected = stats?.brokerConnected;

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {brokerConnected ? "Live data from your Zerodha account" : "Connect your broker to see live data"}
          </p>
        </div>
        <Badge variant={brokerConnected ? "default" : "secondary"} data-testid="badge-broker-status">
          {brokerConnected ? (
            <><Activity className="w-3 h-3 mr-1" />Live</>
          ) : (
            <><Plug className="w-3 h-3 mr-1" />Offline</>
          )}
        </Badge>
      </div>

      {stats?.brokerError && (
        <Card className="border-amber-500/50">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-medium">Broker connection issue</p>
              <p className="text-xs text-muted-foreground">{stats.brokerError}. Please re-login from the Brokers page.</p>
            </div>
            <Link href="/brokers">
              <Button size="sm" variant="secondary">Fix</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {!brokerConnected && !stats?.brokerError && (
        <Card>
          <CardContent className="p-8 text-center">
            <Plug className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
            <h3 className="text-lg font-semibold mb-1" data-testid="text-connect-prompt">Connect your Zerodha account</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Link your Zerodha Kite account to see live positions, orders, margins, and P&L
            </p>
            <Link href="/brokers">
              <Button data-testid="button-connect-broker-cta">
                <Plug className="w-4 h-4 mr-2" />
                Connect Broker
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Today's P&L"
          value={`${(stats?.todayPnl || 0) >= 0 ? "+" : ""}${(stats?.todayPnl || 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}`}
          icon={(stats?.todayPnl || 0) >= 0 ? TrendingUp : TrendingDown}
          trend={(stats?.todayPnl || 0) >= 0 ? "up" : "down"}
          testId="text-total-pnl"
        />
        <StatCard
          title="Open Positions"
          value={`${stats?.openTrades || 0}`}
          subtitle={brokerConnected ? "From Zerodha" : "No data"}
          icon={Layers}
          trend="neutral"
          testId="text-open-positions"
        />
        <StatCard
          title="Today's Orders"
          value={`${stats?.totalTrades || 0}`}
          subtitle={`${completedOrders.length} completed`}
          icon={Target}
          trend="neutral"
          testId="text-todays-orders"
        />
        {stats?.margins ? (
          <StatCard
            title="Available Margin"
            value={`${(stats.margins.availableBalance || 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}`}
            subtitle={`Used: ${(stats.margins.usedMargin || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
            icon={Wallet}
            trend="neutral"
            testId="text-available-margin"
          />
        ) : (
          <StatCard
            title="Active Strategies"
            value={`${stats?.activeStrategies || 0}/${stats?.totalStrategies || 0}`}
            subtitle="Strategies configured"
            icon={BarChart3}
            trend="neutral"
            testId="text-active-strategies"
          />
        )}
      </div>

      {brokerConnected && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Open Positions P&L</CardTitle>
            </CardHeader>
            <CardContent>
              {positionPnlData.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={positionPnlData}>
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
                      <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                        {positionPnlData.map((entry: any, i: number) => (
                          <Cell key={i} fill={entry.pnl >= 0 ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 50%)"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center">
                  <p className="text-sm text-muted-foreground">No open positions</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Order Distribution</CardTitle>
            </CardHeader>
            <CardContent>
              {completedOrders.length > 0 ? (
                <>
                  <div className="h-64 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={orderTypeData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} dataKey="value" paddingAngle={4}>
                          <Cell fill="hsl(142, 76%, 36%)" />
                          <Cell fill="hsl(0, 84%, 50%)" />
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
                      <span className="text-xs text-muted-foreground">Buy ({buyOrders})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-sm" style={{ background: "hsl(0, 84%, 50%)" }} />
                      <span className="text-xs text-muted-foreground">Sell ({sellOrders})</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="h-64 flex items-center justify-center">
                  <p className="text-sm text-muted-foreground">No orders today</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {brokerConnected && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Positions</CardTitle>
            </CardHeader>
            <CardContent>
              {openPositions.length > 0 ? (
                <div className="space-y-2">
                  {openPositions.map((pos: any, i: number) => (
                    <div key={i} className="flex items-center justify-between gap-1 py-2 border-b border-border/50 last:border-0" data-testid={`position-row-${i}`}>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={pos.quantity > 0 ? "default" : "destructive"} className="text-xs">
                            {pos.quantity > 0 ? "LONG" : "SHORT"}
                          </Badge>
                          <span className="text-sm font-medium">{pos.tradingsymbol}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Qty: {Math.abs(pos.quantity)} | Avg: {pos.average_price?.toFixed(2)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`text-sm font-semibold tabular-nums ${(pos.pnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                          {(pos.pnl || 0) >= 0 ? "+" : ""}{pos.pnl?.toFixed(2) || "0.00"}
                        </p>
                        <p className="text-xs text-muted-foreground">LTP: {pos.last_price?.toFixed(2)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-center text-muted-foreground py-8">No open positions</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Recent Orders</CardTitle>
            </CardHeader>
            <CardContent>
              {allOrders.length > 0 ? (
                <div className="space-y-2">
                  {allOrders.slice(0, 8).map((order: any, i: number) => (
                    <div key={i} className="flex items-center justify-between gap-1 py-2 border-b border-border/50 last:border-0" data-testid={`order-row-${i}`}>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={order.transaction_type === "BUY" ? "default" : "destructive"} className="text-xs">
                            {order.transaction_type}
                          </Badge>
                          <span className="text-sm font-medium">{order.tradingsymbol}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {order.order_type} | Qty: {order.quantity} | {order.product}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold tabular-nums">
                          {order.average_price > 0 ? order.average_price.toFixed(2) : order.price?.toFixed(2) || "-"}
                        </p>
                        <Badge
                          variant={order.status === "COMPLETE" ? "secondary" : order.status === "REJECTED" ? "destructive" : "outline"}
                          className="text-xs"
                        >
                          {order.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-center text-muted-foreground py-8">No orders today</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {stratPerformance.length > 0 && (
        <Card>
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
      )}
    </div>
  );
}
