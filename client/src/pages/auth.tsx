import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Bot, TrendingUp, ShieldCheck, Zap, BarChart2,
  Brain, ArrowUpRight, ArrowDownRight, ChevronRight,
  Activity, Target, FlaskConical, Cpu,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AreaChart, Area, ResponsiveContainer, Tooltip } from "recharts";

const EQUITY_DEMO = [
  500000, 504000, 498000, 512000, 519000, 515000, 528000, 534000,
  530000, 542000, 551000, 548000, 562000, 574000, 570000, 583000,
  595000, 591000, 607000, 619000, 614000, 628000, 641000, 638000,
  653000, 667000, 663000, 679000, 692000, 706000, 718000, 726000,
].map((v, i) => ({ v, i }));

const STATIC_TICKER = [
  { name: "INDIA VIX",  price: null, change: null, up: false },
  { name: "USD/INR",    price: null, change: null, up: true  },
];

interface TickerItem { name: string; price: string; change: string; up: boolean; }

function fmt(v: number, decimals = 2) {
  return v.toLocaleString("en-IN", { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
}

const FEATURES = [
  { icon: Brain,       title: "AI Prediction",     desc: "ML-based directional bias on price + OI data" },
  { icon: FlaskConical,title: "5-Year Backtests",  desc: "F&O simulation with real NSE historical data"  },
  { icon: ShieldCheck, title: "Risk Controls",     desc: "ATR stop-loss, daily loss limits, size control" },
  { icon: Zap,         title: "Zerodha Live",      desc: "Sub-second order execution via Kite Connect"    },
  { icon: BarChart2,   title: "12 Strategies",     desc: "EMA, VWAP, ORB, SuperTrend, Gamma & more"      },
  { icon: Target,      title: "High Win Rate",     desc: "Multi-Trend Confluence achieves 63%+ WR"        },
];

export default function AuthPage() {
  const { login, register } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [loginData,    setLoginData]    = useState({ username: "", password: "" });
  const [registerData, setRegisterData] = useState({ username: "", password: "", email: "" });
  const [liveTicks, setLiveTicks] = useState<TickerItem[]>([]);

  useEffect(() => {
    const fetchTicks = async () => {
      try {
        const res = await fetch("/api/public/ticks");
        if (!res.ok) return;
        const data: { name: string; price: number; change: number; up: boolean }[] = await res.json();
        if (data.length === 0) return;
        setLiveTicks(data.map(t => ({
          name: t.name,
          price: fmt(t.price),
          change: `${t.up ? "+" : ""}${fmt(Math.abs(t.change))}%`,
          up: t.up,
        })));
      } catch { /* silently keep stale */ }
    };
    fetchTicks();
    const id = setInterval(fetchTicks, 15000);
    return () => clearInterval(id);
  }, []);

  const FALLBACK_TICKER: TickerItem[] = [
    { name: "NIFTY 50",    price: "—",  change: "—",     up: true  },
    { name: "BANK NIFTY",  price: "—",  change: "—",     up: true  },
    { name: "INDIA VIX",   price: "—",  change: "—",     up: false },
    { name: "USD/INR",     price: "—",  change: "—",     up: true  },
  ];
  const tickerItems: TickerItem[] = liveTicks.length > 0 ? liveTicks : FALLBACK_TICKER;
  const tickerRow = [...tickerItems, ...tickerItems, ...tickerItems];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try { await login(loginData.username, loginData.password); }
    catch (err: any) { toast({ title: "Login failed", description: err.message, variant: "destructive" }); }
    finally { setIsLoading(false); }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try { await register(registerData.username, registerData.password, registerData.email); }
    catch (err: any) { toast({ title: "Registration failed", description: err.message, variant: "destructive" }); }
    finally { setIsLoading(false); }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background overflow-auto">

      {/* ── LEFT HERO PANEL ── */}
      <div className="relative flex-1 flex flex-col overflow-hidden min-h-[600px] lg:min-h-screen">

        {/* Animated dot/grid background */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(hsl(217 91% 48% / 0.07) 1px, transparent 1px),
              linear-gradient(90deg, hsl(217 91% 48% / 0.07) 1px, transparent 1px)
            `,
            backgroundSize: "56px 56px",
          }}
        />

        {/* Grid intersection dots */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(circle, hsl(217 91% 48% / 0.18) 1px, transparent 1px)`,
            backgroundSize: "56px 56px",
          }}
        />

        {/* Gradient vignette overlay */}
        <div className="absolute inset-0 bg-gradient-to-br from-background/60 via-background/30 to-background/70 pointer-events-none" />
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background/80 to-transparent pointer-events-none" />

        {/* Animated glowing orbs */}
        <div className="landing-orb-1 absolute top-[10%] left-[15%] w-80 h-80 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, hsl(217 91% 48% / 0.15) 0%, transparent 70%)", filter: "blur(40px)" }} />
        <div className="landing-orb-2 absolute top-[40%] right-[10%] w-96 h-96 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, hsl(142 76% 36% / 0.10) 0%, transparent 70%)", filter: "blur(50px)" }} />
        <div className="landing-orb-3 absolute bottom-[10%] left-[30%] w-64 h-64 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, hsl(271 91% 48% / 0.10) 0%, transparent 70%)", filter: "blur(36px)" }} />

        {/* Animated scan line */}
        <div className="landing-scan absolute left-0 right-0 h-[2px] pointer-events-none"
          style={{ background: "linear-gradient(90deg, transparent, hsl(217 91% 48% / 0.5), transparent)" }} />

        {/* ── TICKER TAPE ── */}
        <div className="relative z-10 border-b border-border/30 bg-background/30 backdrop-blur-sm overflow-hidden flex items-center h-9 shrink-0">
          <div className="flex items-center gap-0 landing-ticker whitespace-nowrap">
            {tickerRow.map((t, i) => (
              <span key={i} className="inline-flex items-center gap-2 px-5 text-xs border-r border-border/20">
                <span className="font-semibold text-foreground">{t.name}</span>
                <span className="tabular-nums font-mono">{t.price}</span>
                <span className={`flex items-center gap-0.5 font-semibold ${t.up ? "text-emerald-500" : "text-red-500"}`}>
                  {t.up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {t.change}
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* ── MAIN HERO CONTENT ── */}
        <div className="relative z-10 flex flex-col justify-center flex-1 p-8 lg:p-12 xl:p-16 space-y-8">

          {/* Logo + name */}
          <div className="landing-fade-up flex items-center gap-2.5">
            <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary shadow-lg">
              <Bot className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold tracking-tight" data-testid="text-app-name-landing">KyroTrade</span>
            <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">BETA</Badge>
          </div>

          {/* Headline */}
          <div className="landing-fade-up-1 space-y-4 max-w-xl">
            <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/10 text-xs">
              <span className="pulse-dot inline-block w-1.5 h-1.5 bg-emerald-400 rounded-full mr-2" />
              Live · NSE India · Zerodha Kite Connect
            </Badge>
            <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight leading-[1.1]" data-testid="text-hero-title">
              Autonomous Trading<br />
              for{" "}
              <span style={{ background: "linear-gradient(135deg, hsl(217 91% 58%), hsl(142 76% 46%))", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                NIFTY & BankNifty
              </span>
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed">
              12 built-in strategies, AI-driven signals, live broker execution and 5-year F&O backtests — no manual intervention required.
            </p>
          </div>

          {/* Stats row */}
          <div className="landing-fade-up-2 grid grid-cols-3 gap-3 max-w-xl">
            {[
              { v: "+79.9%", l: "5-Yr Return",   s: "₹5L → ₹8.99L"    },
              { v: "12",     l: "Strategies",    s: "Built-in & ready"  },
              { v: "<1s",    l: "Execution",     s: "via Kite Connect"  },
            ].map(st => (
              <div key={st.l}
                className="glow-border rounded-xl border border-primary/20 bg-background/50 backdrop-blur p-3 space-y-0.5">
                <p className="text-xl font-bold text-primary tabular-nums">{st.v}</p>
                <p className="text-[11px] font-semibold text-foreground">{st.l}</p>
                <p className="text-[10px] text-muted-foreground">{st.s}</p>
              </div>
            ))}
          </div>

          {/* Equity chart preview */}
          <div className="landing-fade-up-3 max-w-2xl rounded-xl border border-border/50 bg-background/40 backdrop-blur p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-semibold">EMA Crossover · NIFTY 50 · 5-Year Backtest</span>
                <Badge variant="outline" className="text-[9px] h-4 px-1.5 border-emerald-500/30 text-emerald-500">Simulated</Badge>
              </div>
              <div className="flex items-center gap-1 text-emerald-500">
                <ArrowUpRight className="w-3 h-3" />
                <span className="text-xs font-bold">+79.9%</span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={70}>
              <AreaChart data={EQUITY_DEMO} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="heroGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="hsl(217 91% 48%)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="hsl(217 91% 48%)" stopOpacity={0}    />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="v" stroke="hsl(217 91% 58%)" fill="url(#heroGrad)" strokeWidth={2} dot={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 6, fontSize: 10 }}
                  formatter={(v: any) => ["₹" + v.toLocaleString("en-IN"), "Equity"]}
                  labelFormatter={() => ""}
                />
              </AreaChart>
            </ResponsiveContainer>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Mar 2021 · ₹5,00,000</span>
              <span className="text-emerald-500 font-medium">45 trades · Max DD 12.4%</span>
              <span>Mar 2026 · ₹8,99,000</span>
            </div>
          </div>

          {/* Feature grid */}
          <div className="landing-fade-up-4 grid grid-cols-2 lg:grid-cols-3 gap-2.5 max-w-2xl">
            {FEATURES.map(f => (
              <div key={f.title}
                className="flex items-start gap-2.5 p-3 rounded-lg border border-border/30 bg-background/30 backdrop-blur hover:border-primary/30 hover:bg-background/50 transition-all group">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-primary/10 shrink-0 mt-0.5 group-hover:bg-primary/20 transition-colors">
                  <f.icon className="w-3.5 h-3.5 text-primary" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold leading-tight">{f.title}</p>
                  <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom disclaimer */}
        <p className="relative z-10 px-8 pb-4 text-[10px] text-muted-foreground/60">
          Backtested on 5 years of real NSE data · Results do not guarantee future performance
        </p>
      </div>

      {/* ── RIGHT AUTH PANEL ── */}
      <div className="w-full lg:w-[420px] xl:w-[460px] shrink-0 flex items-center justify-center p-8 lg:p-12 border-t lg:border-t-0 lg:border-l border-border/40 bg-card/60 backdrop-blur-xl">
        <div className="w-full max-w-sm space-y-6">

          {/* Auth header */}
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <div className="relative flex items-center justify-center w-14 h-14 rounded-2xl bg-primary shadow-xl shadow-primary/30">
                <Bot className="w-7 h-7 text-primary-foreground" />
                <span className="absolute -top-1 -right-1 flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500 border-2 border-card">
                  <Cpu className="w-2 h-2 text-white" />
                </span>
              </div>
            </div>
            <div>
              <h2 className="text-xl font-bold" data-testid="text-auth-title">Welcome to KyroTrade</h2>
              <p className="text-sm text-muted-foreground">Sign in or create your account to begin</p>
            </div>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login" data-testid="tab-login">Sign In</TabsTrigger>
              <TabsTrigger value="register" data-testid="tab-register">Register</TabsTrigger>
            </TabsList>

            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-3 mt-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Username</label>
                  <Input placeholder="Enter username" value={loginData.username}
                    onChange={e => setLoginData(p => ({ ...p, username: e.target.value }))}
                    data-testid="input-login-username" autoComplete="username" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Password</label>
                  <Input type="password" placeholder="Enter password" value={loginData.password}
                    onChange={e => setLoginData(p => ({ ...p, password: e.target.value }))}
                    data-testid="input-login-password" autoComplete="current-password" />
                </div>
                <Button type="submit" className="w-full gap-2 shadow-md shadow-primary/20" disabled={isLoading} data-testid="button-login">
                  {isLoading ? "Signing in…" : <><span>Sign In</span><ChevronRight className="w-4 h-4" /></>}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register">
              <form onSubmit={handleRegister} className="space-y-3 mt-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Username</label>
                  <Input placeholder="Choose a username" value={registerData.username}
                    onChange={e => setRegisterData(p => ({ ...p, username: e.target.value }))}
                    data-testid="input-register-username" autoComplete="username" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Email</label>
                  <Input type="email" placeholder="you@email.com" value={registerData.email}
                    onChange={e => setRegisterData(p => ({ ...p, email: e.target.value }))}
                    data-testid="input-register-email" autoComplete="email" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Password</label>
                  <Input type="password" placeholder="Create a strong password" value={registerData.password}
                    onChange={e => setRegisterData(p => ({ ...p, password: e.target.value }))}
                    data-testid="input-register-password" autoComplete="new-password" />
                </div>
                <Button type="submit" className="w-full gap-2 shadow-md shadow-primary/20" disabled={isLoading} data-testid="button-register">
                  {isLoading ? "Creating account…" : <><span>Create Account</span><ChevronRight className="w-4 h-4" /></>}
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          {/* Feature pills */}
          <div className="pt-2 border-t border-border/40 space-y-2">
            <p className="text-[10px] text-center text-muted-foreground font-semibold uppercase tracking-widest">What you get</p>
            <div className="flex flex-wrap gap-1.5 justify-center">
              {[
                { icon: Activity,   label: "Live P&L" },
                { icon: BarChart2,  label: "Backtesting" },
                { icon: ShieldCheck,label: "Risk Mgmt" },
                { icon: Zap,        label: "Auto Execution" },
                { icon: Brain,      label: "AI Signals" },
                { icon: TrendingUp, label: "12 Strategies" },
              ].map(p => (
                <div key={p.label} className="flex items-center gap-1 px-2 py-1 rounded-full border border-border/50 bg-muted/30 text-[10px] font-medium text-muted-foreground">
                  <p.icon className="w-3 h-3 text-primary" />
                  {p.label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
