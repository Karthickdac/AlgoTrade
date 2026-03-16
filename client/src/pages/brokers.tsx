import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Plus, Trash2, Plug, CheckCircle2, XCircle, ExternalLink,
  Wallet, Copy, Info, ArrowRight, RefreshCw, KeyRound,
  AlertTriangle, ShieldAlert,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { BrokerConnection } from "@shared/schema";

interface SupportedBroker {
  id: string;
  name: string;
  logo: string;
  color: string;
  authType: "oauth" | "direct" | "credentials";
  fields: { key: string; label: string; placeholder: string }[];
  description: string;
  devUrl: string;
}

const AUTH_TYPE_LABEL: Record<string, string> = {
  oauth: "OAuth",
  direct: "API Key",
  credentials: "Login",
};

function CallbackUrlBox({ url }: { url: string }) {
  const { toast } = useToast();
  const copy = () => { navigator.clipboard.writeText(url); toast({ title: "Copied to clipboard" }); };
  return (
    <div className="flex items-center gap-2 p-2 rounded-md bg-muted border border-border">
      <code className="text-xs flex-1 break-all select-all" data-testid="text-callback-url">{url}</code>
      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={copy} data-testid="button-copy-url">
        <Copy className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}

function BrokerLogo({ broker }: { broker: SupportedBroker }) {
  return (
    <div
      className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm shrink-0"
      style={{ backgroundColor: broker.color + "22", color: broker.color, border: `1px solid ${broker.color}40` }}
    >
      {broker.logo}
    </div>
  );
}

function AddBrokerDialog({ supported }: { supported: SupportedBroker[] }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"pick" | "form">("pick");
  const [selected, setSelected] = useState<SupportedBroker | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});

  const reset = () => { setStep("pick"); setSelected(null); setForm({}); };
  const close = () => { setOpen(false); setTimeout(reset, 300); };
  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(p => ({ ...p, [key]: e.target.value }));

  const callbackUrl = `${window.location.origin}/api/brokers/zerodha/callback`;

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      const { apiKey, apiSecret, clientId } = form;
      const extra: Record<string, string> = {};
      if (clientId) extra.clientId = clientId;
      const res = await apiRequest("POST", "/api/brokers", {
        broker: selected.id,
        apiKey,
        apiSecret: apiSecret ?? "",
        extra,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      toast({ title: "Broker saved", description: selected?.authType === "oauth" ? "Click 'Login' to authenticate." : "Click 'Connect' to activate." });
      close();
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const canSubmit = () => selected ? selected.fields.every(f => !!form[f.key]) : false;

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setTimeout(reset, 300); }}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid="button-add-broker">
          <Plus className="w-4 h-4 mr-1.5" /> Add Broker
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{step === "pick" ? "Choose a Broker" : `Connect ${selected?.name}`}</DialogTitle>
          <DialogDescription>
            {step === "pick"
              ? "Select the broker you want to link to KyroTrade"
              : `Enter your ${selected?.name} developer credentials`}
          </DialogDescription>
        </DialogHeader>

        {step === "pick" ? (
          <div className="space-y-2 pt-2">
            {supported.map(b => (
              <button
                key={b.id}
                className="w-full flex items-center gap-3 p-3 rounded-lg border border-border hover:bg-muted/50 transition-colors text-left"
                onClick={() => { setSelected(b); setStep("form"); }}
                data-testid={`button-select-broker-${b.id}`}
              >
                <BrokerLogo broker={b} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm">{b.name}</p>
                    <Badge variant="outline" className="text-[10px] px-1.5">{AUTH_TYPE_LABEL[b.authType]}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{b.description}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        ) : selected ? (
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 border border-border/50">
              <BrokerLogo broker={selected} />
              <div>
                <p className="font-medium text-sm">{selected.name}</p>
                <a href={selected.devUrl} target="_blank" rel="noopener noreferrer"
                  className="text-xs text-primary flex items-center gap-1 hover:underline">
                  Developer portal <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
            </div>

            {selected.id === "zerodha" && (
              <div className="space-y-3">
                <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-xs space-y-2">
                  <p className="font-semibold text-blue-300 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5" /> Where to find your Zerodha API Key &amp; Secret
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5 text-muted-foreground">
                    <li>
                      Open <a href="https://developers.kite.trade/apps" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">developers.kite.trade/apps</a> and log in with your Zerodha account.
                    </li>
                    <li>Click on your app (or create one with <strong className="text-slate-300">+Create new app</strong>).</li>
                    <li>
                      Copy the <strong className="text-yellow-300">API Key</strong> shown on the app page — it looks like <code className="bg-black/30 px-1 rounded text-yellow-300">ab12cd34</code> (8 alphanumeric chars).
                    </li>
                    <li>
                      Copy the <strong className="text-yellow-300">API Secret</strong> from the same page — it is longer (typically 20–32 chars).
                    </li>
                    <li>
                      Paste the <strong className="text-red-300">Redirect URL</strong> below into your Kite app settings.
                    </li>
                  </ol>
                  <div className="pt-1 border-t border-blue-500/20 space-y-1">
                    <p className="text-muted-foreground text-[11px]">Redirect / Callback URL — paste this in your Kite app:</p>
                    <CallbackUrlBox url={callbackUrl} />
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {selected.fields.map(field => (
                <div key={field.key} className="space-y-1.5">
                  <Label htmlFor={field.key}>
                    {field.label}
                    {selected.id === "zerodha" && field.key === "apiKey" && (
                      <span className="ml-1 text-[10px] text-muted-foreground font-normal">(from developers.kite.trade, NOT your client ID)</span>
                    )}
                  </Label>
                  <Input
                    id={field.key}
                    placeholder={field.placeholder}
                    value={form[field.key] ?? ""}
                    onChange={set(field.key)}
                    type={field.key.toLowerCase().includes("secret") || field.key.toLowerCase().includes("password") ? "password" : "text"}
                    data-testid={`input-broker-${field.key}`}
                  />
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setStep("pick")}>Back</Button>
              <Button
                className="flex-1"
                disabled={!canSubmit() || createMutation.isPending}
                onClick={() => createMutation.mutate()}
                data-testid="button-save-broker"
              >
                {createMutation.isPending ? "Saving..." : "Save Credentials"}
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ConnectDialog({ conn, broker }: { conn: BrokerConnection; broker?: SupportedBroker }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(p => ({ ...p, [key]: e.target.value }));

  const sessionFields = conn.broker === "angelone"
    ? [
        { key: "password", label: "MPIN / Password", placeholder: "Your Angel One MPIN", type: "password" },
        { key: "totp",     label: "TOTP (6-digit)",  placeholder: "Current TOTP code",   type: "number" },
      ]
    : [];

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/brokers/${conn.id}/connect`, form);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/broker/margins"] });
      toast({ title: `${broker?.name ?? conn.broker} connected!` });
      setOpen(false);
    },
    onError: (err: any) => toast({ title: "Connection failed", description: err.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={conn.isActive ? "outline" : "default"} data-testid={`button-connect-${conn.id}`}>
          <Plug className="w-3.5 h-3.5 mr-1.5" />
          {conn.isActive ? "Re-connect" : "Connect"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Connect {broker?.name ?? conn.broker}</DialogTitle>
          <DialogDescription>
            {sessionFields.length === 0
              ? "Authenticate using your stored API Key and Client ID."
              : "Provide your session credentials. TOTP is required for each new session."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          {sessionFields.map(f => (
            <div key={f.key} className="space-y-1.5">
              <Label>{f.label}</Label>
              <Input
                type={f.type}
                placeholder={f.placeholder}
                value={form[f.key] ?? ""}
                onChange={set(f.key)}
                data-testid={`input-connect-${f.key}`}
              />
            </div>
          ))}
          <Button
            className="w-full"
            disabled={connectMutation.isPending || !sessionFields.every(f => !!form[f.key])}
            onClick={() => connectMutation.mutate()}
            data-testid="button-confirm-connect"
          >
            {connectMutation.isPending ? "Connecting..." : "Connect"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PasteTokenDialog({ conn, broker, isActive }: { conn: BrokerConnection; broker?: SupportedBroker; isActive?: boolean }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [loginUrl, setLoginUrl] = useState<string | null>(null);
  const [loginUrlLoading, setLoginUrlLoading] = useState(false);

  const fetchLoginUrl = async () => {
    setLoginUrlLoading(true);
    try {
      const res = await apiRequest("GET", `/api/brokers/${conn.id}/login-url`);
      const data = await res.json();
      setLoginUrl(data.loginUrl);
      return data.loginUrl as string;
    } catch {
      toast({ title: "Could not fetch login URL", variant: "destructive" });
      return null;
    } finally {
      setLoginUrlLoading(false);
    }
  };

  const openZerodhaLogin = async () => {
    const url = loginUrl ?? await fetchLoginUrl();
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      setTokenError(null);
      const res = await apiRequest("POST", `/api/brokers/${conn.id}/manual-token`, { requestToken: token.trim() });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.message ?? "Token exchange failed");
      }
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/broker/margins"] });
      toast({ title: `Connected${data.userName ? ` as ${data.userName}` : ""}!`, description: "Access token verified and saved." });
      setOpen(false);
      setToken("");
      setTokenError(null);
    },
    onError: (err: any) => {
      setTokenError(err.message ?? "Unknown error");
    },
  });

  const isInvalidKey = tokenError?.toLowerCase().includes("invalid") && tokenError?.toLowerCase().includes("api_key");
  const isTokenReused = tokenError?.toLowerCase().includes("token");

  return (
    <Dialog open={open} onOpenChange={(v) => {
      setOpen(v);
      if (v) { setLoginUrl(null); fetchLoginUrl(); }
      else { setToken(""); setTokenError(null); setLoginUrl(null); }
    }}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant={isActive ? "outline" : "default"}
          data-testid={`button-paste-token-${conn.id}`}
        >
          <KeyRound className="w-3.5 h-3.5 mr-1.5" />
          {isActive ? "Re-connect" : "Connect"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isActive ? "Re-connect Zerodha" : "Connect Zerodha"}</DialogTitle>
          <DialogDescription>
            Zerodha tokens expire daily at midnight IST. Follow the steps below to get a fresh token.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">

          {/* Error message */}
          {tokenError && (
            <Alert variant="destructive" className="border-red-500/40 bg-red-500/10">
              <ShieldAlert className="w-4 h-4" />
              <AlertTitle className="text-sm">
                {isInvalidKey ? "Invalid API Key" : "Token Rejected"}
              </AlertTitle>
              <AlertDescription className="text-xs space-y-2 mt-1">
                <p>{tokenError}</p>
                {isInvalidKey && (
                  <div className="space-y-1 pt-1 border-t border-red-500/20">
                    <p className="font-semibold">The API key saved does not match any active Zerodha app. Check:</p>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>Did you copy the <strong>API Key</strong> (not the API Secret) from <a href="https://developers.kite.trade/apps" target="_blank" className="underline text-red-300">developers.kite.trade/apps</a>?</li>
                      <li>Is your Kite Connect app in <strong>Published</strong> state (not Draft)?</li>
                      <li>Delete this broker entry, paste the correct API Key &amp; Secret, then try again.</li>
                    </ul>
                  </div>
                )}
                {!isInvalidKey && isTokenReused && (
                  <p className="pt-1 border-t border-red-500/20">
                    The <code>request_token</code> can only be used once. Please click the Zerodha login link again to get a fresh token.
                  </p>
                )}
              </AlertDescription>
            </Alert>
          )}

          {/* Pre-flight checklist */}
          <div className="rounded-lg border border-slate-500/30 bg-slate-500/5 p-3 text-xs space-y-2">
            <p className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" /> Before you start — verify your Kite app settings
            </p>
            <ol className="list-decimal pl-4 space-y-1.5 text-muted-foreground">
              <li>Go to <a href="https://developers.kite.trade/apps" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">developers.kite.trade/apps</a> and open your app.</li>
              <li>Confirm the <strong className="text-slate-300">Redirect URL</strong> is set to:
                <code className="block bg-black/40 px-2 py-1 rounded mt-1 break-all text-[10px] text-slate-300 select-all">
                  {window.location.origin}/api/brokers/zerodha/callback
                </code>
              </li>
              <li>Make sure your app status is <strong className="text-emerald-400">Published</strong>, not Draft.</li>
              <li>The <strong className="text-slate-300">API Key</strong> saved here: <code className="bg-black/30 px-1 rounded">{conn.apiKey}</code>{(conn as any).apiKeyLength && <span className="ml-1 opacity-60">({(conn as any).apiKeyLength} chars)</span>}</li>
            </ol>
          </div>

          {/* Step 1 */}
          <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-xs space-y-2">
            <p className="font-semibold text-blue-300">Step 1 — Open Zerodha Login</p>
            <button
              onClick={openZerodhaLogin}
              disabled={loginUrlLoading}
              className="flex items-center gap-1.5 text-blue-400 hover:underline font-medium disabled:opacity-60 disabled:cursor-wait"
              data-testid="link-zerodha-login"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {loginUrlLoading ? "Loading login link…" : "Click here to login to Zerodha"}
            </button>
            <p className="text-muted-foreground">Login with your Zerodha credentials. You'll be redirected back after login.</p>
          </div>

          {/* Step 2 */}
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-2 text-amber-300">
            <p className="font-semibold">Step 2 — Copy the token from the URL bar</p>
            <p className="text-amber-300/80">After login, even if the redirect page looks blank or shows an error, look at the browser address bar. It will contain:</p>
            <code className="block bg-black/30 px-2 py-1 rounded text-[10px] break-all">
              …?<span className="text-green-400 font-bold">request_token=AbCdEf123456</span>&amp;status=success
            </code>
            <p className="text-amber-300/80">Copy <strong>only the value</strong> after <code className="bg-amber-500/20 px-1 rounded">request_token=</code> and paste below.</p>
            <p className="text-amber-300/60 italic">Note: Each token works only once and expires in minutes.</p>
          </div>

          {/* Step 3 — paste area */}
          <div className="space-y-1.5">
            <Label>Step 3 — Paste Request Token</Label>
            <Textarea
              placeholder="Paste the request_token value here…"
              value={token}
              onChange={e => { setToken(e.target.value); setTokenError(null); }}
              className="font-mono text-xs h-16 resize-none"
              data-testid="input-manual-token"
            />
          </div>

          <Button
            className="w-full"
            disabled={token.trim().length < 5 || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            data-testid="button-submit-token"
          >
            {saveMutation.isPending ? "Exchanging token…" : "Exchange & Connect"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function BrokersPage() {
  const { toast } = useToast();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "true") {
      toast({ title: "Zerodha connected!", description: "Your account has been linked." });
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

  const { data: supported = [] } = useQuery<SupportedBroker[]>({
    queryKey: ["/api/brokers/supported"],
  });

  const { data: connections = [], isLoading } = useQuery<BrokerConnection[]>({
    queryKey: ["/api/brokers"],
  });

  const { data: margins } = useQuery<any>({
    queryKey: ["/api/broker/margins"],
    enabled: connections.some(c => c.isActive),
    retry: false,
  });

  const { data: dashStats } = useQuery<any>({
    queryKey: ["/api/dashboard/stats"],
    refetchInterval: 15000,
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { await apiRequest("DELETE", `/api/brokers/${id}`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      toast({ title: "Broker removed" });
    },
  });

  const getBrokerInfo = (id: string) => supported.find(b => b.id === id);
  const activeConn = connections.find(c => c.isActive);
  const inactiveConns = connections.filter(c => !c.isActive);
  const availableBalance = margins?.availableBalance ?? margins?.equity?.available?.live_balance ?? 0;
  const brokerError: string | undefined = dashStats?.brokerError;
  const isInvalidApiKey = brokerError?.toLowerCase().includes("invalid") && brokerError?.toLowerCase().includes("api_key");

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Plug className="w-6 h-6 text-primary" />
            Brokers
          </h1>
          <p className="text-sm text-muted-foreground">
            Connect Zerodha, Alice Blue, or Angel One to enable live order placement
          </p>
        </div>
        <AddBrokerDialog supported={supported} />
      </div>

      {/* Broker error banner */}
      {brokerError && (
        <Alert className={isInvalidApiKey
          ? "border-red-500/40 bg-red-500/10"
          : "border-amber-500/40 bg-amber-500/10"}>
          <AlertTriangle className={`w-4 h-4 ${isInvalidApiKey ? "text-red-400" : "text-amber-400"}`} />
          <AlertTitle className={`text-sm ${isInvalidApiKey ? "text-red-300" : "text-amber-300"}`}>
            {isInvalidApiKey ? "Invalid Zerodha API Key" : "Zerodha Token Expired"}
          </AlertTitle>
          <AlertDescription className="text-xs space-y-1.5 mt-1">
            <p className="text-muted-foreground">{brokerError}</p>
            {isInvalidApiKey ? (
              <div className="space-y-1 text-red-300/80">
                <p>The API key stored does not match any active Zerodha developer app.</p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Visit <a href="https://developers.kite.trade/apps" target="_blank" rel="noopener noreferrer" className="underline">developers.kite.trade/apps</a> and verify your API Key.</li>
                  <li>Delete this broker entry and re-add it with the correct API Key + Secret.</li>
                  <li>Ensure the app is in <strong>Published</strong> status, not Draft.</li>
                </ul>
              </div>
            ) : (
              <div className="text-amber-300/80 space-y-1">
                <p>Zerodha access tokens expire every day at midnight IST. Click <strong>Re-connect</strong> on your broker card below to get a fresh token.</p>
              </div>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Inactive broker banner (broker added but not yet authenticated) */}
      {!brokerError && inactiveConns.length > 0 && (
        <Alert className="border-amber-500/40 bg-amber-500/10">
          <AlertTriangle className="w-4 h-4 text-amber-400" />
          <AlertTitle className="text-sm text-amber-300">Broker not yet connected</AlertTitle>
          <AlertDescription className="text-xs text-amber-300/80 mt-1">
            You have added a broker but haven't authenticated yet. Click the <strong>Connect</strong> button on the broker card below and follow the login steps.
          </AlertDescription>
        </Alert>
      )}

      {activeConn && !brokerError && (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="font-semibold text-sm">
                    {getBrokerInfo(activeConn.broker)?.name ?? activeConn.broker} — Live
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Connected {activeConn.lastConnected
                      ? new Date(activeConn.lastConnected).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                      : "recently"}
                  </p>
                </div>
              </div>
              {margins && (
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Available Balance</p>
                  <p className="text-xl font-bold tabular-nums text-emerald-400">
                    ₹{availableBalance.toLocaleString("en-IN")}
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(2)].map((_, i) => (
            <Card key={i}><CardContent className="p-5"><Skeleton className="h-16" /></CardContent></Card>
          ))}
        </div>
      ) : connections.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center">
            <Wallet className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium mb-1">No brokers added yet</p>
            <p className="text-xs text-muted-foreground mb-4">
              Add a broker to place live orders. Without a broker, strategies run in paper trading mode.
            </p>
            <AddBrokerDialog supported={supported} />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {connections.map(conn => {
            const info = getBrokerInfo(conn.broker);
            const isOAuth = info?.authType === "oauth";
            return (
              <Card
                key={conn.id}
                className={`hover-elevate ${conn.isActive ? "border-emerald-500/20" : ""}`}
                data-testid={`card-broker-${conn.id}`}
              >
                <CardContent className="p-5">
                  <div className="flex items-center gap-4 flex-wrap">
                    {info ? (
                      <BrokerLogo broker={info} />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center text-xs font-bold">
                        {conn.broker.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm">{info?.name ?? conn.broker}</p>
                        {conn.isActive && !brokerError ? (
                          <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[10px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse mr-1 inline-block" />
                            Active
                          </Badge>
                        ) : conn.isActive && brokerError ? (
                          <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-[10px]">
                            <AlertTriangle className="w-2.5 h-2.5 mr-1" />
                            {isInvalidApiKey ? "Invalid API Key" : "Token Expired"}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            <XCircle className="w-2.5 h-2.5 mr-1" /> Not Connected
                          </Badge>
                        )}
                        {info && (
                          <Badge variant="outline" className="text-[10px] px-1.5">
                            {AUTH_TYPE_LABEL[info.authType]}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                        Key: {conn.apiKey}
                        {(conn as any).apiKeyLength && (
                          <span className="ml-1 font-sans text-[10px] opacity-60">({(conn as any).apiKeyLength} chars)</span>
                        )}
                        {conn.isActive && conn.lastConnected && (
                          <span className="ml-2 font-sans">
                            · {new Date(conn.lastConnected).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                          </span>
                        )}
                      </p>
                      {conn.isActive && brokerError && (
                        <p className="text-[10px] text-amber-400/80 mt-1">
                          {isInvalidApiKey
                            ? "Delete this entry and re-add with correct API Key from developers.kite.trade"
                            : "Click Re-connect and follow the steps to get a fresh daily token"}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {isOAuth ? (
                        <PasteTokenDialog conn={conn} broker={info} isActive={conn.isActive} />
                      ) : (
                        <ConnectDialog conn={conn} broker={info} />
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => deleteMutation.mutate(conn.id)}
                        disabled={deleteMutation.isPending}
                        data-testid={`button-delete-${conn.id}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Supported Brokers</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {supported.map(b => (
            <Card key={b.id} className="hover-elevate border-dashed">
              <CardContent className="p-5">
                <div className="flex items-center gap-3 mb-3">
                  <BrokerLogo broker={b} />
                  <div>
                    <p className="font-medium text-sm">{b.name}</p>
                    <Badge variant="outline" className="text-[10px] px-1.5 mt-0.5">{AUTH_TYPE_LABEL[b.authType]}</Badge>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mb-3">{b.description}</p>
                <a
                  href={b.devUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary flex items-center gap-1 hover:underline"
                >
                  <Info className="w-3 h-3" /> Developer docs
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
