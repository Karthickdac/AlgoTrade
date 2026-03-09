import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, TrendingUp, ShieldAlert, Target, Settings, CheckCheck } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { formatDistanceToNow } from "date-fns";
import type { Alert } from "@shared/schema";

const alertIcons: Record<string, any> = {
  trade: TrendingUp,
  stoploss: ShieldAlert,
  target: Target,
  system: Settings,
  risk: ShieldAlert,
};

const alertColors: Record<string, string> = {
  trade: "bg-primary/10 text-primary",
  stoploss: "bg-red-500/10 text-red-500",
  target: "bg-emerald-500/10 text-emerald-500",
  system: "bg-muted text-muted-foreground",
  risk: "bg-amber-500/10 text-amber-500",
};

export default function AlertsPage() {
  const { data: alertsList = [], isLoading } = useQuery<Alert[]>({
    queryKey: ["/api/alerts"],
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("PATCH", `/api/alerts/${id}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
    },
  });

  const unreadCount = alertsList.filter(a => !a.isRead).length;

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-alerts-title">Alerts</h1>
          <p className="text-sm text-muted-foreground">
            {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount > 1 ? "s" : ""}` : "All caught up"}
          </p>
        </div>
        {unreadCount > 0 && (
          <Badge variant="default" data-testid="badge-unread-count">{unreadCount} new</Badge>
        )}
      </div>

      {alertsList.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Bell className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-1">No alerts yet</h3>
            <p className="text-sm text-muted-foreground">Alerts will appear here when trades are executed or limits are triggered</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {alertsList.map((alert) => {
            const Icon = alertIcons[alert.type] || Bell;
            const colorClass = alertColors[alert.type] || "bg-muted text-muted-foreground";

            return (
              <Card key={alert.id} className={`hover-elevate ${!alert.isRead ? "border-primary/20" : ""}`} data-testid={`card-alert-${alert.id}`}>
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${colorClass}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-xs capitalize">{alert.type}</Badge>
                        {!alert.isRead && <Badge variant="default" className="text-xs">New</Badge>}
                      </div>
                      <p className="text-sm mt-1" data-testid={`text-alert-message-${alert.id}`}>{alert.message}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                    {!alert.isRead && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => markReadMutation.mutate(alert.id)}
                        data-testid={`button-mark-read-${alert.id}`}
                      >
                        <CheckCheck className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
