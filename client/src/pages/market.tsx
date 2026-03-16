import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  TrendingUp, TrendingDown, RefreshCw, Database, Plug, Layers,
  Search, ArrowUpDown, ArrowUp, ArrowDown, BarChart2, Activity,
  ChevronUp, ChevronDown, Plus, ShoppingCart, Minus, BookOpen, X,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link } from "wouter";
import { useTheme } from "@/lib/theme";
import type { MarketData } from "@shared/schema";
import {
  createChart, CrosshairMode, ColorType,
  CandlestickSeries, HistogramSeries, LineSeries,
  type IChartApi, type ISeriesApi,
  type CandlestickData, type HistogramData, type LineData,
} from "lightweight-charts";

// ─── Types ────────────────────────────────────────────────────────────────────

interface NseStock {
  symbol: string; name: string; sector: string;
  ltp: number; open: number; high: number; low: number;
  prevClose: number; change: number; changePct: number;
  volume: number; marketCap: number; week52High: number; week52Low: number;
}

interface WatchlistItem { id: string; tradingsymbol: string; exchange: string; }

interface OrderForm {
  tradingsymbol: string; exchange: string;
  transaction_type: "BUY" | "SELL";
  order_type: "MARKET" | "LIMIT" | "SL";
  product: "CNC" | "MIS";
  quantity: string; price: string; trigger_price: string;
}

type SortKey = "symbol" | "ltp" | "changePct" | "volume" | "marketCap" | "high" | "low";
type SortDir = "asc" | "desc";
type FilterMode = "all" | "gainers" | "losers" | "active";

// ─── Chart helpers ────────────────────────────────────────────────────────────

const INTERVALS = [
  { label: "1 min", value: "minute" }, { label: "5 min", value: "5minute" },
  { label: "15 min", value: "15minute" }, { label: "60 min", value: "60minute" },
  { label: "Daily", value: "day" },
];
const SYMBOLS = ["NIFTY 50", "NIFTY BANK"];

interface LiveTick {
  symbol: string; exchange: string; source: "nse" | "zerodha";
  ltp: number; open: number; high: number; low: number;
  close: number; change: number; changePct: number;
  volume: number; oi: number; timestamp: string;
}

function toUnixSec(ts: string | Date) { return Math.floor(new Date(ts).getTime() / 1000); }

function computeEma(data: { time: number; value: number }[], period: number): LineData[] {
  if (!data.length) return [];
  const k = 2 / (period + 1); let ema = data[0].value;
  return data.map((d, i) => {
    ema = i === 0 ? d.value : d.value * k + ema * (1 - k);
    return i >= period - 1 ? { time: d.time as any, value: parseFloat(ema.toFixed(2)) } : null;
  }).filter(Boolean) as LineData[];
}

function getColors(theme: string) {
  const dark = theme === "dark";
  return {
    background: dark ? "#0f1117" : "#ffffff", text: dark ? "#94a3b8" : "#64748b",
    grid: dark ? "#1e293b" : "#f1f5f9", border: dark ? "#1e293b" : "#e2e8f0",
    crosshair: dark ? "#475569" : "#94a3b8",
    upColor: "#10b981", downColor: "#ef4444",
    upVolume: "rgba(16,185,129,0.35)", downVolume: "rgba(239,68,68,0.35)",
    ema9: "#f59e0b", ema21: "#818cf8",
  };
}

function TradingChart({ candles, liveTick, isLoading }: { candles: MarketData[]; liveTick?: LiveTick; isLoading: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ema9Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const ema21Ref = useRef<ISeriesApi<"Line"> | null>(null);
  const { theme } = useTheme();

  const buildCandles = useCallback((): CandlestickData[] => {
    const seen = new Set<number>();
    const sorted = candles
      .map(c => ({ time: toUnixSec(c.timestamp) as any, open: +c.open, high: +c.high, low: +c.low, close: +c.close }))
      .filter(c => { if (seen.has(c.time)) return false; seen.add(c.time); return true; })
      .sort((a, b) => a.time - b.time);
    const result: typeof sorted = [];
    for (const c of sorted) {
      const prev = result[result.length - 1];
      if (prev && Math.abs(prev.open - c.open) < 0.01 && Math.abs(prev.high - c.high) < 0.01)
        result[result.length - 1] = c;
      else result.push(c);
    }
    return result;
  }, [candles]);

  const buildVol = useCallback((): HistogramData[] => {
    const seen = new Set<number>(); const cols = getColors(theme);
    return candles
      .map(c => ({ time: toUnixSec(c.timestamp) as any, value: c.volume || 0, color: c.close >= c.open ? cols.upVolume : cols.downVolume }))
      .filter(c => { if (seen.has(c.time)) return false; seen.add(c.time); return true; })
      .sort((a, b) => a.time - b.time);
  }, [candles, theme]);

  useEffect(() => {
    if (!containerRef.current) return;
    const cols = getColors(theme);
    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: cols.background }, textColor: cols.text, fontFamily: "Inter, system-ui, sans-serif", fontSize: 11 },
      grid: { vertLines: { color: cols.grid }, horzLines: { color: cols.grid } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: cols.crosshair, width: 1, style: 2, labelBackgroundColor: "#1e293b" }, horzLine: { color: cols.crosshair, width: 1, style: 2, labelBackgroundColor: "#1e293b" } },
      rightPriceScale: { borderColor: cols.border, scaleMargins: { top: 0.08, bottom: 0.28 } },
      timeScale: { borderColor: cols.border, timeVisible: true, secondsVisible: false, barSpacing: 8, fixLeftEdge: true },
    });
    const cs = chart.addSeries(CandlestickSeries, { upColor: cols.upColor, downColor: cols.downColor, borderUpColor: cols.upColor, borderDownColor: cols.downColor, wickUpColor: cols.upColor, wickDownColor: cols.downColor });
    const vs = chart.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceScaleId: "volume" });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
    const e9 = chart.addSeries(LineSeries, { color: cols.ema9, lineWidth: 1, title: "EMA 9", priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false });
    const e21 = chart.addSeries(LineSeries, { color: cols.ema21, lineWidth: 1, title: "EMA 21", priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false });
    chartRef.current = chart; candleRef.current = cs; volRef.current = vs; ema9Ref.current = e9; ema21Ref.current = e21;
    return () => { chart.remove(); chartRef.current = null; };
  }, [theme]);

  useEffect(() => {
    if (!candleRef.current || !volRef.current) return;
    const cd = buildCandles(); const vd = buildVol();
    candleRef.current.setData(cd); volRef.current.setData(vd);
    if (ema9Ref.current && ema21Ref.current) {
      const closes = cd.map(c => ({ time: c.time as number, value: c.close }));
      ema9Ref.current.setData(computeEma(closes, 9)); ema21Ref.current.setData(computeEma(closes, 21));
    }
    if (cd.length > 0) chartRef.current?.timeScale().fitContent();
  }, [buildCandles, buildVol]);

  useEffect(() => {
    if (!liveTick || !candleRef.current || !volRef.current) return;
    const t = toUnixSec(liveTick.timestamp) as any;
    const cols = getColors(theme);
    candleRef.current.update({ time: t, open: liveTick.open, high: liveTick.high, low: liveTick.low, close: liveTick.ltp });
    volRef.current.update({ time: t, value: liveTick.volume || 0, color: liveTick.ltp >= liveTick.open ? cols.upVolume : cols.downVolume });
  }, [liveTick, theme]);

  return (
    <div className="relative w-full h-full">
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" />
            <p className="text-xs text-muted-foreground">Loading chart…</p>
          </div>
        </div>
      )}
      <div ref={containerRef} className="w-full h-full" data-testid="chart-tradingview" />
    </div>
  );
}

// ─── Order Dialog ─────────────────────────────────────────────────────────────

const EMPTY_ORDER: OrderForm = {
  tradingsymbol: "", exchange: "NSE",
  transaction_type: "BUY", order_type: "MARKET", product: "CNC",
  quantity: "", price: "", trigger_price: "",
};

function OrderDialog({ stock, side, onClose }: {
  stock: NseStock | null; side: "BUY" | "SELL"; onClose: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<OrderForm>({ ...EMPTY_ORDER });

  useEffect(() => {
    if (stock) {
      setForm({
        ...EMPTY_ORDER,
        tradingsymbol: stock.symbol,
        exchange: "NSE",
        transaction_type: side,
        price: stock.ltp ? String(stock.ltp) : "",
      });
    }
  }, [stock, side]);

  const orderMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/zerodha/orders", data),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/positions"] });
      toast({ title: `${form.transaction_type} order placed`, description: `${form.quantity} × ${form.tradingsymbol} · Order ID: ${data?.order_id ?? "submitted"}` });
      onClose();
    },
    onError: (e: any) => toast({ title: "Order failed", description: e.message, variant: "destructive" }),
  });

  const handleSubmit = () => {
    if (!form.quantity || parseInt(form.quantity) < 1) {
      toast({ title: "Enter quantity", variant: "destructive" }); return;
    }
    const payload: any = {
      tradingsymbol: form.tradingsymbol.toUpperCase(),
      exchange: form.exchange,
      transaction_type: form.transaction_type,
      order_type: form.order_type,
      product: form.product,
      quantity: parseInt(form.quantity),
    };
    if (form.order_type !== "MARKET") payload.price = parseFloat(form.price) || 0;
    if (form.order_type === "SL") payload.trigger_price = parseFloat(form.trigger_price) || 0;
    orderMutation.mutate(payload);
  };

  const isBuy = form.transaction_type === "BUY";

  return (
    <Dialog open={!!stock} onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="dialog-order">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-sm font-bold ${isBuy ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
              {isBuy ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {form.transaction_type}
            </span>
            <span className="font-bold">{form.tradingsymbol}</span>
            <Badge variant="outline" className="text-[10px]">NSE</Badge>
            {stock && (
              <span className={`ml-auto text-base font-mono font-semibold ${stock.changePct >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                ₹{stock.ltp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {/* BUY/SELL toggle */}
          <div className="flex rounded-lg overflow-hidden border border-border">
            <button
              className={`flex-1 py-2 text-sm font-semibold transition-colors ${form.transaction_type === "BUY" ? "bg-emerald-600 text-white" : "hover:bg-muted/40 text-muted-foreground"}`}
              onClick={() => setForm(f => ({ ...f, transaction_type: "BUY" }))}
              data-testid="toggle-buy"
            >BUY</button>
            <button
              className={`flex-1 py-2 text-sm font-semibold transition-colors ${form.transaction_type === "SELL" ? "bg-red-600 text-white" : "hover:bg-muted/40 text-muted-foreground"}`}
              onClick={() => setForm(f => ({ ...f, transaction_type: "SELL" }))}
              data-testid="toggle-sell"
            >SELL</button>
          </div>

          {/* Product + Order type */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Product</Label>
              <Select value={form.product} onValueChange={v => setForm(f => ({ ...f, product: v as any }))}>
                <SelectTrigger className="h-9 text-xs" data-testid="select-product">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CNC">CNC (Delivery)</SelectItem>
                  <SelectItem value="MIS">MIS (Intraday)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Order Type</Label>
              <Select value={form.order_type} onValueChange={v => setForm(f => ({ ...f, order_type: v as any }))}>
                <SelectTrigger className="h-9 text-xs" data-testid="select-order-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MARKET">MARKET</SelectItem>
                  <SelectItem value="LIMIT">LIMIT</SelectItem>
                  <SelectItem value="SL">SL (Stop Loss)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Qty + Price */}
          <div className={`grid gap-3 ${form.order_type !== "MARKET" ? "grid-cols-2" : "grid-cols-1"}`}>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Quantity (shares)</Label>
              <Input
                type="number" min="1" value={form.quantity}
                onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                placeholder="e.g. 10" className="h-9 text-sm tabular-nums"
                data-testid="input-qty"
              />
            </div>
            {form.order_type !== "MARKET" && (
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  {form.order_type === "SL" ? "Trigger Price" : "Limit Price"}
                </Label>
                <Input
                  type="number" min="0" step="0.05"
                  value={form.order_type === "SL" ? form.trigger_price : form.price}
                  onChange={e => setForm(f =>
                    form.order_type === "SL"
                      ? { ...f, trigger_price: e.target.value }
                      : { ...f, price: e.target.value }
                  )}
                  placeholder="₹0.00" className="h-9 text-sm tabular-nums"
                  data-testid="input-price"
                />
              </div>
            )}
          </div>

          {/* Order summary */}
          {form.quantity && parseInt(form.quantity) > 0 && stock && (
            <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Approx. value</span>
                <span className="font-semibold tabular-nums">
                  ₹{(parseInt(form.quantity) * stock.ltp).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">LTP</span>
                <span className="tabular-nums">₹{stock.ltp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Day Range</span>
                <span className="tabular-nums">₹{stock.low.toFixed(2)} – ₹{stock.high.toFixed(2)}</span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} data-testid="button-cancel-order">Cancel</Button>
          <Button
            size="sm"
            className={`min-w-[100px] font-semibold ${isBuy ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-red-600 hover:bg-red-700 text-white"}`}
            onClick={handleSubmit}
            disabled={orderMutation.isPending}
            data-testid="button-confirm-order"
          >
            {orderMutation.isPending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : `${form.transaction_type} ${form.tradingsymbol}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Screener helpers ─────────────────────────────────────────────────────────

function fmt(n: number, dec = 2) { return n?.toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec }) ?? "—"; }
function fmtCr(n: number) {
  if (!n) return "—";
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L Cr`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K Cr`;
  return `₹${n.toFixed(0)} Cr`;
}
function fmtVol(n: number) {
  if (!n) return "—";
  if (n >= 10000000) return `${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `${(n / 100000).toFixed(2)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toString();
}

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="w-3 h-3 text-muted-foreground/40 ml-0.5" />;
  return sortDir === "desc" ? <ArrowDown className="w-3 h-3 text-primary ml-0.5" /> : <ArrowUp className="w-3 h-3 text-primary ml-0.5" />;
}

// ─── Screener Panel ───────────────────────────────────────────────────────────

function ScreenerPanel() {
  const { toast } = useToast();
  const [sortKey, setSortKey] = useState<SortKey>("changePct");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [sector, setSector] = useState("All");
  const [search, setSearch] = useState("");
  const [orderStock, setOrderStock] = useState<NseStock | null>(null);
  const [orderSide, setOrderSide] = useState<"BUY" | "SELL">("BUY");

  const { data: stocks = [], isLoading, dataUpdatedAt, refetch, isFetching } = useQuery<NseStock[]>({
    queryKey: ["/api/nse/screener"],
    queryFn: async () => {
      const r = await fetch("/api/nse/screener", { credentials: "include" });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    refetchInterval: 60000,
    staleTime: 45000,
  });

  const { data: watchlistRaw = [] } = useQuery<WatchlistItem[]>({
    queryKey: ["/api/watchlist"],
  });

  const watchlistSet = useMemo(
    () => new Set(watchlistRaw.filter(w => w.exchange === "NSE").map(w => w.tradingsymbol)),
    [watchlistRaw]
  );

  const addMutation = useMutation({
    mutationFn: (data: { tradingsymbol: string; exchange: string }) =>
      apiRequest("POST", "/api/watchlist", data),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["/api/watchlist"] });
      queryClient.invalidateQueries({ queryKey: ["/api/watchlist/quotes"] });
      toast({ title: `${vars.tradingsymbol} added to watchlist` });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/watchlist/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/watchlist"] });
      queryClient.invalidateQueries({ queryKey: ["/api/watchlist/quotes"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const toggleWatchlist = (s: NseStock) => {
    if (watchlistSet.has(s.symbol)) {
      const item = watchlistRaw.find(w => w.tradingsymbol === s.symbol && w.exchange === "NSE");
      if (item) removeMutation.mutate(item.id);
    } else {
      addMutation.mutate({ tradingsymbol: s.symbol, exchange: "NSE" });
    }
  };

  const openOrder = (s: NseStock, side: "BUY" | "SELL") => {
    setOrderStock(s); setOrderSide(side);
  };

  const sectors = useMemo(() => {
    const s = new Set(stocks.map(st => st.sector));
    return ["All", ...Array.from(s).sort()];
  }, [stocks]);

  const sorted = useMemo(() => {
    let list = [...stocks];
    if (search) list = list.filter(s => s.symbol.includes(search.toUpperCase()) || s.name.toLowerCase().includes(search.toLowerCase()));
    if (sector !== "All") list = list.filter(s => s.sector === sector);
    if (filter === "gainers") list = list.filter(s => s.changePct > 0);
    else if (filter === "losers") list = list.filter(s => s.changePct < 0);
    else if (filter === "active") list.sort((a, b) => b.volume - a.volume);
    if (filter !== "active") {
      list.sort((a, b) => {
        const av = a[sortKey] ?? 0, bv = b[sortKey] ?? 0;
        if (typeof av === "string") return sortDir === "asc" ? (av as string).localeCompare(bv as string) : (bv as string).localeCompare(av as string);
        return sortDir === "asc" ? (av as number) - (bv as number) : (bv as number) - (av as number);
      });
    }
    return list;
  }, [stocks, search, sector, filter, sortKey, sortDir]);

  const gainers = stocks.filter(s => s.changePct > 0).length;
  const losers = stocks.filter(s => s.changePct < 0).length;
  const flat = stocks.length - gainers - losers;
  const topGainer = stocks.reduce((b, s) => s.changePct > (b?.changePct ?? -Infinity) ? s : b, null as NseStock | null);
  const topLoser = stocks.reduce((b, s) => s.changePct < (b?.changePct ?? Infinity) ? s : b, null as NseStock | null);
  const updatedStr = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

  function toggleSort(col: SortKey) {
    if (col === sortKey) setSortDir(d => d === "desc" ? "asc" : "desc");
    else { setSortKey(col); setSortDir("desc"); }
  }

  const colHead = (label: string, col: SortKey, cls = "") => (
    <th className={`px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground cursor-pointer hover:text-foreground select-none whitespace-nowrap ${cls}`}
      onClick={() => toggleSort(col)}>
      <span className="flex items-center gap-0.5">{label}<SortIcon col={col} sortKey={sortKey} sortDir={sortDir} /></span>
    </th>
  );

  if (isLoading) {
    return (
      <div className="flex-1 overflow-auto px-5 pb-5">
        <div className="flex items-center gap-3 mt-6 mb-4 px-1">
          <RefreshCw className="w-4 h-4 animate-spin text-primary" />
          <div>
            <p className="text-sm font-medium">Fetching live NSE data…</p>
            <p className="text-xs text-muted-foreground">Loading ~200 stocks from Yahoo Finance. First load ~8s.</p>
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 20 }).map((_, i) => <Skeleton key={i} className="h-9 w-full rounded" />)}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col flex-1 min-h-0 px-5 pb-5 pt-3 gap-3">
        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <Card className="py-3 px-4">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Total Stocks</p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">{stocks.length}</p>
          </Card>
          <Card className="py-3 px-4 border-emerald-500/20 bg-emerald-500/5">
            <p className="text-[10px] text-emerald-500 uppercase tracking-wider">Gainers</p>
            <p className="text-2xl font-bold tabular-nums text-emerald-500 mt-0.5">{gainers}</p>
            {topGainer && <p className="text-[10px] text-muted-foreground truncate">{topGainer.symbol} +{topGainer.changePct.toFixed(2)}%</p>}
          </Card>
          <Card className="py-3 px-4 border-red-500/20 bg-red-500/5">
            <p className="text-[10px] text-red-500 uppercase tracking-wider">Losers</p>
            <p className="text-2xl font-bold tabular-nums text-red-500 mt-0.5">{losers}</p>
            {topLoser && <p className="text-[10px] text-muted-foreground truncate">{topLoser.symbol} {topLoser.changePct.toFixed(2)}%</p>}
          </Card>
          <Card className="py-3 px-4">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Unchanged</p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">{flat}</p>
            {updatedStr && <p className="text-[10px] text-muted-foreground">Updated {updatedStr}</p>}
          </Card>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <div className="relative flex-1 min-w-[160px] max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input className="pl-8 h-8 text-xs" placeholder="Search symbol or name…" value={search} onChange={e => setSearch(e.target.value)} data-testid="input-screener-search" />
          </div>
          <Select value={sector} onValueChange={setSector}>
            <SelectTrigger className="h-8 text-xs w-36" data-testid="select-sector"><SelectValue /></SelectTrigger>
            <SelectContent>{sectors.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
          <div className="flex items-center gap-1">
            {(["all", "gainers", "losers", "active"] as FilterMode[]).map(f => (
              <Button key={f} size="sm"
                variant={filter === f ? "default" : "ghost"}
                className={`h-8 text-xs px-3 ${filter === f && f === "gainers" ? "bg-emerald-600 hover:bg-emerald-600 text-white" : ""} ${filter === f && f === "losers" ? "bg-red-600 hover:bg-red-600 text-white" : ""}`}
                onClick={() => setFilter(f)} data-testid={`button-filter-${f}`}>
                {f === "all" ? "All" : f === "gainers" ? "▲ Gainers" : f === "losers" ? "▼ Losers" : "🔥 Active"}
              </Button>
            ))}
          </div>
          <Button size="sm" variant="ghost" className="h-8 text-xs ml-auto" onClick={() => refetch()} disabled={isFetching} data-testid="button-refresh-screener">
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />Refresh
          </Button>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto rounded-xl border border-border">
          <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0 bg-muted/90 backdrop-blur z-10 border-b border-border">
              <tr>
                <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground w-8">#</th>
                {colHead("Symbol", "symbol")}
                <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Sector</th>
                {colHead("LTP", "ltp", "text-right")}
                {colHead("Change %", "changePct", "text-right")}
                <th className="px-3 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Change</th>
                {colHead("High", "high", "text-right hidden sm:table-cell")}
                {colHead("Low", "low", "text-right hidden sm:table-cell")}
                {colHead("Volume", "volume", "text-right hidden md:table-cell")}
                {colHead("Mkt Cap", "marketCap", "text-right hidden lg:table-cell")}
                <th className="px-3 py-2.5 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((s, idx) => {
                const up = s.changePct >= 0;
                const big = Math.abs(s.changePct) >= 3;
                const inWatchlist = watchlistSet.has(s.symbol);
                return (
                  <tr key={s.symbol}
                    className={`border-b border-border/30 last:border-0 transition-colors hover:bg-muted/30 group
                      ${big && up ? "bg-emerald-500/5" : big && !up ? "bg-red-500/5" : ""}`}
                    data-testid={`row-stock-${s.symbol}`}>
                    <td className="px-3 py-2 text-[11px] text-muted-foreground tabular-nums">{idx + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-[12px] leading-none">{s.symbol}</div>
                      <div className="text-[10px] text-muted-foreground truncate max-w-[120px]">{s.name}</div>
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant="outline" className="text-[9px] px-1.5 py-0 font-medium">{s.sector}</Badge>
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-[12px] tabular-nums" data-testid={`text-ltp-${s.symbol}`}>
                      ₹{fmt(s.ltp)}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono font-bold text-[13px] tabular-nums ${up ? "text-emerald-500" : "text-red-500"}`} data-testid={`text-changepct-${s.symbol}`}>
                      <span className="flex items-center justify-end gap-0.5">
                        {up ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        {up ? "+" : ""}{fmt(s.changePct)}%
                      </span>
                    </td>
                    <td className={`px-3 py-2 text-right font-mono text-[11px] tabular-nums ${up ? "text-emerald-500" : "text-red-500"}`}>
                      {up ? "+" : ""}{fmt(s.change)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-muted-foreground tabular-nums hidden sm:table-cell">{fmt(s.high)}</td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-muted-foreground tabular-nums hidden sm:table-cell">{fmt(s.low)}</td>
                    <td className="px-3 py-2 text-right text-[11px] text-muted-foreground hidden md:table-cell">{fmtVol(s.volume)}</td>
                    <td className="px-3 py-2 text-right text-[11px] text-muted-foreground hidden lg:table-cell">{fmtCr(s.marketCap)}</td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center justify-center gap-1">
                        {/* Watchlist toggle */}
                        <button
                          title={inWatchlist ? "Remove from watchlist" : "Add to watchlist"}
                          className={`w-6 h-6 rounded flex items-center justify-center transition-colors
                            ${inWatchlist ? "text-primary bg-primary/10 hover:bg-red-500/10 hover:text-red-400" : "text-muted-foreground/50 hover:text-primary hover:bg-primary/10"}`}
                          onClick={() => toggleWatchlist(s)}
                          data-testid={`btn-watchlist-${s.symbol}`}
                        >
                          {inWatchlist ? <BookOpen className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                        </button>
                        {/* Buy */}
                        <button
                          title="Buy"
                          className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold transition-colors text-emerald-600/60 hover:text-white hover:bg-emerald-600"
                          onClick={() => openOrder(s, "BUY")}
                          data-testid={`btn-buy-${s.symbol}`}
                        >B</button>
                        {/* Sell */}
                        <button
                          title="Sell"
                          className="w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold transition-colors text-red-500/60 hover:text-white hover:bg-red-600"
                          onClick={() => openOrder(s, "SELL")}
                          data-testid={`btn-sell-${s.symbol}`}
                        >S</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sorted.length === 0 && (
                <tr><td colSpan={11} className="px-4 py-12 text-center text-xs text-muted-foreground">No stocks found</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-muted-foreground/50 shrink-0">
          Data via Yahoo Finance · Refreshes every 60s · {sorted.length} stocks · {watchlistSet.size} watchlisted
        </p>
      </div>

      <OrderDialog stock={orderStock} side={orderSide} onClose={() => setOrderStock(null)} />
    </>
  );
}

// ─── Charts panel ─────────────────────────────────────────────────────────────

function ChartsPanel() {
  const { toast } = useToast();
  const [symbol, setSymbol] = useState("NIFTY 50");
  const [interval, setInterval] = useState("5minute");
  const [liveTicks, setLiveTicks] = useState<Record<string, LiveTick>>({});
  const [streamConnected, setStreamConnected] = useState(false);
  const esRef = useRef<EventSource | null>(null);
  const { data: stats } = useQuery<any>({ queryKey: ["/api/dashboard/stats"] });

  const { data: candles = [], isLoading: candlesLoading } = useQuery<MarketData[]>({
    queryKey: ["/api/market-data/candles", symbol, interval],
    refetchInterval: 60000,
    queryFn: async () => {
      const res = await fetch(`/api/market-data/candles?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}`, { credentials: "include" });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
  });

  const connectStream = useCallback(() => {
    if (esRef.current) { esRef.current.close(); esRef.current = null; }
    const es = new EventSource("/api/market-data/stream", { withCredentials: true });
    esRef.current = es;
    es.onopen = () => setStreamConnected(true);
    es.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === "tick" && msg.data) { setLiveTicks(prev => ({ ...prev, ...msg.data })); setStreamConnected(true); }
      } catch {}
    };
    es.onerror = () => { setStreamConnected(false); es.close(); esRef.current = null; setTimeout(connectStream, 6000); };
  }, []);

  useEffect(() => { connectStream(); return () => { esRef.current?.close(); }; }, [connectStream]);

  const fetchMutation = useMutation({
    mutationFn: async () => { const r = await apiRequest("POST", "/api/market-data/fetch"); return r.json(); },
    onSuccess: (data) => {
      toast({ title: "Market data stored", description: `Saved ${data.candles} candles and ${data.quotes} quotes` });
      queryClient.invalidateQueries({ queryKey: ["/api/market-data/candles"] });
    },
    onError: (err: any) => toast({ title: "Fetch failed", description: err.message, variant: "destructive" }),
  });

  const activeTicks = Object.values(liveTicks);
  const selectedTick = liveTicks[symbol];
  const latestCandle = candles[candles.length - 1];
  const ltp = selectedTick?.ltp ?? latestCandle?.close ?? 0;
  const change = selectedTick?.change ?? 0;
  const changePct = selectedTick?.changePct ?? 0;

  return (
    <div className="flex flex-col flex-1 min-h-0 px-5 pb-5">
      <div className="py-3 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {!stats?.brokerConnected && (
              <Link href="/brokers">
                <Button variant="ghost" size="sm" className="text-muted-foreground text-xs">
                  <Plug className="w-3.5 h-3.5 mr-1.5" />Connect Broker
                </Button>
              </Link>
            )}
            <Button onClick={() => fetchMutation.mutate()} disabled={fetchMutation.isPending} variant="secondary" size="sm" data-testid="button-fetch-market">
              <Database className={`w-3.5 h-3.5 mr-1.5 ${fetchMutation.isPending ? "animate-spin" : ""}`} />
              {fetchMutation.isPending ? "Storing..." : "Store to DB"}
            </Button>
          </div>
          {activeTicks.length > 0 && (
            <div className="flex flex-col gap-1.5 w-full">
              {SYMBOLS.map(s => {
                const tick = liveTicks[s]; if (!tick) return null;
                const isUp = tick.changePct >= 0;
                return (
                  <div key={s} className={`flex items-center justify-between gap-4 px-4 py-2.5 rounded-lg border ${streamConnected ? "border-emerald-500/20 bg-emerald-500/5" : "border-border bg-muted/30"}`}
                    data-testid={`quote-card-${s.replace(" ", "-")}`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${streamConnected ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"}`} />
                      <div>
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">{s}</p>
                        <p className="text-xl font-bold tabular-nums leading-tight">{tick.ltp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</p>
                      </div>
                      <span className={`flex items-center gap-1 text-sm font-semibold ${isUp ? "text-emerald-500" : "text-red-500"}`}>
                        {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                        {isUp ? "+" : ""}{tick.change.toFixed(2)} ({isUp ? "+" : ""}{tick.changePct.toFixed(2)}%)
                      </span>
                    </div>
                    <div className="hidden sm:flex items-center gap-4 text-xs text-muted-foreground">
                      <span>O: <strong className="text-foreground">{tick.open.toLocaleString("en-IN")}</strong></span>
                      <span>H: <strong className="text-emerald-500">{tick.high.toLocaleString("en-IN")}</strong></span>
                      <span>L: <strong className="text-red-500">{tick.low.toLocaleString("en-IN")}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Card className="flex-1 flex flex-col overflow-hidden min-h-0">
        <CardHeader className="px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-3">
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="w-32 h-8 text-xs font-semibold" data-testid="select-symbol"><SelectValue /></SelectTrigger>
                <SelectContent>{SYMBOLS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={interval} onValueChange={setInterval}>
                <SelectTrigger className="w-24 h-8 text-xs" data-testid="select-interval"><SelectValue /></SelectTrigger>
                <SelectContent>{INTERVALS.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
              </Select>
              {(candles.length > 0 || selectedTick) && (
                <div className="hidden sm:flex items-center gap-3 text-xs text-muted-foreground">
                  <span>O: <strong className="text-foreground">{(selectedTick?.open || latestCandle?.open || 0).toLocaleString("en-IN")}</strong></span>
                  <span>H: <strong className="text-emerald-500">{(selectedTick?.high || latestCandle?.high || 0).toLocaleString("en-IN")}</strong></span>
                  <span>L: <strong className="text-red-500">{(selectedTick?.low || latestCandle?.low || 0).toLocaleString("en-IN")}</strong></span>
                  <span>LTP: <strong className={changePct >= 0 ? "text-emerald-500" : "text-red-500"}>{ltp.toLocaleString("en-IN")}</strong></span>
                  {selectedTick && <span className={`font-semibold ${changePct >= 0 ? "text-emerald-500" : "text-red-500"}`}>{changePct >= 0 ? "+" : ""}{change.toFixed(2)} ({changePct >= 0 ? "+" : ""}{changePct.toFixed(2)}%)</span>}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1"><span className="inline-block w-5 h-0.5 bg-amber-400" />EMA 9</span>
              <span className="flex items-center gap-1"><span className="inline-block w-5 h-0.5 bg-indigo-400" />EMA 21</span>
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
                <p className="text-xs text-muted-foreground mt-1">Store market data to display the chart</p>
              </div>
              <Button size="sm" onClick={() => fetchMutation.mutate()} disabled={fetchMutation.isPending}>
                <RefreshCw className={`w-3.5 h-3.5 mr-2 ${fetchMutation.isPending ? "animate-spin" : ""}`} />
                {fetchMutation.isPending ? "Fetching..." : "Fetch & Store Data"}
              </Button>
            </div>
          ) : (
            <TradingChart key={`${symbol}-${interval}`} candles={candles} liveTick={selectedTick} isLoading={candlesLoading} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function MarketPage() {
  const [tab, setTab] = useState<"screener" | "charts">("screener");

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-5 pt-4 pb-0 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight" data-testid="text-market-title">Market</h1>
            <p className="text-xs text-muted-foreground">
              {tab === "screener" ? "Live NSE screener · Add to watchlist · Quick buy/sell" : "TradingView-style charts with EMA overlays"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 mt-3 border-b border-border">
          <button onClick={() => setTab("screener")}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${tab === "screener" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            data-testid="tab-screener">
            <BarChart2 className="w-4 h-4" />Stock Screener
          </button>
          <button onClick={() => setTab("charts")}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${tab === "charts" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            data-testid="tab-charts">
            <Activity className="w-4 h-4" />Charts
          </button>
        </div>
      </div>
      {tab === "screener" ? <ScreenerPanel /> : <ChartsPanel />}
    </div>
  );
}
