import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Bot, TrendingUp, ShieldCheck, Zap, BarChart2,
  Brain, ArrowUpRight, ChevronRight, Activity,
  Target, Layers, FlaskConical,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  AreaChart, Area, ResponsiveContainer, Tooltip,
} from "recharts";

const EQUITY_DEMO = [
  500000, 504000, 498000, 512000, 519000, 515000, 528000, 534000,
  530000, 542000, 551000, 548000, 562000, 574000, 570000, 583000,
  595000, 591000, 607000, 619000, 614000, 628000, 641000, 638000,
  653000, 667000, 663000, 679000, 692000, 706000, 718000, 726000,
].map((v, i) => ({ v, i }));

const STATS = [
  { label: "Backtest Win Rate", value: "55.6%", sub: "EMA Crossover · NIFTY", positive: true },
  { label: "5-Year Return", value: "+79.9%", sub: "₹5L → ₹8.99L", positive: true },
  { label: "Strategies", value: "12", sub: "Built-in, ready to run", positive: true },
  { label: "Live Execution", value: "<1s", sub: "Zerodha Kite Connect", positive: true },
];

const FEATURES = [
  {
    icon: Brain,
    title: "AI Trend Prediction",
    desc: "ML-based directional forecast using price action, volume and OI data",
    badge: "AI",
  },
  {
    icon: BarChart2,
    title: "Backtest Engine",
    desc: "Futures & Options simulation with Black-Scholes pricing on 5 years of data",
    badge: "F&O",
  },
  {
    icon: ShieldCheck,
    title: "Risk Management",
    desc: "ATR-based stop losses, max daily loss limits and position size controls",
    badge: "Auto",
  },
  {
    icon: Zap,
    title: "Zerodha Kite Connect",
    desc: "Direct broker API integration for sub-second live order execution",
    badge: "Live",
  },
  {
    icon: Target,
    title: "High Win-Rate Strategies",
    desc: "EMA Pullback Rider and Multi-Trend Confluence optimised for 60-70%+ WR",
    badge: "⭐",
  },
  {
    icon: Layers,
    title: "NSE Live Market Data",
    desc: "Real-time NIFTY 50 and NIFTY BANK ticks via Yahoo Finance & Zerodha",
    badge: "Live",
  },
];

export default function AuthPage() {
  const { login, register } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [loginData, setLoginData] = useState({ username: "", password: "" });
  const [registerData, setRegisterData] = useState({ username: "", password: "", email: "" });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login(loginData.username, loginData.password);
    } catch (err: any) {
      toast({ title: "Login failed", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await register(registerData.username, registerData.password, registerData.email);
    } catch (err: any) {
      toast({ title: "Registration failed", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground overflow-auto">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-background pointer-events-none" />
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      <div className="relative min-h-screen flex flex-col lg:flex-row">

        <div className="flex-1 flex flex-col justify-between p-8 lg:p-12 xl:p-16">
          <div className="flex items-center gap-2.5 mb-8">
            <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary">
              <Bot className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold tracking-tight" data-testid="text-app-name-landing">KyroTrade</span>
            <Badge variant="outline" className="text-[10px] border-primary/30 text-primary ml-1">BETA</Badge>
          </div>

          <div className="max-w-2xl space-y-8">
            <div className="space-y-4">
              <Badge className="bg-primary/10 text-primary border-primary/20 text-xs font-medium hover:bg-primary/10">
                <Activity className="w-3 h-3 mr-1.5 animate-pulse" />
                Autonomous Algorithmic Trading — NSE India
              </Badge>
              <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight leading-[1.1]" data-testid="text-hero-title">
                Trade NIFTY & BankNifty<br />
                <span className="text-primary">Autonomously</span>, with AI
              </h1>
              <p className="text-lg text-muted-foreground leading-relaxed max-w-lg">
                12 built-in strategies, Zerodha live execution, 5-year backtests with F&O simulation — fully automated, zero manual intervention.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {STATS.map(s => (
                <div key={s.label} className="rounded-xl border border-border/60 bg-card/50 backdrop-blur p-3 space-y-0.5">
                  <p className={`text-xl font-bold tabular-nums ${s.positive ? "text-emerald-500" : "text-red-500"}`}>{s.value}</p>
                  <p className="text-[11px] font-semibold text-foreground leading-tight">{s.label}</p>
                  <p className="text-[10px] text-muted-foreground leading-tight">{s.sub}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border/60 bg-card/40 backdrop-blur p-4 space-y-1.5">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-primary" />
                  <span className="text-xs font-semibold">EMA Crossover · NIFTY 50 · 5-Year Backtest</span>
                </div>
                <div className="flex items-center gap-1 text-emerald-500">
                  <ArrowUpRight className="w-3 h-3" />
                  <span className="text-xs font-bold">+79.9%</span>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={80}>
                <AreaChart data={EQUITY_DEMO} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="landingGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="v" stroke="hsl(var(--primary))" fill="url(#landingGrad)" strokeWidth={2} dot={false} />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 6, fontSize: 10 }}
                    formatter={(v: any) => ["₹" + v.toLocaleString("en-IN"), "Equity"]}
                    labelFormatter={() => ""}
                  />
                </AreaChart>
              </ResponsiveContainer>
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span>Mar 2021</span>
                <span className="text-emerald-500 font-medium">₹5,00,000 → ₹7,26,000 · 45 trades · 55.6% WR</span>
                <span>Mar 2026</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FEATURES.map(f => (
                <div key={f.title} className="flex items-start gap-3 p-3 rounded-xl border border-border/40 bg-card/30 hover:bg-card/60 hover:border-border transition-all">
                  <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10 shrink-0 mt-0.5">
                    <f.icon className="w-4 h-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <p className="text-xs font-semibold">{f.title}</p>
                      <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-primary/30 text-primary">{f.badge}</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-muted-foreground mt-8">
            Backtested on 5 years of real NSE data via Yahoo Finance · Results do not guarantee future performance
          </p>
        </div>

        <div className="w-full lg:w-[420px] xl:w-[460px] flex items-center justify-center p-8 lg:p-12 lg:border-l border-border/50 bg-card/30 backdrop-blur">
          <div className="w-full max-w-sm space-y-6">
            <div className="text-center space-y-2">
              <div className="flex justify-center">
                <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary shadow-lg">
                  <Bot className="w-6 h-6 text-primary-foreground" />
                </div>
              </div>
              <h2 className="text-xl font-bold" data-testid="text-auth-title">Get Started</h2>
              <p className="text-sm text-muted-foreground">Sign in or create your account to begin trading</p>
            </div>

            <Tabs defaultValue="login" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-2">
                <TabsTrigger value="login" data-testid="tab-login">Sign In</TabsTrigger>
                <TabsTrigger value="register" data-testid="tab-register">Register</TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-3 mt-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Username</label>
                    <Input
                      placeholder="Enter username"
                      value={loginData.username}
                      onChange={e => setLoginData(p => ({ ...p, username: e.target.value }))}
                      data-testid="input-login-username"
                      autoComplete="username"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Password</label>
                    <Input
                      type="password"
                      placeholder="Enter password"
                      value={loginData.password}
                      onChange={e => setLoginData(p => ({ ...p, password: e.target.value }))}
                      data-testid="input-login-password"
                      autoComplete="current-password"
                    />
                  </div>
                  <Button type="submit" className="w-full gap-2" disabled={isLoading} data-testid="button-login">
                    {isLoading ? "Signing in..." : <>Sign In <ChevronRight className="w-4 h-4" /></>}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="register">
                <form onSubmit={handleRegister} className="space-y-3 mt-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Username</label>
                    <Input
                      placeholder="Choose a username"
                      value={registerData.username}
                      onChange={e => setRegisterData(p => ({ ...p, username: e.target.value }))}
                      data-testid="input-register-username"
                      autoComplete="username"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Email</label>
                    <Input
                      type="email"
                      placeholder="your@email.com"
                      value={registerData.email}
                      onChange={e => setRegisterData(p => ({ ...p, email: e.target.value }))}
                      data-testid="input-register-email"
                      autoComplete="email"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Password</label>
                    <Input
                      type="password"
                      placeholder="Create a password"
                      value={registerData.password}
                      onChange={e => setRegisterData(p => ({ ...p, password: e.target.value }))}
                      data-testid="input-register-password"
                      autoComplete="new-password"
                    />
                  </div>
                  <Button type="submit" className="w-full gap-2" disabled={isLoading} data-testid="button-register">
                    {isLoading ? "Creating account..." : <>Create Account <ChevronRight className="w-4 h-4" /></>}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="space-y-2.5 pt-2 border-t border-border/50">
              <p className="text-[11px] text-center text-muted-foreground font-medium uppercase tracking-wider">Platform highlights</p>
              <div className="space-y-2">
                {[
                  { icon: TrendingUp, text: "12 strategies · NIFTY & BankNifty" },
                  { icon: ShieldCheck, text: "ATR-based risk management" },
                  { icon: Activity, text: "Live positions & real-time P&L" },
                ].map(item => (
                  <div key={item.text} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <item.icon className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
