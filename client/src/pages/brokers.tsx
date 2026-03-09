import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Trash2, Plug, CheckCircle2, XCircle, ExternalLink, RefreshCw, Wallet, IndianRupee, Copy, Info } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { BrokerConnection } from "@shared/schema";

function CallbackUrlBox({ url }: { url: string }) {
  const { toast } = useToast();
  const copy = () => {
    navigator.clipboard.writeText(url);
    toast({ title: "Copied to clipboard" });
  };
  return (
    <div className="flex items-center gap-2 p-2 rounded-md bg-muted border border-border">
      <code className="text-xs flex-1 break-all select-all" data-testid="text-callback-url">{url}</code>
      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={copy} data-testid="button-copy-url">
        <Copy className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}

export default function BrokersPage() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ apiKey: "", apiSecret: "" });
  const { toast } = useToast();

  const callbackUrl = `${window.location.origin}/api/brokers/zerodha/callback`;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "true") {
      toast({ title: "Zerodha connected", description: "Your Zerodha account has been linked successfully." });
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      window.history.replaceState({}, "", "/brokers");
    }
    const error = params.get("broker_error");
    if (error) {
      toast({ title: "Connection failed", description: decodeURIComponent(error), variant: "destructive" });
      window.history.replaceState({}, "", "/brokers");
    }
  }, []);

  const { data: connections = [], isLoading } = useQuery<BrokerConnection[]>({
    queryKey: ["/api/brokers"],
  });

  const { data: margins } = useQuery<any>({
    queryKey: ["/api/zerodha/margins"],
    enabled: connections.some(c => c.broker === "zerodha" && c.isActive && (c as any).accessToken === "active"),
  });

  const { data: profile } = useQuery<any>({
    queryKey: ["/api/zerodha/profile"],
    enabled: connections.some(c => c.broker === "zerodha" && c.isActive && (c as any).accessToken === "active"),
  });

  const createMutation = useMutation({
    mutationFn: async (data: { broker: string; apiKey: string; apiSecret: string }) => {
      const res = await apiRequest("POST", "/api/brokers", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      setOpen(false);
      setForm({ apiKey: "", apiSecret: "" });
      toast({ title: "Broker saved", description: "Now click 'Login to Zerodha' to activate." });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/brokers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      toast({ title: "Broker removed" });
    },
  });

  const loginMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("GET", `/api/brokers/${id}/login-url`);
      return res.json();
    },
    onSuccess: (data: { loginUrl: string }) => {
      window.location.href = data.loginUrl;
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const equityMargin = margins?.equity;
  const availableBalance = equityMargin?.available?.live_balance || equityMargin?.net || 0;
  const usedMargin = equityMargin?.utilised?.debits || 0;

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(2)].map((_, i) => (
            <Card key={i}><CardContent className="p-5"><Skeleton className="h-28 w-full" /></CardContent></Card>
          ))}
        </div>
      </div>
    );
  }

  const zerodhaConn = connections.find(c => c.broker === "zerodha");
  const isConnected = zerodhaConn && zerodhaConn.isActive && (zerodhaConn as any).accessToken === "active";

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-brokers-title">Zerodha Broker</h1>
          <p className="text-sm text-muted-foreground">Connect your Zerodha Kite account for live trading</p>
        </div>
        {!zerodhaConn && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-broker">
                <Plus className="w-4 h-4 mr-2" />
                Connect Zerodha
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Connect Zerodha Kite</DialogTitle>
                <DialogDescription>
                  Get your API credentials from{" "}
                  <a href="https://developers.kite.trade" target="_blank" rel="noreferrer" className="text-primary underline">
                    developers.kite.trade
                  </a>
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 mt-2">
                <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-amber-500 shrink-0" />
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">Required: Set this as your Redirect URL in Kite Connect app</p>
                  </div>
                  <CallbackUrlBox url={callbackUrl} />
                  <p className="text-xs text-muted-foreground">
                    In your Kite app settings, add the URL above as the <strong>Redirect URL</strong>. Without this, login will fail.
                  </p>
                </div>
                <Input
                  placeholder="API Key"
                  value={form.apiKey}
                  onChange={e => setForm(p => ({ ...p, apiKey: e.target.value }))}
                  data-testid="input-api-key"
                />
                <Input
                  type="password"
                  placeholder="API Secret"
                  value={form.apiSecret}
                  onChange={e => setForm(p => ({ ...p, apiSecret: e.target.value }))}
                  data-testid="input-api-secret"
                />
                <Button
                  className="w-full"
                  onClick={() => createMutation.mutate({ broker: "zerodha", apiKey: form.apiKey, apiSecret: form.apiSecret })}
                  disabled={!form.apiKey || !form.apiSecret || createMutation.isPending}
                  data-testid="button-connect-broker"
                >
                  {createMutation.isPending ? "Saving..." : "Save & Continue"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-2 flex-1">
              <p className="text-sm font-semibold">Kite Connect Redirect URL</p>
              <p className="text-xs text-muted-foreground">
                Copy this URL and paste it as the <strong>Redirect URL</strong> in your Kite Connect app at{" "}
                <a href="https://developers.kite.trade/apps" target="_blank" rel="noreferrer" className="text-primary underline">
                  developers.kite.trade/apps
                </a>. This must match exactly, or login will fail.
              </p>
              <CallbackUrlBox url={callbackUrl} />
            </div>
          </div>
        </CardContent>
      </Card>

      {!zerodhaConn ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Plug className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-1" data-testid="text-no-broker">No broker connected</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Connect your Zerodha Kite account to start live trading
            </p>
            <Button onClick={() => setOpen(true)} data-testid="button-add-broker-empty">
              <Plus className="w-4 h-4 mr-2" />
              Connect Zerodha
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="hover-elevate" data-testid={`card-broker-${zerodhaConn.id}`}>
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className={`flex items-center justify-center w-10 h-10 rounded-lg ${isConnected ? "bg-emerald-500/10" : "bg-muted"}`}>
                    <Plug className={`w-5 h-5 ${isConnected ? "text-emerald-500" : "text-muted-foreground"}`} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">Zerodha Kite</h3>
                    <p className="text-xs text-muted-foreground">
                      {profile ? `${profile.user_name || profile.user_id} (${profile.user_id})` : "Kite Connect API"}
                    </p>
                  </div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => deleteMutation.mutate(zerodhaConn.id)}
                  data-testid={`button-delete-broker-${zerodhaConn.id}`}
                >
                  <Trash2 className="w-4 h-4 text-muted-foreground" />
                </Button>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-muted-foreground">Status</span>
                  <div className="flex items-center gap-1">
                    {isConnected ? (
                      <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /><span className="text-xs text-emerald-500">Session Active</span></>
                    ) : (
                      <><XCircle className="w-3.5 h-3.5 text-amber-500" /><span className="text-xs text-amber-500">Login Required</span></>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-muted-foreground">API Key</span>
                  <span className="text-xs font-mono">{zerodhaConn.apiKey}</span>
                </div>
                {(zerodhaConn as any).lastConnected && (
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs text-muted-foreground">Last Connected</span>
                    <span className="text-xs">{new Date((zerodhaConn as any).lastConnected).toLocaleString()}</span>
                  </div>
                )}
              </div>

              {!isConnected ? (
                <Button
                  className="w-full mt-4"
                  onClick={() => loginMutation.mutate(zerodhaConn.id)}
                  disabled={loginMutation.isPending}
                  data-testid="button-login-zerodha"
                >
                  <ExternalLink className="w-4 h-4 mr-2" />
                  {loginMutation.isPending ? "Redirecting..." : "Login to Zerodha"}
                </Button>
              ) : (
                <Button
                  className="w-full mt-4"
                  variant="secondary"
                  onClick={() => loginMutation.mutate(zerodhaConn.id)}
                  data-testid="button-refresh-session"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Refresh Session
                </Button>
              )}
            </CardContent>
          </Card>

          {isConnected && equityMargin && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="hover-elevate">
                <CardContent className="p-5">
                  <div className="flex items-center gap-2 mb-2">
                    <Wallet className="w-4 h-4 text-primary" />
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Available Balance</p>
                  </div>
                  <p className="text-2xl font-bold tabular-nums" data-testid="text-available-balance">
                    <IndianRupee className="w-5 h-5 inline -mt-0.5" />
                    {availableBalance.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                  </p>
                </CardContent>
              </Card>
              <Card className="hover-elevate">
                <CardContent className="p-5">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Used Margin</p>
                  <p className="text-2xl font-bold tabular-nums" data-testid="text-used-margin">
                    <IndianRupee className="w-5 h-5 inline -mt-0.5" />
                    {usedMargin.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                  </p>
                </CardContent>
              </Card>
              <Card className="hover-elevate">
                <CardContent className="p-5">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Opening Balance</p>
                  <p className="text-2xl font-bold tabular-nums" data-testid="text-opening-balance">
                    <IndianRupee className="w-5 h-5 inline -mt-0.5" />
                    {(equityMargin?.available?.opening_balance || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">How to connect</CardTitle>
          <CardDescription>Follow these steps to link your Zerodha account</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[
              {
                step: "1",
                title: "Create a Kite Connect app",
                desc: "Go to developers.kite.trade → Apps → Create new app"
              },
              {
                step: "2",
                title: "Set the Redirect URL",
                desc: `In your Kite app settings, paste this exact URL as the Redirect URL: ${callbackUrl}`
              },
              {
                step: "3",
                title: "Save API credentials",
                desc: "Copy your API Key and API Secret, then click 'Connect Zerodha' to save them here"
              },
              {
                step: "4",
                title: "Login to Zerodha",
                desc: "Click 'Login to Zerodha' to authenticate via Kite Connect OAuth and activate live data"
              },
            ].map(s => (
              <div key={s.step} className="flex items-start gap-3">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-primary/10 text-primary text-xs font-bold shrink-0">
                  {s.step}
                </div>
                <div>
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="text-xs text-muted-foreground break-all">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
