import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  BookOpen, Plus, Trash2, TrendingUp, TrendingDown,
  ArrowUpRight, ArrowDownRight, RefreshCw, Circle,
  ShoppingCart, Activity, Clock, CheckCircle2, XCircle,
  AlertCircle, Loader2, Search, ChevronUp, ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import type { WatchlistItem } from "@shared/schema";

// ── Symbol display name parser ─────────────────────────────────────────────────
const MONTH_CODE_MAP: Record<string, string> = {
  "1":"JAN","2":"FEB","3":"MAR","4":"APR","5":"MAY","6":"JUN",
  "7":"JUL","8":"AUG","9":"SEP","O":"OCT","N":"NOV","D":"DEC",
};
function parseSymbol(sym: string, exchange: string): { name: string; badge?: string; sub?: string; optType?: "CE"|"PE" } {
  // Monthly: NIFTY26MAR23100PE
  const mM = sym.match(/^(NIFTY|BANKNIFTY|SENSEX|FINNIFTY|MIDCPNIFTY)(\d{2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d+)(CE|PE)$/);
  if (mM) {
    const [, base, yy, mon, strike, opt] = mM;
    return { name: `${base} ${mon} ${strike} ${opt}`, badge: "M", sub: `${mon} 20${yy} Monthly`, optType: opt as "CE"|"PE" };
  }
  // Weekly: NIFTY2631723100PE → NIFTY 17th W MAR 23100 PE
  const mW = sym.match(/^(NIFTY|BANKNIFTY|SENSEX|FINNIFTY|MIDCPNIFTY)(\d{2})([1-9OND])(\d{2})(\d+)(CE|PE)$/);
  if (mW) {
    const [, base, yy, mc, dd, strike, opt] = mW;
    const mon = MONTH_CODE_MAP[mc] ?? mc;
    const d = parseInt(dd);
    const ord = d === 1 ? "st" : d === 2 ? "nd" : d === 3 ? "rd" : "th";
    return { name: `${base} ${d}${ord} W ${mon} ${strike} ${opt}`, badge: "W", sub: `${d}${ord} ${mon} 20${yy} Weekly`, optType: opt as "CE"|"PE" };
  }
  // NSE / index
  if (exchange === "NSE" || exchange === "BSE") {
    return { name: sym, badge: exchange };
  }
  return { name: sym };
}

// ── Symbol Autocomplete Component ──────────────────────────────────────────────
interface InstrumentSuggestion {
  symbol: string;
  display: string;
  expiry: string;
  isWeekly: boolean;
  exchange: string;
}

interface SymbolInputProps {
  value: string;
  exchange: string;
  onChange: (v: string) => void;
  onSelect?: (v: string) => void;
  onEnter?: () => void;
  className?: string;
  placeholder?: string;
  testId?: string;
  existingSymbols?: string[];
}

const SEARCH_TABS = ["#", "MF", "IPO", "Events", "Brands", "ETF", "G-Secs"];

function SymbolInput({ value, exchange, onChange, onSelect, onEnter, className, placeholder, testId, existingSymbols = [] }: SymbolInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [debouncedQ, setDebouncedQ] = useState("");
  const [selectedTab, setSelectedTab] = useState("#");
  const wrapRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setDebouncedQ(value), 260);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [value]);

  const { data: suggestions = [], isFetching } = useQuery<InstrumentSuggestion[]>({
    queryKey: ["/api/instruments/search", debouncedQ, exchange],
    queryFn: async () => {
      if (debouncedQ.length < 2) return [];
      const r = await fetch(`/api/instruments/search?q=${encodeURIComponent(debouncedQ)}&exchange=${encodeURIComponent(exchange)}`);
      return r.json();
    },
    enabled: debouncedQ.length >= 2,
    staleTime: 20000,
  });

  const existingSet = new Set(existingSymbols);

  useEffect(() => {
    if (suggestions.length > 0 && value.length >= 2) setOpen(true);
    else setOpen(false);
    setActiveIdx(-1);
  }, [suggestions, value]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const pick = useCallback((item: InstrumentSuggestion) => {
    if (!item.symbol) return;
    onChange(item.symbol);
    if (onSelect) onSelect(item.symbol);
    setOpen(false);
    setActiveIdx(-1);
  }, [onChange, onSelect]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) {
      if (e.key === "Enter") { onEnter?.(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, suggestions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIdx >= 0 && suggestions[activeIdx]?.symbol) pick(suggestions[activeIdx]);
      else { setOpen(false); onEnter?.(); }
    } else if (e.key === "Escape") { setOpen(false); setActiveIdx(-1); }
  };

  function renderDisplayName(item: InstrumentSuggestion) {
    if (!item.isWeekly) {
      return <span className="text-[13px] font-normal leading-tight">{item.display}</span>;
    }
    const parts = item.display.split(" W ");
    if (parts.length !== 2) return <span className="text-[13px] font-normal leading-tight">{item.display}</span>;
    return (
      <span className="text-[13px] font-normal leading-tight">
        {parts[0]}<sup className="text-[7px] font-bold text-blue-400 mx-0.5">w</sup>{parts[1]}
      </span>
    );
  }

  return (
    <div ref={wrapRef} className="relative flex-1">
      <Input
        className={className}
        placeholder={placeholder}
        value={value}
        onChange={e => { onChange(e.target.value.toUpperCase()); setOpen(true); }}
        onKeyDown={handleKeyDown}
        onFocus={() => { if (suggestions.length > 0 && value.length >= 2) setOpen(true); }}
        data-testid={testId}
        autoComplete="off"
        spellCheck={false}
      />
      {open && (
        <div className="absolute left-0 top-full mt-1 z-50 rounded-xl border border-border/70 bg-card shadow-2xl overflow-hidden"
          style={{ minWidth: "420px", maxWidth: "520px" }}>

          {/* Category tabs */}
          <div className="flex items-center gap-1 px-3 pt-2.5 pb-2 border-b border-border/40 overflow-x-auto"
            style={{ scrollbarWidth: "none" }}>
            {SEARCH_TABS.map(tab => (
              <button
                key={tab}
                type="button"
                onMouseDown={e => { e.preventDefault(); setSelectedTab(tab); }}
                className={`flex-shrink-0 text-[11px] font-medium px-3 py-0.5 rounded-full transition-colors whitespace-nowrap
                  ${selectedTab === tab
                    ? "bg-blue-600 text-white"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"}`}
                data-testid={`search-tab-${tab}`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Results */}
          {isFetching && suggestions.length === 0 ? (
            <div className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground">
              <Loader2 className="w-3 h-3 animate-spin" /> Searching…
            </div>
          ) : selectedTab !== "#" ? (
            <div className="px-4 py-8 text-xs text-muted-foreground text-center">
              {selectedTab} search not available
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-4 py-4 text-xs text-muted-foreground">No instruments found</div>
          ) : (
            <ul className="max-h-[340px] overflow-y-auto" role="listbox">
              {suggestions.map((item, idx) => {
                const alreadyAdded = existingSet.has(item.symbol);
                const isActive = idx === activeIdx;
                return (
                  <li
                    key={item.symbol || idx}
                    role="option"
                    aria-selected={isActive}
                    className={`flex items-center justify-between px-4 py-[9px] cursor-pointer select-none border-b border-border/20 last:border-0 transition-colors
                      ${isActive ? "bg-accent/70" : "hover:bg-muted/40"}
                      ${!item.symbol ? "opacity-40 pointer-events-none" : ""}`}
                    onMouseDown={() => item.symbol && pick(item)}
                    onMouseEnter={() => setActiveIdx(idx)}
                    data-testid={`suggest-${item.symbol}`}
                  >
                    {/* Left: symbol name + optional checkmark */}
                    <div className="flex items-center gap-0 min-w-0 flex-1">
                      {renderDisplayName(item)}
                      {alreadyAdded && (
                        <span className="ml-1.5 text-[13px] text-muted-foreground/60">✓</span>
                      )}
                    </div>
                    {/* Right: expiry label + exchange badge */}
                    <div className="flex items-center gap-2 shrink-0 ml-4">
                      {item.expiry && (
                        <span className="text-[10px] text-muted-foreground/70 font-normal whitespace-nowrap tracking-wide">
                          {item.expiry}
                        </span>
                      )}
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border border-border/60 bg-muted/40 text-muted-foreground whitespace-nowrap">
                        {item.exchange}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

interface Quote extends WatchlistItem {
  ltp: number | null;
  change: number | null;
  changePct: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
}

interface OrderForm {
  tradingsymbol: string;
  exchange: string;
  transaction_type: "BUY" | "SELL";
  order_type: "MARKET" | "LIMIT" | "SL" | "SL-M";
  product: "MIS" | "NRML" | "CNC";
  quantity: string;
  price: string;
  trigger_price: string;
}

const EMPTY_FORM: OrderForm = {
  tradingsymbol: "",
  exchange: "NFO",
  transaction_type: "BUY",
  order_type: "MARKET",
  product: "MIS",
  quantity: "",
  price: "",
  trigger_price: "",
};

function r2(n: number) {
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function statusColor(status: string) {
  switch (status) {
    case "COMPLETE": return "text-emerald-500";
    case "REJECTED": case "CANCELLED": return "text-red-500";
    case "OPEN": case "TRIGGER PENDING": return "text-yellow-500";
    default: return "text-muted-foreground";
  }
}

function StatusIcon({ status }: { status: string }) {
  if (status === "COMPLETE") return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />;
  if (status === "REJECTED" || status === "CANCELLED") return <XCircle className="w-3.5 h-3.5 text-red-500" />;
  if (status === "OPEN" || status === "TRIGGER PENDING") return <Clock className="w-3.5 h-3.5 text-yellow-500" />;
  return <AlertCircle className="w-3.5 h-3.5 text-muted-foreground" />;
}

export default function OrdersPage() {
  const { toast } = useToast();
  const [addSymbol, setAddSymbol] = useState("");
  const [addExchange, setAddExchange] = useState("NFO");
  const [form, setForm] = useState<OrderForm>(EMPTY_FORM);
  const [wlFilter, setWlFilter] = useState("");
  const searchInputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        const inp = searchInputRef.current?.querySelector("input");
        if (inp) inp.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const { data: quotes = [], isLoading: quotesLoading, refetch: refetchQuotes } = useQuery<Quote[]>({
    queryKey: ["/api/watchlist/quotes"],
    refetchInterval: 5000,
  });

  const { data: orders = [], isLoading: ordersLoading } = useQuery<any[]>({
    queryKey: ["/api/zerodha/orders"],
    refetchInterval: 5000,
  });

  const { data: stats } = useQuery<any>({
    queryKey: ["/api/dashboard/stats"],
    refetchInterval: 10000,
  });

  const addMutation = useMutation({
    mutationFn: (data: { tradingsymbol: string; exchange: string }) =>
      apiRequest("POST", "/api/watchlist", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/watchlist/quotes"] });
      setAddSymbol("");
      toast({ title: "Added to watchlist" });
    },
    onError: (e: any) => toast({ title: "Failed to add", description: e.message, variant: "destructive" }),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/watchlist/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/watchlist/quotes"] }),
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const orderMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/zerodha/orders", data),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/positions"] });
      toast({ title: "Order placed", description: `Order ID: ${data?.order_id || "submitted"}` });
      setForm(EMPTY_FORM);
    },
    onError: (e: any) => toast({ title: "Order failed", description: e.message, variant: "destructive" }),
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => apiRequest("DELETE", `/api/zerodha/orders/${orderId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/zerodha/orders"] });
      toast({ title: "Order cancelled" });
    },
    onError: (e: any) => toast({ title: "Cancel failed", description: e.message, variant: "destructive" }),
  });

  const handleAddToWatchlist = () => {
    if (!addSymbol.trim()) return;
    addMutation.mutate({ tradingsymbol: addSymbol.trim().toUpperCase(), exchange: addExchange });
  };

  const handleQuoteClick = (q: Quote) => {
    setForm(f => ({
      ...f,
      tradingsymbol: q.tradingsymbol,
      exchange: q.exchange,
      price: q.ltp != null ? String(q.ltp) : f.price,
    }));
  };

  const handlePlaceOrder = () => {
    if (!form.tradingsymbol || !form.quantity) {
      toast({ title: "Fill required fields", description: "Symbol and quantity are required.", variant: "destructive" });
      return;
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
    if (form.order_type === "SL" || form.order_type === "SL-M") payload.trigger_price = parseFloat(form.trigger_price) || 0;
    orderMutation.mutate(payload);
  };

  const brokerConnected = stats?.brokerConnected;
  const todayOrders = (orders as any[]).slice().reverse();
  const completedToday = todayOrders.filter((o: any) => o.status === "COMPLETE");
  const pendingOrders = todayOrders.filter((o: any) => o.status === "OPEN" || o.status === "TRIGGER PENDING");

  const filteredQuotes = wlFilter.trim()
    ? quotes.filter(q => {
        const parsed = parseSymbol(q.tradingsymbol, q.exchange);
        return (
          q.tradingsymbol.toLowerCase().includes(wlFilter.toLowerCase()) ||
          parsed.name.toLowerCase().includes(wlFilter.toLowerCase())
        );
      })
    : quotes;

  return (
    <div className="p-6 h-full overflow-auto">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-primary" />
            Orders & Watchlist
          </h1>
          <p className="text-sm text-muted-foreground">Monitor contracts and place buy/sell orders</p>
        </div>
        <div className="flex items-center gap-2">
          <Circle className={`w-2.5 h-2.5 fill-current ${brokerConnected ? "text-emerald-400" : "text-red-400"}`} />
          <span className="text-xs text-muted-foreground font-medium">
            {brokerConnected ? "Zerodha Connected" : "Broker Not Connected"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-6">

        {/* ── LEFT: WATCHLIST ── */}
        <div className="flex flex-col">
          <div className="rounded-xl border border-border overflow-hidden bg-card flex flex-col">

            {/* ── Search / Add bar ── */}
            <div ref={searchInputRef} className="flex items-center gap-2 px-3 py-2 border-b border-border/60 bg-muted/20">
              <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <SymbolInput
                className="h-7 text-xs border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 flex-1 font-sans"
                placeholder="Search eg: infy bse, nifty fut, index fund, etc"
                value={addSymbol}
                exchange={addExchange}
                onChange={v => { setAddSymbol(v); setWlFilter(""); }}
                onEnter={handleAddToWatchlist}
                testId="input-watchlist-symbol"
                existingSymbols={quotes.map(q => q.tradingsymbol)}
              />
              <kbd className="hidden sm:inline-flex text-[9px] font-mono bg-muted border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground shrink-0">
                Ctrl K
              </kbd>
              <Select value={addExchange} onValueChange={setAddExchange}>
                <SelectTrigger className="h-6 w-16 text-[10px] border-border/40 shrink-0" data-testid="select-watchlist-exchange">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NFO">NFO</SelectItem>
                  <SelectItem value="NSE">NSE</SelectItem>
                  <SelectItem value="BSE">BSE</SelectItem>
                  <SelectItem value="BFO">BFO</SelectItem>
                  <SelectItem value="MCX">MCX</SelectItem>
                  <SelectItem value="CDS">CDS</SelectItem>
                </SelectContent>
              </Select>
              {addMutation.isPending
                ? <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground shrink-0" />
                : <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0 text-muted-foreground hover:text-primary" onClick={handleAddToWatchlist} data-testid="button-add-watchlist">
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
              }
            </div>

            {/* ── Group header ── */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 bg-muted/10">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold">Default</span>
                <span className="text-[10px] text-muted-foreground">({quotes.length})</span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost" size="icon" className="h-5 w-5 text-muted-foreground hover:text-primary"
                  onClick={() => refetchQuotes()}
                  data-testid="button-refresh-watchlist"
                >
                  <RefreshCw className="w-3 h-3" />
                </Button>
                <Button variant="ghost" size="sm" className="h-5 text-[10px] text-primary px-1.5 gap-0.5">
                  <Plus className="w-3 h-3" />New group
                </Button>
              </div>
            </div>

            {/* ── Watchlist rows ── */}
            {quotesLoading ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin opacity-40" /> Loading…
              </div>
            ) : filteredQuotes.length === 0 ? (
              <div className="text-center py-10 text-sm text-muted-foreground">
                <Search className="w-8 h-8 mx-auto mb-2 opacity-15" />
                {quotes.length === 0
                  ? <><p>Watchlist is empty.</p><p className="text-xs mt-1">Search above and press Enter to add contracts.</p></>
                  : <p>No matches for "{wlFilter}"</p>
                }
              </div>
            ) : (
              <div className="divide-y divide-border/30">
                {filteredQuotes.map((q) => {
                  const parsed = parseSymbol(q.tradingsymbol, q.exchange);
                  const up = (q.changePct ?? 0) >= 0;
                  const hasChange = q.change != null || q.changePct != null;
                  return (
                    <div
                      key={q.id}
                      className="flex items-center justify-between px-3 py-2.5 hover:bg-muted/30 cursor-pointer transition-colors group"
                      onClick={() => handleQuoteClick(q)}
                      data-testid={`row-watchlist-${q.tradingsymbol}`}
                    >
                      {/* Left: name + badge */}
                      <div className="min-w-0 flex-1 mr-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-foreground leading-tight truncate">
                            {parsed.name}
                          </span>
                          {parsed.badge && (
                            <span className={`text-[9px] font-bold px-1 py-0 rounded shrink-0
                              ${parsed.badge === "W" ? "bg-blue-500/15 text-blue-400 border border-blue-500/30"
                              : parsed.badge === "M" ? "bg-violet-500/15 text-violet-400 border border-violet-500/30"
                              : parsed.badge === "INDEX" ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : "bg-muted text-muted-foreground border border-border/50"}`}
                            >
                              {parsed.badge}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: change, changePct, LTP */}
                      <div className="flex items-center gap-3 shrink-0">
                        {hasChange && (
                          <div className={`text-right hidden sm:block ${up ? "text-emerald-500" : "text-red-400"}`}>
                            {q.change != null && (
                              <div className="text-xs tabular-nums leading-tight">
                                {q.change > 0 ? "+" : ""}{r2(q.change)}
                              </div>
                            )}
                            {q.changePct != null && (
                              <div className="flex items-center justify-end gap-0.5 text-[10px] tabular-nums">
                                {up ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                                {Math.abs(q.changePct).toFixed(2)}%
                              </div>
                            )}
                          </div>
                        )}
                        <div className="text-right">
                          <span className={`text-sm font-bold tabular-nums ${q.ltp != null ? "text-amber-400" : "text-muted-foreground"}`}>
                            {q.ltp != null ? r2(q.ltp) : "—"}
                          </span>
                          {q.changePct != null && (
                            <div className={`sm:hidden flex items-center justify-end gap-0.5 text-[10px] tabular-nums ${up ? "text-emerald-500" : "text-red-400"}`}>
                              {up ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                              {Math.abs(q.changePct).toFixed(2)}%
                            </div>
                          )}
                        </div>
                        <Button
                          variant="ghost" size="icon"
                          className="h-6 w-6 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-500 transition-opacity"
                          onClick={e => { e.stopPropagation(); removeMutation.mutate(q.id); }}
                          data-testid={`button-remove-watchlist-${q.tradingsymbol}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── Footer summary ── */}
            {quotes.length > 0 && (
              <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/40 bg-muted/10 text-[10px] text-muted-foreground">
                <span className="text-emerald-500">{quotes.filter(q => (q.changePct ?? 0) > 0).length} ↑</span>
                <span>{quotes.length} symbols</span>
                <span className="text-red-400">{quotes.filter(q => (q.changePct ?? 0) < 0).length} ↓</span>
              </div>
            )}
          </div>
        </div>

        {/* ── RIGHT: ORDER FORM + ORDERS TABLE ── */}
        <div className="space-y-4">

          {/* Order placement form */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-primary" />
                Place Order
                {!brokerConnected && (
                  <Badge variant="secondary" className="text-[10px] ml-auto">Broker not connected</Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

                {/* Symbol */}
                <div className="lg:col-span-2 space-y-1.5">
                  <Label className="text-xs">Symbol</Label>
                  <SymbolInput
                    className="font-mono text-sm h-9"
                    placeholder="Symbol or strike, e.g. 23100"
                    value={form.tradingsymbol}
                    exchange={form.exchange}
                    onChange={v => setForm(f => ({ ...f, tradingsymbol: v }))}
                    testId="input-order-symbol"
                  />
                </div>

                {/* Exchange */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Exchange</Label>
                  <Select value={form.exchange} onValueChange={v => setForm(f => ({ ...f, exchange: v }))}>
                    <SelectTrigger className="h-9 text-xs" data-testid="select-order-exchange">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NFO">NFO</SelectItem>
                      <SelectItem value="NSE">NSE</SelectItem>
                      <SelectItem value="BSE">BSE</SelectItem>
                      <SelectItem value="BFO">BFO</SelectItem>
                      <SelectItem value="MCX">MCX</SelectItem>
                      <SelectItem value="CDS">CDS</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Order Type */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Order Type</Label>
                  <Select value={form.order_type} onValueChange={v => setForm(f => ({ ...f, order_type: v as any }))}>
                    <SelectTrigger className="h-9 text-xs" data-testid="select-order-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MARKET">MARKET</SelectItem>
                      <SelectItem value="LIMIT">LIMIT</SelectItem>
                      <SelectItem value="SL">SL (Stop-Loss Limit)</SelectItem>
                      <SelectItem value="SL-M">SL-M (Stop-Loss Market)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Product */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Product</Label>
                  <Select value={form.product} onValueChange={v => setForm(f => ({ ...f, product: v as any }))}>
                    <SelectTrigger className="h-9 text-xs" data-testid="select-order-product">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MIS">MIS (Intraday)</SelectItem>
                      <SelectItem value="NRML">NRML (Overnight)</SelectItem>
                      <SelectItem value="CNC">CNC (Delivery)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Quantity */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Quantity (Lots × Lot Size)</Label>
                  <Input
                    type="number" className="h-9 text-sm" placeholder="e.g. 50"
                    value={form.quantity}
                    onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                    data-testid="input-order-quantity"
                  />
                </div>

                {/* Price (hidden for MARKET) */}
                {form.order_type !== "MARKET" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Price (₹)</Label>
                    <Input
                      type="number" step="0.05" className="h-9 text-sm" placeholder="e.g. 21.50"
                      value={form.price}
                      onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                      data-testid="input-order-price"
                    />
                  </div>
                )}

                {/* Trigger price for SL orders */}
                {(form.order_type === "SL" || form.order_type === "SL-M") && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Trigger Price (₹)</Label>
                    <Input
                      type="number" step="0.05" className="h-9 text-sm" placeholder="e.g. 20.00"
                      value={form.trigger_price}
                      onChange={e => setForm(f => ({ ...f, trigger_price: e.target.value }))}
                      data-testid="input-order-trigger"
                    />
                  </div>
                )}
              </div>

              {/* BUY / SELL buttons */}
              <div className="flex gap-3 mt-5">
                <Button
                  className="flex-1 h-11 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => { setForm(f => ({ ...f, transaction_type: "BUY" })); setTimeout(handlePlaceOrder, 0); }}
                  disabled={orderMutation.isPending || !brokerConnected}
                  data-testid="button-place-buy"
                >
                  {orderMutation.isPending && form.transaction_type === "BUY" ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <TrendingUp className="w-4 h-4 mr-2" />
                  )}
                  BUY
                </Button>
                <Button
                  className="flex-1 h-11 text-sm font-bold bg-red-600 hover:bg-red-700 text-white"
                  onClick={() => { setForm(f => ({ ...f, transaction_type: "SELL" })); setTimeout(handlePlaceOrder, 0); }}
                  disabled={orderMutation.isPending || !brokerConnected}
                  data-testid="button-place-sell"
                >
                  {orderMutation.isPending && form.transaction_type === "SELL" ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <TrendingDown className="w-4 h-4 mr-2" />
                  )}
                  SELL
                </Button>
                <Button variant="outline" className="h-11 px-4" onClick={() => setForm(EMPTY_FORM)} data-testid="button-clear-order">
                  Clear
                </Button>
              </div>

              {!brokerConnected && (
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Connect Zerodha from the <a href="/brokers" className="underline text-primary">Brokers</a> page to place live orders.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Orders table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" />
                Today's Orders
                {pendingOrders.length > 0 && (
                  <Badge className="ml-1 bg-yellow-500/15 text-yellow-400 border-yellow-500/30 text-[10px]">
                    {pendingOrders.length} pending
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {ordersLoading ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  <Loader2 className="w-6 h-6 mx-auto mb-2 animate-spin opacity-40" />
                  Loading orders...
                </div>
              ) : todayOrders.length === 0 ? (
                <div className="text-center py-10 text-sm text-muted-foreground">
                  <ShoppingCart className="w-8 h-8 mx-auto mb-2 opacity-20" />
                  No orders today.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/60 bg-muted/20 text-muted-foreground">
                        <th className="text-left py-2.5 px-4 font-medium">Time</th>
                        <th className="text-left py-2.5 px-3 font-medium">Symbol</th>
                        <th className="text-center py-2.5 px-2 font-medium">Type</th>
                        <th className="text-center py-2.5 px-2 font-medium">Side</th>
                        <th className="text-center py-2.5 px-2 font-medium">Product</th>
                        <th className="text-right py-2.5 px-3 font-medium">Qty</th>
                        <th className="text-right py-2.5 px-3 font-medium">Price</th>
                        <th className="text-right py-2.5 px-3 font-medium">Avg Price</th>
                        <th className="text-center py-2.5 px-3 font-medium">Status</th>
                        <th className="text-center py-2.5 px-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {todayOrders.map((o: any) => {
                        const time = o.order_timestamp
                          ? new Date(o.order_timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
                          : "—";
                        const canCancel = o.status === "OPEN" || o.status === "TRIGGER PENDING";
                        const isBuy = o.transaction_type === "BUY";
                        return (
                          <tr key={o.order_id} className="border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors" data-testid={`row-order-${o.order_id}`}>
                            <td className="py-2.5 px-4 text-muted-foreground tabular-nums">{time}</td>
                            <td className="py-2.5 px-3 font-mono font-semibold">
                              <div>{o.tradingsymbol}</div>
                              <div className="text-[10px] text-muted-foreground font-sans">{o.exchange}</div>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <Badge variant="outline" className="text-[9px] px-1">{o.order_type}</Badge>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <Badge className={`text-[9px] px-1.5 ${isBuy ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-red-500/20 text-red-400 border border-red-500/30"}`}>
                                {o.transaction_type}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <Badge variant="secondary" className="text-[9px] px-1">{o.product}</Badge>
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              <span className="font-medium">{o.filled_quantity}</span>
                              <span className="text-muted-foreground">/{o.quantity}</span>
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {o.price > 0 ? `₹${r2(o.price)}` : "MKT"}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                              {o.average_price > 0 ? `₹${r2(o.average_price)}` : "—"}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className={`flex items-center justify-center gap-1 ${statusColor(o.status)}`}>
                                <StatusIcon status={o.status} />
                                <span className="text-[10px] font-medium">{o.status}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {canCancel ? (
                                <Button
                                  variant="outline" size="sm" className="h-6 text-[10px] px-2 text-red-500 border-red-500/30 hover:bg-red-500/10"
                                  onClick={() => cancelMutation.mutate(o.order_id)}
                                  disabled={cancelMutation.isPending}
                                  data-testid={`button-cancel-order-${o.order_id}`}
                                >
                                  Cancel
                                </Button>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Summary footer */}
              {todayOrders.length > 0 && (
                <div className="flex items-center gap-4 px-4 py-2.5 border-t border-border/40 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                    {completedToday.length} completed
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-yellow-500" />
                    {pendingOrders.length} pending
                  </span>
                  <span className="flex items-center gap-1">
                    <XCircle className="w-3 h-3 text-red-500" />
                    {todayOrders.filter((o: any) => o.status === "CANCELLED" || o.status === "REJECTED").length} cancelled/rejected
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
