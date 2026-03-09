import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { TrendingUp, TrendingDown, RefreshCw, Database, Activity, Plug, Wifi, WifiOff } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import type { MarketData } from "@shared/schema";

const INTERVALS = [
  { label: "1 min",  value: "minute" },
  { label: "5 min",  value: "5minute" },
  { label: "15 min", value: "15minute" },
  { label: "60 min", value: "60minute" },
  { label: "Daily",  value: "day" },
];

const SYMBOLS = ["NIFTY 50", "NIFTY BANK"];

interface LiveTick {
  symbol: string;
  exchange: string;
  ltp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  change: number;
  changePct: number;
  volume: number;
  oi: number;
  timestamp: string;
}

function LiveBadge({ connected }: { connected: boolean }) {
  return (
    <Badge
      variant={connected ? "default" : "secondary"}
      className={`flex items-center gap-1.5 text-xs ${connected ? "bg-emerald-600 hover:bg-emerald-600" : ""}`}
      data-testid="badge-live-status"
    >
      {connected ? (
        <>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
          LIVE
        </>
      ) : (
        <>
          <WifiOff className="w-3 h-3" />
          Offline
        </>
      )}
    </Badge>
  );
}

function QuoteCard({ tick, isLive }: { tick: LiveTick; isLive: boolean }) {
  const isUp = tick.changePct >= 0;
  return (
    <Card className={`hover-elevate transition-all duration-300 ${isLive ? "ring-1 ring-emerald-500/30" : ""}`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{tick.symbol}</p>
            <p
              className={`text-3xl font-bold tabular-nums mt-1 transition-colors duration-500`}
              data-testid={`text-ltp-${tick.symbol.replace(" ", "-")}`}
            >
              {tick.ltp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
            <div className="flex items-center gap-1 mt-1">
              {isUp
                ? <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                : <TrendingDown className="w-3.5 h-3.5 text-red-500" />}
              <span className={`text-sm font-semibold ${isUp ? "text-emerald-500" : "text-red-500"}`}>
                {isUp ? "+" : ""}{tick.change.toFixed(2)} ({isUp ? "+" : ""}{tick.changePct.toFixed(2)}%)
              </span>
            </div>
          </div>
          <div className="text-right space-y-1">
            <Badge variant="outline" className="text-xs">{tick.exchange}</Badge>
            <div className="text-xs text-muted-foreground space-y-0.5 mt-1">
              <p>H: <span className="text-emerald-500 font-medium">{tick.high.toLocaleString("en-IN")}</span></p>
              <p>L: <span className="text-red-500 font-medium">{tick.low.toLocaleString("en-IN")}</span></p>
              <p>O: {tick.open.toLocaleString("en-IN")}</p>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            Vol: {tick.volume.toLocaleString("en-IN")}
            {tick.oi > 0 && <> · OI: {tick.oi.toLocaleString("en-IN")}</>}
          </div>
          <p className="text-xs text-muted-foreground">
            {new Date(tick.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </p>
        </div>
        <div className="mt-2 h-1 rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-1000 ${isUp ? "bg-emerald-500" : "bg-red-500"}`}
            style={{
              width: `${Math.min(100, Math.abs(tick.changePct) * 10)}%`,
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

export default function MarketPage() {
  const { toast } = useToast();
  const [symbol, setSymbol] = useState("NIFTY 50");
  const [interval, setInterval] = useState("5minute");
  const [liveTicks, setLiveTicks] = useState<Record<string, LiveTick>>({});
  const [streamConnected, setStreamConnected] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);

  const { data: stats } = useQuery<any>({ queryKey: ["/api/dashboard/stats"] });
  const brokerConnected = stats?.brokerConnected;

  const { data: candles = [], isLoading: candlesLoading } = useQuery<MarketData[]>({
    queryKey: ["/api/market-data/candles", symbol, interval],
    enabled: brokerConnected,
    refetchInterval: 60000,
    queryFn: async () => {
      const res = await fetch(
        `/api/market-data/candles?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}`,
        { credentials: "include" }
      );
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
  });

  const connectStream = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }

    const es = new EventSource("/api/market-data/stream", { withCredentials: true });
    esRef.current = es;

    es.onopen = () => {
      setStreamConnected(true);
      setStreamError(null);
    };

    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "tick" && msg.data) {
          setLiveTicks(prev => ({ ...prev, ...msg.data }));
          setStreamConnected(true);
          setStreamError(null);
        } else if (msg.type === "error") {
          setStreamError(msg.message);
          setStreamConnected(false);
        }
      } catch {}
    };

    es.onerror = () => {
      setStreamConnected(false);
      es.close();
      esRef.current = null;
      setTimeout(() => {
        if (brokerConnected) connectStream();
      }, 5000);
    };
  }, [brokerConnected]);

  useEffect(() => {
    if (!brokerConnected) return;
    connectStream();
    return () => {
      esRef.current?.close();
      esRef.current = null;
    };
  }, [brokerConnected, connectStream]);

  const fetchMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/market-data/fetch");
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Market data stored", description: `Saved ${data.candles} candles and ${data.quotes} quotes` });
      queryClient.invalidateQueries({ queryKey: ["/api/market-data/candles"] });
    },
    onError: (err: any) => {
      toast({ title: "Fetch failed", description: err.message, variant: "destructive" });
    },
  });

  const chartData = candles.map(c => ({
    time: new Date(c.timestamp).toLocaleString("en-IN", {
      month: "short", day: "numeric",
      ...(interval !== "day" ? { hour: "2-digit", minute: "2-digit" } : {}),
    }),
    close: c.close,
    open: c.open,
    high: c.high,
    low: c.low,
    volume: c.volume || 0,
  }));

  const activeTicks = Object.values(liveTicks);
  const hasLive = activeTicks.length > 0;

  const selectedTick = liveTicks[symbol];
  const dayHigh = selectedTick ? selectedTick.high : (candles.length > 0 ? Math.max(...candles.map(c => c.high)) : 0);
  const dayLow = selectedTick ? selectedTick.low : (candles.length > 0 ? Math.min(...candles.map(c => c.low)) : 0);
  const firstCandle = candles[0];
  const latestCandle = candles[candles.length - 1];

  if (!brokerConnected) {
    return (
      <div className="p-6 space-y-6 overflow-auto h-full">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Market Data</h1>
          <p className="text-sm text-muted-foreground">Live Nifty and BankNifty quotes and candles from Zerodha</p>
        </div>
        <Card>
          <CardContent className="p-12 text-center">
            <Plug className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-1">Connect your broker</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Connect and login to Zerodha to fetch live market data
            </p>
            <Link href="/brokers">
              <Button><Plug className="w-4 h-4 mr-2" />Connect Broker</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight" data-testid="text-market-title">Market Data</h1>
            <p className="text-sm text-muted-foreground">NIFTY 50 &amp; NIFTY BANK — updating every 2 seconds</p>
          </div>
          <LiveBadge connected={streamConnected} />
        </div>
        <Button
          onClick={() => fetchMutation.mutate()}
          disabled={fetchMutation.isPending}
          variant="secondary"
          data-testid="button-fetch-market"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${fetchMutation.isPending ? "animate-spin" : ""}`} />
          {fetchMutation.isPending ? "Storing..." : "Store to DB"}
        </Button>
      </div>

      {streamError && (
        <Card className="border-destructive/40">
          <CardContent className="p-3 flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-destructive shrink-0" />
            <p className="text-sm text-destructive">{streamError} — reconnecting...</p>
          </CardContent>
        </Card>
      )}

      {!hasLive ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SYMBOLS.map(s => (
            <Card key={s}>
              <CardContent className="p-5">
                <Skeleton className="h-28 w-full" />
                <p className="text-xs text-center text-muted-foreground mt-2">Waiting for live data...</p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SYMBOLS.map(s => {
            const tick = liveTicks[s];
            if (!tick) return null;
            return <QuoteCard key={s} tick={tick} isLive={streamConnected} />;
          })}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="w-4 h-4" />
              Price Chart
            </CardTitle>
            <div className="flex items-center gap-2">
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="w-36 h-8 text-xs" data-testid="select-symbol">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SYMBOLS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={interval} onValueChange={setInterval}>
                <SelectTrigger className="w-24 h-8 text-xs" data-testid="select-interval">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVALS.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {(candles.length > 0 || selectedTick) && (
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground mt-1">
              <span>Open: <strong>{(selectedTick?.open || firstCandle?.open || 0).toLocaleString("en-IN")}</strong></span>
              <span>High: <strong className="text-emerald-500">{dayHigh.toLocaleString("en-IN")}</strong></span>
              <span>Low: <strong className="text-red-500">{dayLow.toLocaleString("en-IN")}</strong></span>
              <span>LTP: <strong className={selectedTick?.changePct >= 0 ? "text-emerald-500" : "text-red-500"}>
                {(selectedTick?.ltp || latestCandle?.close || 0).toLocaleString("en-IN")}
              </strong></span>
              {selectedTick && (
                <span className={selectedTick.changePct >= 0 ? "text-emerald-500" : "text-red-500"}>
                  {selectedTick.changePct >= 0 ? "+" : ""}{selectedTick.change.toFixed(2)} ({selectedTick.changePct >= 0 ? "+" : ""}{selectedTick.changePct.toFixed(2)}%)
                </span>
              )}
            </div>
          )}
        </CardHeader>
        <CardContent>
          {candlesLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : chartData.length === 0 ? (
            <div className="h-72 flex flex-col items-center justify-center gap-3">
              <Database className="w-8 h-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No candle data for {symbol} ({interval}).</p>
              <Button size="sm" onClick={() => fetchMutation.mutate()} disabled={fetchMutation.isPending}>
                <RefreshCw className="w-3.5 h-3.5 mr-2" />Store Data
              </Button>
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 10 }}
                    className="fill-muted-foreground"
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    className="fill-muted-foreground"
                    domain={["auto", "auto"]}
                    tickFormatter={v => v.toLocaleString("en-IN")}
                    width={75}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                    formatter={(val: any) => [val.toLocaleString("en-IN"), "Price"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="close"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    fill="url(#priceGradient)"
                    dot={false}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {candles.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Recent Candles — {symbol} ({interval})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left py-2 pr-4">Time</th>
                    <th className="text-right py-2 px-4">Open</th>
                    <th className="text-right py-2 px-4">High</th>
                    <th className="text-right py-2 px-4">Low</th>
                    <th className="text-right py-2 px-4">Close</th>
                    <th className="text-right py-2 pl-4">Volume</th>
                  </tr>
                </thead>
                <tbody>
                  {[...candles].reverse().slice(0, 30).map((c, i) => {
                    const bullish = c.close >= c.open;
                    return (
                      <tr key={c.id} className="border-b border-border/50 last:border-0" data-testid={`row-candle-${i}`}>
                        <td className="py-1.5 pr-4 text-muted-foreground">
                          {new Date(c.timestamp).toLocaleString("en-IN", {
                            month: "short", day: "numeric",
                            ...(interval !== "day" ? { hour: "2-digit", minute: "2-digit" } : {}),
                          })}
                        </td>
                        <td className="py-1.5 px-4 text-right tabular-nums">{c.open.toLocaleString("en-IN")}</td>
                        <td className="py-1.5 px-4 text-right tabular-nums text-emerald-500">{c.high.toLocaleString("en-IN")}</td>
                        <td className="py-1.5 px-4 text-right tabular-nums text-red-500">{c.low.toLocaleString("en-IN")}</td>
                        <td className={`py-1.5 px-4 text-right tabular-nums font-semibold ${bullish ? "text-emerald-500" : "text-red-500"}`}>
                          {c.close.toLocaleString("en-IN")}
                        </td>
                        <td className="py-1.5 pl-4 text-right tabular-nums text-muted-foreground">
                          {(c.volume || 0).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
