import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bot, TrendingUp, ShieldCheck, Zap } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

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
    <div className="min-h-screen flex bg-background">
      <div className="flex-1 flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-3">
              <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary">
                <Bot className="w-6 h-6 text-primary-foreground" />
              </div>
            </div>
            <CardTitle className="text-2xl" data-testid="text-auth-title">AlgoTrader</CardTitle>
            <CardDescription>Autonomous Algorithmic Trading Platform</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="login">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login" data-testid="tab-login">Login</TabsTrigger>
                <TabsTrigger value="register" data-testid="tab-register">Register</TabsTrigger>
              </TabsList>
              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-4 mt-4">
                  <Input
                    placeholder="Username"
                    value={loginData.username}
                    onChange={e => setLoginData(p => ({ ...p, username: e.target.value }))}
                    data-testid="input-login-username"
                  />
                  <Input
                    type="password"
                    placeholder="Password"
                    value={loginData.password}
                    onChange={e => setLoginData(p => ({ ...p, password: e.target.value }))}
                    data-testid="input-login-password"
                  />
                  <Button type="submit" className="w-full" disabled={isLoading} data-testid="button-login">
                    {isLoading ? "Signing in..." : "Sign In"}
                  </Button>
                  <p className="text-xs text-center text-muted-foreground">
                    Demo: username <span className="font-mono">demo</span> / password <span className="font-mono">demo123</span>
                  </p>
                </form>
              </TabsContent>
              <TabsContent value="register">
                <form onSubmit={handleRegister} className="space-y-4 mt-4">
                  <Input
                    placeholder="Username"
                    value={registerData.username}
                    onChange={e => setRegisterData(p => ({ ...p, username: e.target.value }))}
                    data-testid="input-register-username"
                  />
                  <Input
                    type="email"
                    placeholder="Email"
                    value={registerData.email}
                    onChange={e => setRegisterData(p => ({ ...p, email: e.target.value }))}
                    data-testid="input-register-email"
                  />
                  <Input
                    type="password"
                    placeholder="Password"
                    value={registerData.password}
                    onChange={e => setRegisterData(p => ({ ...p, password: e.target.value }))}
                    data-testid="input-register-password"
                  />
                  <Button type="submit" className="w-full" disabled={isLoading} data-testid="button-register">
                    {isLoading ? "Creating account..." : "Create Account"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      <div className="hidden lg:flex flex-1 bg-primary/5 items-center justify-center p-12">
        <div className="max-w-lg space-y-8">
          <h1 className="text-4xl font-bold tracking-tight" data-testid="text-hero-title">
            Trade Smarter with <span className="text-primary">AI-Powered</span> Algorithms
          </h1>
          <p className="text-lg text-muted-foreground">
            Fully autonomous trading for Nifty and BankNifty. Connect your broker, activate strategies, and let the system work for you.
          </p>
          <div className="grid grid-cols-1 gap-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex items-center justify-center w-8 h-8 rounded-md bg-primary/10">
                <TrendingUp className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="font-medium text-sm">10 Built-in Strategies</p>
                <p className="text-sm text-muted-foreground">From EMA crossover to AI predictions</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex items-center justify-center w-8 h-8 rounded-md bg-primary/10">
                <ShieldCheck className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="font-medium text-sm">Risk Management</p>
                <p className="text-sm text-muted-foreground">Automated stop losses and position limits</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex items-center justify-center w-8 h-8 rounded-md bg-primary/10">
                <Zap className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="font-medium text-sm">Real-time Execution</p>
                <p className="text-sm text-muted-foreground">Sub-second order placement via broker APIs</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
