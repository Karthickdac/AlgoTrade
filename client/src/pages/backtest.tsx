import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  Play, Trash2, ChevronDown, ChevronUp, FlaskConical, TrendingUp, Layers, Lock,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import type { Strategy, Backtest } from "@shared/schema";

const SYMBOLS = ["NIFTY 50", "NIFTY BANK"];
const INTERVALS = [
  { label: "5 min",  value: "5minute" },
  { label: "15 min", value: "15minute" },
  { label: "60 min", value: "60minute" },
  { label: "Daily",  value: "day" },
];

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}
function formatPct(n: number) {
  return (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
}

function MetricCard({ label, value, sub, positive }: { label: string; value: string; sub?: string; positive?: boolean }) {
  const color = positive === undefined ? "" : positive ? "text-emerald-500" : "text-red-500";
  return (
    <Card className="hover-elevate">
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground mb-1">{label}</p>
        <p className={`text-xl font-bold tabular-nums ${color}`}>{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );
}

function BacktestResultPanel({ bt }: { bt: Backtest }) {
  const [showTrades, setShowTrades] = useState(false);
  const trades = (bt.trades as any[]) ?? [];
  const curve = (bt.equityCurve as any[]) ?? [];

  const curveData = curve.filter((_, i) => i % Math.max(1, Math.floor(curve.length / 200)) === 0).map(p => ({
    time: new Date(p.time).toLocaleDateString("en-IN", { month: "short", day: "numeric" }),
    equity: p.equity,
    drawdown: -p.drawdown,
  }));

  const isPositive = (bt.totalPnl ?? 0) >= 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <MetricCard label="Total P&L" value={formatCurrency(bt.totalPnl ?? 0)} positive={(bt.totalPnl ?? 0) >= 0} />
        <MetricCard label="Total Return" value={formatPct(bt.totalReturn ?? 0)} positive={(bt.totalReturn ?? 0) >= 0} />
        <MetricCard label="Win Rate" value={(bt.winRate ?? 0).toFixed(1) + "%"} positive={(bt.winRate ?? 0) >= 50} />
        <MetricCard label="Total Trades" value={String(bt.totalTrades ?? 0)} />
        <MetricCard label="Max Drawdown" value={(bt.maxDrawdown ?? 0).toFixed(2) + "%"} positive={(bt.maxDrawdown ?? 0) < 10} />
        <MetricCard label="Sharpe Ratio" value={(bt.sharpeRatio ?? 0).toFixed(2)} positive={(bt.sharpeRatio ?? 0) >= 1} />
        <MetricCard label="Profit Factor" value={(bt.profitFactor ?? 0).toFixed(2)} positive={(bt.profitFactor ?? 0) >= 1} />
      </div>

      {curveData.length > 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Equity Curve</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={curveData}>
                    <defs>
                      <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={isPositive ? "#10b981" : "#ef4444"} stopOpacity={0.3} />
                        <stop offset="95%" stopColor={isPositive ? "#10b981" : "#ef4444"} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `₹${(v / 1000).toFixed(0)}k`} width={60} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "6px", fontSize: "11px" }}
                      formatter={(v: any) => [formatCurrency(v), "Equity"]}
                    />
                    <Area type="monotone" dataKey="equity" stroke={isPositive ? "#10b981" : "#ef4444"} strokeWidth={2} fill="url(#eqGrad)" dot={false} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Drawdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={curveData}>
                    <defs>
                      <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={v => v.toFixed(1) + "%"} width={50} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "6px", fontSize: "11px" }}
                      formatter={(v: any) => [(-v).toFixed(2) + "%", "Drawdown"]}
                    />
                    <Area type="monotone" dataKey="drawdown" stroke="#ef4444" strokeWidth={2} fill="url(#ddGrad)" dot={false} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {trades.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Trade Log ({trades.length} trades)</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setShowTrades(v => !v)}>
                {showTrades ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                {showTrades ? "Hide" : "Show"}
              </Button>
            </div>
          </CardHeader>
          {showTrades && (
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left py-1.5 pr-3">#</th>
                      <th className="text-left py-1.5 pr-3">Side</th>
                      {trades[0]?.contractName && <th className="text-left py-1.5 px-3">Contract</th>}
                      <th className="text-right py-1.5 px-3">Entry</th>
                      {trades[0]?.entryPremium != null && <th className="text-right py-1.5 px-3">Prem In</th>}
                      <th className="text-right py-1.5 px-3">Exit</th>
                      {trades[0]?.exitPremium != null && <th className="text-right py-1.5 px-3">Prem Out</th>}
                      <th className="text-right py-1.5 px-3">P&L</th>
                      <th className="text-right py-1.5 px-3">Return</th>
                      <th className="text-left py-1.5 pl-3">Exit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trades.slice(0, 100).map((t: any, i: number) => (
                      <tr key={i} className="border-b border-border/50 last:border-0" data-testid={`row-bt-trade-${i}`}>
                        <td className="py-1 pr-3 text-muted-foreground">{i + 1}</td>
                        <td className="py-1 pr-3">
                          <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${t.side === "BUY" ? "text-emerald-500 border-emerald-500/30" : "text-red-500 border-red-500/30"}`}>
                            {t.side}
                          </Badge>
                        </td>
                        {t.contractName && (
                          <td className="py-1 px-3 text-left font-mono text-[10px] text-amber-400">{t.contractName}</td>
                        )}
                        <td className="py-1 px-3 text-right tabular-nums">{t.entryPrice?.toLocaleString("en-IN")}</td>
                        {t.entryPremium != null && (
                          <td className="py-1 px-3 text-right tabular-nums text-blue-400">₹{t.entryPremium?.toFixed(1)}</td>
                        )}
                        <td className="py-1 px-3 text-right tabular-nums">{t.exitPrice?.toLocaleString("en-IN")}</td>
                        {t.exitPremium != null && (
                          <td className="py-1 px-3 text-right tabular-nums text-violet-400">₹{t.exitPremium?.toFixed(1)}</td>
                        )}
                        <td className={`py-1 px-3 text-right tabular-nums font-medium ${t.pnl >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                          {formatCurrency(t.pnl)}
                        </td>
                        <td className={`py-1 px-3 text-right tabular-nums ${t.pnlPct >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                          {formatPct(t.pnlPct)}
                        </td>
                        <td className="py-1 pl-3">
                          <Badge variant="secondary" className="text-[10px] px-1 py-0">{t.exitReason}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {trades.length > 100 && (
                  <p className="text-xs text-muted-foreground text-center mt-2">Showing first 100 of {trades.length} trades</p>
                )}
              </div>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  );
}

function wrColor(wr: number) {
  if (wr >= 55) return "text-emerald-400 font-bold";
  if (wr >= 45) return "text-emerald-500";
  if (wr >= 38) return "text-yellow-400";
  return "text-red-400";
}

function retColor(r: number) {
  return r >= 0 ? "text-emerald-500" : "text-red-400";
}

function SummaryTable({ backtests }: { backtests: Backtest[] }) {
  const nifty = backtests.filter(b => b.symbol === "NIFTY 50" && b.status === "completed");
  const bank  = backtests.filter(b => b.symbol === "NIFTY BANK" && b.status === "completed");
  const names = Array.from(new Set([...nifty, ...bank].map(b => b.strategyName))).sort();

  const niftyMap = Object.fromEntries(nifty.map(b => [b.strategyName, b]));
  const bankMap  = Object.fromEntries(bank.map(b  => [b.strategyName, b]));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Strategy Win Rate Comparison</h2>
        <p className="text-xs text-muted-foreground">All strategies backtested on 5 years daily data (2021–2026) · Futures mode · ₹5L capital · ATR stop</p>
      </div>
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left py-2.5 px-4 font-semibold">Strategy</th>
                <th className="text-center py-2.5 px-3 font-semibold text-blue-400" colSpan={3}>NIFTY 50</th>
                <th className="w-px bg-border" />
                <th className="text-center py-2.5 px-3 font-semibold text-violet-400" colSpan={3}>NIFTY BANK</th>
              </tr>
              <tr className="border-b border-border text-muted-foreground bg-muted/10">
                <th className="text-left py-1.5 px-4" />
                <th className="text-right py-1.5 px-3">Win Rate</th>
                <th className="text-right py-1.5 px-3">Return</th>
                <th className="text-right py-1.5 px-3">Trades</th>
                <th className="w-px bg-border" />
                <th className="text-right py-1.5 px-3">Win Rate</th>
                <th className="text-right py-1.5 px-3">Return</th>
                <th className="text-right py-1.5 px-3">Trades</th>
              </tr>
            </thead>
            <tbody>
              {names.map((name, i) => {
                const n = niftyMap[name];
                const b = bankMap[name];
                return (
                  <tr key={name} className={`border-b border-border/40 last:border-0 hover:bg-muted/20 transition-colors ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                    <td className="py-2 px-4 font-medium">{name}</td>
                    <td className={`py-2 px-3 text-right tabular-nums ${n ? wrColor(n.winRate ?? 0) : "text-muted-foreground"}`}>
                      {n ? (n.winRate ?? 0).toFixed(1) + "%" : "—"}
                    </td>
                    <td className={`py-2 px-3 text-right tabular-nums ${n ? retColor(n.totalReturn ?? 0) : "text-muted-foreground"}`}>
                      {n ? (n.totalReturn ?? 0 >= 0 ? "+" : "") + (n.totalReturn ?? 0).toFixed(1) + "%" : "—"}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-muted-foreground">{n?.totalTrades ?? "—"}</td>
                    <td className="w-px bg-border/40" />
                    <td className={`py-2 px-3 text-right tabular-nums ${b ? wrColor(b.winRate ?? 0) : "text-muted-foreground"}`}>
                      {b ? (b.winRate ?? 0).toFixed(1) + "%" : "—"}
                    </td>
                    <td className={`py-2 px-3 text-right tabular-nums ${b ? retColor(b.totalReturn ?? 0) : "text-muted-foreground"}`}>
                      {b ? (b.totalReturn ?? 0 >= 0 ? "+" : "") + (b.totalReturn ?? 0).toFixed(1) + "%" : "—"}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-muted-foreground">{b?.totalTrades ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/20">
                <td className="py-2 px-4 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Average</td>
                {[nifty, bank].map((group, gi) => {
                  const avg = (key: keyof Backtest) => {
                    const vals = group.filter(b => b[key] != null).map(b => b[key] as number);
                    return vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : 0;
                  };
                  const avgWR  = avg("winRate");
                  const avgRet = avg("totalReturn");
                  return (
                    <>
                      <td key={`wr-${gi}`} className={`py-2 px-3 text-right tabular-nums font-bold ${wrColor(avgWR)}`}>
                        {avgWR.toFixed(1)}%
                      </td>
                      <td key={`ret-${gi}`} className={`py-2 px-3 text-right tabular-nums font-bold ${retColor(avgRet)}`}>
                        {(avgRet >= 0 ? "+" : "") + avgRet.toFixed(1)}%
                      </td>
                      <td key={`tr-${gi}`} className="py-2 px-3" />
                      {gi === 0 && <td key="div" className="w-px bg-border/40" />}
                    </>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground text-center">
        Click any strategy in the history list to view full equity curve, drawdown chart and trade log.
      </p>
    </div>
  );
}

export default function BacktestPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [strategyId, setStrategyId] = useState("");
  const [symbol, setSymbol] = useState("NIFTY 50");
  const [interval, setInterval] = useState("day");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date(); d.setFullYear(d.getFullYear() - 2); return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedBt, setSelectedBt] = useState<string | null>(null);
  const [instrumentType, setInstrumentType] = useState("futures");
  const [strikeOffset, setStrikeOffset] = useState("0");
  const [expiryDays, setExpiryDays] = useState("7");

  const { data: strategies = [] } = useQuery<Strategy[]>({
    queryKey: ["/api/strategies"],
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get("strategyId");
    if (sid && strategies.length > 0) {
      const found = strategies.find((s: Strategy) => s.id === sid);
      if (found) setStrategyId(sid);
    }
  }, [strategies]);

  const { data: backtests = [], isLoading: listLoading } = useQuery<Backtest[]>({
    queryKey: ["/api/backtests"],
    refetchInterval: 3000,
  });

  const runMutation = useMutation({
    mutationFn: async () => {
      const extraParams: Record<string, any> = { instrumentType };
      if (instrumentType !== "futures") {
        extraParams.strikeOffset = parseInt(strikeOffset);
        extraParams.expiryDays = parseInt(expiryDays);
      }
      const res = await apiRequest("POST", "/api/backtests", {
        strategyId, symbol, interval,
        fromDate: new Date(fromDate).toISOString(),
        toDate: new Date(toDate).toISOString(),
        parameters: extraParams,
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/backtests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/strategies"] });
      setSelectedBt(data.id);
      toast({ title: "Backtest completed", description: `${data.totalTrades} trades · ${formatPct(data.totalReturn ?? 0)} return` });
    },
    onError: (err: any) => {
      toast({ title: "Backtest failed", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/backtests/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/backtests"] });
      setSelectedBt(null);
    },
  });

  const activeBt = backtests.find(b => b.id === selectedBt) ?? null;
  const canRun = !!strategyId && !!symbol && !!interval && !!fromDate && !!toDate;

  if (user?.role !== "admin") {
    return (
      <div className="flex flex-col items-center justify-center h-full p-10 text-center gap-4">
        <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-muted">
          <Lock className="w-8 h-8 text-muted-foreground" />
        </div>
        <div>
          <h2 className="text-lg font-semibold">Admin Access Only</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-xs">
            Backtesting is restricted to administrators. Contact your admin to request access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FlaskConical className="w-6 h-6" />
            Backtesting
          </h1>
          <p className="text-sm text-muted-foreground">Simulate strategies on historical NIFTY &amp; BankNifty data</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Strategy</label>
                <Select value={strategyId} onValueChange={setStrategyId}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-strategy">
                    <SelectValue placeholder="Select strategy..." />
                  </SelectTrigger>
                  <SelectContent>
                    {strategies.map(s => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Symbol</label>
                <Select value={symbol} onValueChange={setSymbol}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-bt-symbol">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SYMBOLS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Interval</label>
                <Select value={interval} onValueChange={setInterval}>
                  <SelectTrigger className="h-8 text-xs" data-testid="select-bt-interval">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INTERVALS.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={e => setFromDate(e.target.value)}
                  className="w-full h-8 text-xs rounded-md border border-input bg-background px-3 py-1 focus:outline-none focus:ring-1 focus:ring-ring"
                  data-testid="input-from-date"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={e => setToDate(e.target.value)}
                  className="w-full h-8 text-xs rounded-md border border-input bg-background px-3 py-1 focus:outline-none focus:ring-1 focus:ring-ring"
                  data-testid="input-to-date"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Layers className="w-3 h-3" /> Instrument
                </label>
                <Select value={instrumentType} onValueChange={setInstrumentType} data-testid="select-instrument-type">
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="futures">
                      <span className="flex items-center gap-1.5"><TrendingUp className="w-3 h-3" /> Futures (F&amp;O)</span>
                    </SelectItem>
                    <SelectItem value="buy_options">Options — Buy (CE/PE)</SelectItem>
                    <SelectItem value="sell_options">Options — Sell (Short Premium)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {instrumentType !== "futures" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Strike</label>
                    <Select value={strikeOffset} onValueChange={setStrikeOffset} data-testid="select-strike-offset">
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">ATM (At the Money)</SelectItem>
                        <SelectItem value="1">1 OTM</SelectItem>
                        <SelectItem value="2">2 OTM</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Expiry</label>
                    <Select value={expiryDays} onValueChange={setExpiryDays} data-testid="select-expiry">
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="7">Weekly (7 days)</SelectItem>
                        <SelectItem value="30">Monthly (30 days)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}

              <Button
                className="w-full"
                onClick={() => runMutation.mutate()}
                disabled={!canRun || runMutation.isPending}
                data-testid="button-run-backtest"
              >
                <Play className={`w-4 h-4 mr-2 ${runMutation.isPending ? "animate-pulse" : ""}`} />
                {runMutation.isPending ? "Running..." : "Run Backtest"}
              </Button>

              <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
                Capital ₹5,00,000 · 1.5% risk/trade · ATR stop
                {instrumentType !== "futures" ? " · Black-Scholes pricing" : ""}
              </p>
            </CardContent>
          </Card>

          {backtests.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground uppercase tracking-wider">History</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="space-y-0">
                  {backtests.map((bt, i) => {
                    const isActive = bt.id === activeBt?.id;
                    const pnlPos = (bt.totalPnl ?? 0) >= 0;
                    return (
                      <div
                        key={bt.id}
                        className={`flex items-center gap-2 px-3 py-2 cursor-pointer border-b last:border-0 border-border/50 hover:bg-muted/50 transition-colors ${isActive ? "bg-muted" : ""}`}
                        onClick={() => setSelectedBt(bt.id)}
                        data-testid={`row-backtest-${i}`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium truncate">{bt.strategyName}</p>
                          <p className="text-[10px] text-muted-foreground">{bt.symbol} · {bt.interval}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`text-xs font-semibold tabular-nums ${pnlPos ? "text-emerald-500" : "text-red-500"}`}>
                            {formatPct(bt.totalReturn ?? 0)}
                          </p>
                          <Badge variant={bt.status === "completed" ? "secondary" : bt.status === "running" ? "default" : "destructive"} className="text-[9px] px-1 py-0">
                            {bt.status}
                          </Badge>
                        </div>
                        <Button
                          variant="ghost" size="icon"
                          className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100"
                          onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(bt.id); }}
                          data-testid={`button-delete-bt-${i}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-3">
          {!activeBt && (
            backtests.length > 0 ? (
              <SummaryTable backtests={backtests} />
            ) : (
              <Card className="h-full">
                <CardContent className="h-full flex flex-col items-center justify-center py-20">
                  <FlaskConical className="w-12 h-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-1">No backtest selected</h3>
                  <p className="text-sm text-muted-foreground text-center max-w-sm">
                    Choose a strategy, symbol, interval and date range on the left, then click Run Backtest to simulate performance on historical data.
                  </p>
                </CardContent>
              </Card>
            )
          )}

          {activeBt && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold">{activeBt.strategyName}</h2>
                    <Badge variant={activeBt.status === "completed" ? "secondary" : activeBt.status === "running" ? "default" : "destructive"}>
                      {activeBt.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {activeBt.symbol} · {activeBt.interval} ·{" "}
                    {(activeBt.parameters as any)?.instrumentType === "buy_options" ? "Options Buy · " :
                     (activeBt.parameters as any)?.instrumentType === "sell_options" ? "Options Sell · " :
                     "Futures · "}
                    {new Date(activeBt.fromDate).toLocaleDateString("en-IN")} → {new Date(activeBt.toDate).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <Button
                  variant="ghost" size="sm"
                  onClick={() => deleteMutation.mutate(activeBt.id)}
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 className="w-4 h-4 mr-1.5" />Delete
                </Button>
              </div>

              {activeBt.status === "running" && (
                <Card>
                  <CardContent className="py-8 text-center">
                    <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">Running backtest...</p>
                  </CardContent>
                </Card>
              )}

              {activeBt.status === "completed" && (activeBt.totalTrades ?? 0) === 0 && (
                <Card>
                  <CardContent className="py-10 text-center">
                    <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
                    <h3 className="font-semibold mb-1">No trades generated</h3>
                    <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                      The strategy produced no signals for this period. Try a different date range, interval, or symbol. For intraday intervals, make sure you've stored candle data first.
                    </p>
                  </CardContent>
                </Card>
              )}

              {activeBt.status === "completed" && (activeBt.totalTrades ?? 0) > 0 && (
                <BacktestResultPanel bt={activeBt} />
              )}

              {activeBt.status === "failed" && (
                <Card className="border-destructive/40">
                  <CardContent className="py-8 text-center">
                    <AlertTriangle className="w-8 h-8 text-destructive mx-auto mb-3" />
                    <p className="text-sm text-destructive">Backtest failed. Try a different configuration.</p>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
