import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, TrendingDown, RefreshCw, Database, Plug, WifiOff, Layers } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import { useTheme } from "@/lib/theme";
import type { MarketData } from "@shared/schema";
import {
  createChart,
  CrosshairMode,
  ColorType,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type HistogramData,
  type LineData,
} from "lightweight-charts";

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
  source: "nse" | "zerodha";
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

function toUnixSec(ts: string | Date): number {
  return Math.floor(new Date(ts).getTime() / 1000);
}

function computeEma(data: { time: number; value: number }[], period: number): LineData[] {
  if (data.length === 0) return [];
  const k = 2 / (period + 1);
  let ema = data[0].value;
  const result: LineData[] = [];
  for (let i = 0; i < data.length; i++) {
    if (i === 0) {
      ema = data[i].value;
    } else {
      ema = data[i].value * k + ema * (1 - k);
    }
    if (i >= period - 1) {
      result.push({ time: data[i].time as any, value: parseFloat(ema.toFixed(2)) });
    }
  }
  return result;
}

function getChartColors(theme: string) {
  const dark = theme === "dark";
  return {
    background: dark ? "#0f1117" : "#ffffff",
    text: dark ? "#94a3b8" : "#64748b",
    grid: dark ? "#1e293b" : "#f1f5f9",
    border: dark ? "#1e293b" : "#e2e8f0",
    crosshair: dark ? "#475569" : "#94a3b8",
    upColor: "#10b981",
    downColor: "#ef4444",
    upWick: "#10b981",
    downWick: "#ef4444",
    upVolume: "rgba(16,185,129,0.35)",
    downVolume: "rgba(239,68,68,0.35)",
    ema9: "#f59e0b",
    ema21: "#818cf8",
  };
}

interface TradingChartProps {
  candles: MarketData[];
  liveTick?: LiveTick;
  isLoading: boolean;
}

function TradingChart({ candles, liveTick, isLoading }: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ema9Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const ema21Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const { theme } = useTheme();

  const buildCandleData = useCallback((): CandlestickData[] => {
    const seen = new Set<number>();
    const sorted = candles
      .map(c => ({
        time: toUnixSec(c.timestamp) as any,
        open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close),
      }))
      .filter(c => { if (seen.has(c.time)) return false; seen.add(c.time); return true; })
      .sort((a, b) => a.time - b.time);

    // Yahoo Finance returns today's incomplete bars with the same session-level open/high/low
    // for every 5-minute bar. Detect runs where open+high+low are identical and collapse
    // them into a single candle (the latest close) to avoid solid-block visual artifacts.
    const result: typeof sorted = [];
    for (const c of sorted) {
      const prev = result[result.length - 1];
      if (
        prev &&
        Math.abs(prev.open - c.open) < 0.01 &&
        Math.abs(prev.high - c.high) < 0.01 &&
        Math.abs(prev.low - c.low) < 0.01
      ) {
        result[result.length - 1] = c; // replace with latest (most recent close)
      } else {
        result.push(c);
      }
    }
    return result;
  }, [candles]);

  const buildVolumeData = useCallback((): HistogramData[] => {
    const seen = new Set<number>();
    const colors = getChartColors(theme);
    return candles
      .map(c => ({
        time: toUnixSec(c.timestamp) as any,
        value: c.volume || 0,
        color: c.close >= c.open ? colors.upVolume : colors.downVolume,
      }))
      .filter(c => { if (seen.has(c.time)) return false; seen.add(c.time); return true; })
      .sort((a, b) => a.time - b.time);
  }, [candles, theme]);

  useEffect(() => {
    if (!containerRef.current) return;
    const colors = getChartColors(theme);

    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: colors.background },
        textColor: colors.text,
        fontFamily: "Inter, system-ui, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: colors.grid },
        horzLines: { color: colors.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: colors.crosshair, width: 1, style: 2, labelBackgroundColor: "#1e293b" },
        horzLine: { color: colors.crosshair, width: 1, style: 2, labelBackgroundColor: "#1e293b" },
      },
      rightPriceScale: {
        borderColor: colors.border,
        scaleMargins: { top: 0.08, bottom: 0.28 },
      },
      timeScale: {
        borderColor: colors.border,
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 8,
        fixLeftEdge: true,
      },
      handleScroll: true,
      handleScale: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: colors.upColor,
      downColor: colors.downColor,
      borderUpColor: colors.upColor,
      borderDownColor: colors.downColor,
      wickUpColor: colors.upWick,
      wickDownColor: colors.downWick,
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
    });

    const ema9Series = chart.addSeries(LineSeries, {
      color: colors.ema9,
      lineWidth: 1,
      title: "EMA 9",
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    });

    const ema21Series = chart.addSeries(LineSeries, {
      color: colors.ema21,
      lineWidth: 1,
      title: "EMA 21",
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema9Ref.current = ema9Series;
    ema21Ref.current = ema21Series;

    return () => {
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ema9Ref.current = null;
      ema21Ref.current = null;
    };
  }, [theme]);

  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;
    const candleData = buildCandleData();
    const volumeData = buildVolumeData();
    candleSeriesRef.current.setData(candleData);
    volumeSeriesRef.current.setData(volumeData);

    if (ema9Ref.current && ema21Ref.current) {
      const closes = candleData.map(c => ({ time: c.time as number, value: c.close }));
      ema9Ref.current.setData(computeEma(closes, 9));
      ema21Ref.current.setData(computeEma(closes, 21));
    }

    if (candleData.length > 0) {
      chartRef.current?.timeScale().fitContent();
    }
  }, [buildCandleData, buildVolumeData]);

  useEffect(() => {
    if (!liveTick || !candleSeriesRef.current || !volumeSeriesRef.current) return;
    const t = toUnixSec(liveTick.timestamp) as any;
    const colors = getChartColors(theme);
    candleSeriesRef.current.update({
      time: t, open: liveTick.open, high: liveTick.high,
      low: liveTick.low, close: liveTick.ltp,
    });
    volumeSeriesRef.current.update({
      time: t, value: liveTick.volume || 0,
      color: liveTick.ltp >= liveTick.open ? colors.upVolume : colors.downVolume,
    });
  }, [liveTick, theme]);

  return (
    <div className="relative w-full h-full">
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" />
            <p className="text-xs text-muted-foreground">Loading chart data…</p>
          </div>
        </div>
      )}
      <div
        ref={containerRef}
        className="w-full h-full"
        data-testid="chart-tradingview"
      />
    </div>
  );
}

function QuoteRow({ tick, isLive }: { tick: LiveTick; isLive: boolean }) {
  const isUp = tick.changePct >= 0;
  return (
    <div
      className={`flex items-center justify-between gap-4 px-4 py-3 rounded-lg border transition-all duration-300 ${isLive ? "border-emerald-500/20 bg-emerald-500/5" : "border-border bg-muted/30"}`}
      data-testid={`quote-card-${tick.symbol.replace(" ", "-")}`}
    >
      <div className="flex items-center gap-3">
        <div className={`w-2 h-2 rounded-full ${isLive ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"}`} />
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">{tick.symbol}</p>
          <p className="text-xl font-bold tabular-nums leading-tight" data-testid={`text-ltp-${tick.symbol.replace(" ", "-")}`}>
            {tick.ltp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className={`flex items-center gap-1 text-sm font-semibold ${isUp ? "text-emerald-500" : "text-red-500"}`}>
          {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
          {isUp ? "+" : ""}{tick.change.toFixed(2)} ({isUp ? "+" : ""}{tick.changePct.toFixed(2)}%)
        </div>
      </div>
      <div className="hidden sm:flex items-center gap-5 text-xs text-muted-foreground">
        <span>O: <span className="text-foreground font-medium">{tick.open.toLocaleString("en-IN")}</span></span>
        <span>H: <span className="text-emerald-500 font-medium">{tick.high.toLocaleString("en-IN")}</span></span>
        <span>L: <span className="text-red-500 font-medium">{tick.low.toLocaleString("en-IN")}</span></span>
        <span>Vol: <span className="text-foreground font-medium">{tick.volume.toLocaleString("en-IN")}</span></span>
        {tick.oi > 0 && <span>OI: <span className="text-foreground font-medium">{tick.oi.toLocaleString("en-IN")}</span></span>}
        <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${tick.source === "zerodha" ? "text-blue-400 border-blue-500/30" : "text-orange-400 border-orange-500/30"}`}>
          {tick.source === "zerodha" ? "Zerodha" : "NSE"}
        </Badge>
      </div>
    </div>
  );
}

export default function MarketPage() {
  const { toast } = useToast();
  const [symbol, setSymbol] = useState("NIFTY 50");
  const [interval, setInterval] = useState("5minute");
  const [liveTicks, setLiveTicks] = useState<Record<string, LiveTick>>({});
  const [streamConnected, setStreamConnected] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  const { data: stats } = useQuery<any>({ queryKey: ["/api/dashboard/stats"] });
  const brokerConnected = stats?.brokerConnected;

  const { data: candles = [], isLoading: candlesLoading } = useQuery<MarketData[]>({
    queryKey: ["/api/market-data/candles", symbol, interval],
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
    if (esRef.current) { esRef.current.close(); esRef.current = null; }
    const es = new EventSource("/api/market-data/stream", { withCredentials: true });
    esRef.current = es;
    es.onopen = () => setStreamConnected(true);
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "tick" && msg.data) {
          setLiveTicks(prev => ({ ...prev, ...msg.data }));
          setStreamConnected(true);
        }
      } catch {}
    };
    es.onerror = () => {
      setStreamConnected(false);
      es.close();
      esRef.current = null;
      setTimeout(connectStream, 6000);
    };
  }, []);

  useEffect(() => {
    connectStream();
    return () => { esRef.current?.close(); esRef.current = null; };
  }, [connectStream]);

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

  const activeTicks = Object.values(liveTicks);
  const selectedTick = liveTicks[symbol];
  const latestCandle = candles[candles.length - 1];
  const ltp = selectedTick?.ltp ?? latestCandle?.close ?? 0;
  const change = selectedTick?.change ?? 0;
  const changePct = selectedTick?.changePct ?? 0;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-5 pt-5 pb-3 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-xl font-bold tracking-tight" data-testid="text-market-title">Charts</h1>
              <p className="text-xs text-muted-foreground">NSE live data · TradingView-style charting</p>
            </div>
            <Badge
              variant={streamConnected ? "default" : "secondary"}
              className={`flex items-center gap-1.5 text-[10px] px-2 py-0.5 ${streamConnected ? "bg-emerald-600 hover:bg-emerald-600" : ""}`}
              data-testid="badge-live-status"
            >
              {streamConnected ? (
                <><span className="relative flex h-1.5 w-1.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" /><span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" /></span>LIVE</>
              ) : (
                <><WifiOff className="w-2.5 h-2.5" />Offline</>
              )}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            {!brokerConnected && (
              <Link href="/brokers">
                <Button variant="ghost" size="sm" className="text-muted-foreground text-xs">
                  <Plug className="w-3.5 h-3.5 mr-1.5" />Connect Broker
                </Button>
              </Link>
            )}
            <Button
              onClick={() => fetchMutation.mutate()}
              disabled={fetchMutation.isPending}
              variant="secondary"
              size="sm"
              data-testid="button-fetch-market"
            >
              <Database className={`w-3.5 h-3.5 mr-1.5 ${fetchMutation.isPending ? "animate-spin" : ""}`} />
              {fetchMutation.isPending ? "Storing..." : "Store to DB"}
            </Button>
          </div>
        </div>

        {activeTicks.length > 0 && (
          <div className="flex flex-col gap-2">
            {SYMBOLS.map(s => {
              const tick = liveTicks[s];
              if (!tick) return null;
              return <QuoteRow key={s} tick={tick} isLive={streamConnected} />;
            })}
          </div>
        )}
      </div>

      <Card className="mx-5 mb-5 flex-1 flex flex-col overflow-hidden min-h-0">
        <CardHeader className="px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Select value={symbol} onValueChange={setSymbol}>
                  <SelectTrigger className="w-32 h-8 text-xs font-semibold" data-testid="select-symbol">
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

              {(candles.length > 0 || selectedTick) && (
                <div className="hidden sm:flex items-center gap-3 text-xs text-muted-foreground">
                  <span>O: <strong className="text-foreground">{(selectedTick?.open || latestCandle?.open || 0).toLocaleString("en-IN")}</strong></span>
                  <span>H: <strong className="text-emerald-500">{(selectedTick?.high || latestCandle?.high || 0).toLocaleString("en-IN")}</strong></span>
                  <span>L: <strong className="text-red-500">{(selectedTick?.low || latestCandle?.low || 0).toLocaleString("en-IN")}</strong></span>
                  <span>LTP: <strong className={changePct >= 0 ? "text-emerald-500" : "text-red-500"}>{ltp.toLocaleString("en-IN")}</strong></span>
                  {selectedTick && (
                    <span className={`font-semibold ${changePct >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                      {changePct >= 0 ? "+" : ""}{change.toFixed(2)} ({changePct >= 0 ? "+" : ""}{changePct.toFixed(2)}%)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="inline-block w-5 h-0.5 bg-amber-400" />EMA 9
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-5 h-0.5 bg-indigo-400" />EMA 21
              </span>
              <Layers className="w-3.5 h-3.5 ml-1" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 flex-1 overflow-hidden flex flex-col">
          {candles.length === 0 && !candlesLoading ? (
            <div className="h-full flex flex-col items-center justify-center gap-4">
              <Database className="w-10 h-10 text-muted-foreground/50" />
              <div className="text-center">
                <p className="text-sm font-medium">No chart data yet</p>
                <p className="text-xs text-muted-foreground mt-1">Store market data to display the chart for {symbol} ({INTERVALS.find(i => i.value === interval)?.label})</p>
              </div>
              <Button size="sm" onClick={() => fetchMutation.mutate()} disabled={fetchMutation.isPending}>
                <RefreshCw className={`w-3.5 h-3.5 mr-2 ${fetchMutation.isPending ? "animate-spin" : ""}`} />
                {fetchMutation.isPending ? "Fetching..." : "Fetch & Store Data"}
              </Button>
            </div>
          ) : (
            <TradingChart
              key={`${symbol}-${interval}`}
              candles={candles}
              liveTick={selectedTick}
              isLoading={candlesLoading}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
