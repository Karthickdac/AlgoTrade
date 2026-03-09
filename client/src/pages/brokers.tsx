import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Trash2, Plug, CheckCircle2, XCircle } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { BrokerConnection } from "@shared/schema";

const BROKERS = [
  { value: "zerodha", label: "Zerodha Kite", description: "India's largest discount broker" },
  { value: "upstox", label: "Upstox", description: "Fast and reliable trading platform" },
  { value: "angelone", label: "Angel One SmartAPI", description: "Full-featured broker with SmartAPI" },
];

export default function BrokersPage() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ broker: "", apiKey: "", apiSecret: "" });
  const { toast } = useToast();

  const { data: connections = [], isLoading } = useQuery<BrokerConnection[]>({
    queryKey: ["/api/brokers"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: { broker: string; apiKey: string; apiSecret: string }) => {
      await apiRequest("POST", "/api/brokers", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
      setOpen(false);
      setForm({ broker: "", apiKey: "", apiSecret: "" });
      toast({ title: "Broker connected", description: "Your broker API has been linked." });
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

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await apiRequest("PATCH", `/api/brokers/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/brokers"] });
    },
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i}><CardContent className="p-5"><Skeleton className="h-28 w-full" /></CardContent></Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-brokers-title">Broker Connections</h1>
          <p className="text-sm text-muted-foreground">Connect your broker accounts for automated trading</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-add-broker">
              <Plus className="w-4 h-4 mr-2" />
              Add Broker
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Connect Broker</DialogTitle>
              <DialogDescription>Enter your broker API credentials to enable automated trading.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-2">
              <Select value={form.broker} onValueChange={(v) => setForm(p => ({ ...p, broker: v }))}>
                <SelectTrigger data-testid="select-broker">
                  <SelectValue placeholder="Select broker" />
                </SelectTrigger>
                <SelectContent>
                  {BROKERS.map(b => (
                    <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                onClick={() => createMutation.mutate(form)}
                disabled={!form.broker || !form.apiKey || !form.apiSecret || createMutation.isPending}
                data-testid="button-connect-broker"
              >
                {createMutation.isPending ? "Connecting..." : "Connect Broker"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {connections.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Plug className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-1">No brokers connected</h3>
            <p className="text-sm text-muted-foreground mb-4">Connect a broker to start automated trading</p>
            <Button onClick={() => setOpen(true)} data-testid="button-add-broker-empty">
              <Plus className="w-4 h-4 mr-2" />
              Connect Broker
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {connections.map((conn) => {
            const brokerInfo = BROKERS.find(b => b.value === conn.broker);
            return (
              <Card key={conn.id} className="hover-elevate" data-testid={`card-broker-${conn.id}`}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-1">
                    <div className="flex items-center gap-3">
                      <div className={`flex items-center justify-center w-10 h-10 rounded-lg ${conn.isActive ? "bg-emerald-500/10" : "bg-muted"}`}>
                        <Plug className={`w-5 h-5 ${conn.isActive ? "text-emerald-500" : "text-muted-foreground"}`} />
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm">{brokerInfo?.label || conn.broker}</h3>
                        <p className="text-xs text-muted-foreground">{brokerInfo?.description}</p>
                      </div>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteMutation.mutate(conn.id)}
                      data-testid={`button-delete-broker-${conn.id}`}
                    >
                      <Trash2 className="w-4 h-4 text-muted-foreground" />
                    </Button>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs text-muted-foreground">Status</span>
                      <div className="flex items-center gap-1">
                        {conn.isActive ? (
                          <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /><span className="text-xs text-emerald-500">Connected</span></>
                        ) : (
                          <><XCircle className="w-3.5 h-3.5 text-muted-foreground" /><span className="text-xs text-muted-foreground">Disconnected</span></>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs text-muted-foreground">API Key</span>
                      <span className="text-xs font-mono">{conn.apiKey}</span>
                    </div>
                  </div>

                  <Button
                    className="w-full mt-4"
                    variant={conn.isActive ? "secondary" : "default"}
                    size="sm"
                    onClick={() => toggleMutation.mutate({ id: conn.id, isActive: !conn.isActive })}
                    data-testid={`button-toggle-broker-${conn.id}`}
                  >
                    {conn.isActive ? "Disconnect" : "Activate"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Supported Brokers</CardTitle>
          <CardDescription>These brokers are supported for automated order execution</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {BROKERS.map(b => (
              <div key={b.value} className="flex items-center gap-3 p-3 rounded-md bg-muted/50">
                <div className="flex items-center justify-center w-8 h-8 rounded-md bg-primary/10">
                  <Plug className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">{b.label}</p>
                  <p className="text-xs text-muted-foreground">{b.description}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
