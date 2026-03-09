import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  TrendingUp, TrendingDown, RefreshCw, Database, Activity, Plug,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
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

function QuoteCard({ quote }: { quote: MarketData }) {
  const change = quote.close - quote.open;
  const changePct = (change / quote.open) * 100;
  const isUp = change >= 0;
  return (
    <Card className="hover-elevate">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{quote.symbol}</p>
            <p className="text-3xl font-bold tabular-nums mt-1" data-testid={`text-ltp-${quote.symbol.replace(" ", "-")}`}>
              {quote.close.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
            <div className="flex items-center gap-1 mt-1">
              {isUp
                ? <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                : <TrendingDown className="w-3.5 h-3.5 text-red-500" />}
              <span className={`text-sm font-semibold ${isUp ? "text-emerald-500" : "text-red-500"}`}>
                {isUp ? "+" : ""}{change.toFixed(2)} ({isUp ? "+" : ""}{changePct.toFixed(2)}%)
              </span>
            </div>
          </div>
          <div className="text-right space-y-1">
            <Badge variant={isUp ? "default" : "destructive"} className="text-xs">{quote.exchange}</Badge>
            <div className="text-xs text-muted-foreground space-y-0.5">
              <p>H: {quote.high.toLocaleString("en-IN")}</p>
              <p>L: {quote.low.toLocaleString("en-IN")}</p>
              <p>O: {quote.open.toLocaleString("en-IN")}</p>
            </div>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          {new Date(quote.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </p>
      </CardContent>
    </Card>
  );
}

export default function MarketPage() {
  const { toast } = useToast();
  const [symbol, setSymbol] = useState("NIFTY 50");
  const [interval, setInterval] = useState("5minute");

  const { data: stats } = useQuery<any>({ queryKey: ["/api/dashboard/stats"] });
  const brokerConnected = stats?.brokerConnected;

  const { data: quotes = [], isLoading: quotesLoading } = useQuery<MarketData[]>({
    queryKey: ["/api/market-data/quotes"],
    enabled: brokerConnected,
    refetchInterval: 60000,
  });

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

  const fetchMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/market-data/fetch");
      return res.json();
    },
    onSuccess: (data) => {
      toast({ title: "Market data fetched", description: `Saved ${data.saved} candles for ${data.symbols?.join(", ")}` });
      queryClient.invalidateQueries({ queryKey: ["/api/market-data/quotes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/market-data/candles"] });
    },
    onError: (err: any) => {
      toast({ title: "Fetch failed", description: err.message, variant: "destructive" });
    },
  });

  const chartData = candles.map(c => ({
    time: new Date(c.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    close: c.close,
    open: c.open,
    high: c.high,
    low: c.low,
    volume: c.volume || 0,
  }));

  const latestCandle = candles[candles.length - 1];
  const firstCandle = candles[0];
  const dayChange = latestCandle && firstCandle ? latestCandle.close - firstCandle.open : 0;
  const dayHigh = candles.length > 0 ? Math.max(...candles.map(c => c.high)) : 0;
  const dayLow = candles.length > 0 ? Math.min(...candles.map(c => c.low)) : 0;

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
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-market-title">Market Data</h1>
          <p className="text-sm text-muted-foreground">Live Nifty and BankNifty — stored in database every minute</p>
        </div>
        <Button
          onClick={() => fetchMutation.mutate()}
          disabled={fetchMutation.isPending}
          data-testid="button-fetch-market"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${fetchMutation.isPending ? "animate-spin" : ""}`} />
          {fetchMutation.isPending ? "Fetching..." : "Fetch Now"}
        </Button>
      </div>

      {quotesLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map(i => <Card key={i}><CardContent className="p-5"><Skeleton className="h-28 w-full" /></CardContent></Card>)}
        </div>
      ) : quotes.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Database className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
            <h3 className="text-base font-semibold mb-1">No quotes stored yet</h3>
            <p className="text-sm text-muted-foreground mb-3">
              Click "Fetch Now" to pull the latest quotes from Zerodha and store them
            </p>
            <Button size="sm" onClick={() => fetchMutation.mutate()} disabled={fetchMutation.isPending}>
              <RefreshCw className="w-3.5 h-3.5 mr-2" />Fetch Market Data
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quotes.map(q => <QuoteCard key={q.id} quote={q} />)}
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
          {candles.length > 0 && (
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground mt-1">
              <span>Open: <strong>{firstCandle?.open.toLocaleString("en-IN")}</strong></span>
              <span>High: <strong className="text-emerald-500">{dayHigh.toLocaleString("en-IN")}</strong></span>
              <span>Low: <strong className="text-red-500">{dayLow.toLocaleString("en-IN")}</strong></span>
              <span>Close: <strong>{latestCandle?.close.toLocaleString("en-IN")}</strong></span>
              <span className={dayChange >= 0 ? "text-emerald-500" : "text-red-500"}>
                Change: <strong>{dayChange >= 0 ? "+" : ""}{dayChange.toFixed(2)}</strong>
              </span>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {candlesLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : chartData.length === 0 ? (
            <div className="h-72 flex flex-col items-center justify-center gap-3">
              <Database className="w-8 h-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No candle data for {symbol} ({interval}). Click Fetch Now.</p>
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
                    width={72}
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
                          {new Date(c.timestamp).toLocaleString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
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
