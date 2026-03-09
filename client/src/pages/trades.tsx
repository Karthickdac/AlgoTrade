import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plug, History } from "lucide-react";
import { Link } from "wouter";

export default function TradesPage() {
  const { data: stats } = useQuery<any>({
    queryKey: ["/api/dashboard/stats"],
  });

  const { data: orders = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/zerodha/orders"],
    enabled: !!stats?.brokerConnected,
    refetchInterval: 30000,
  });

  const { data: positions } = useQuery<any>({
    queryKey: ["/api/zerodha/positions"],
    enabled: !!stats?.brokerConnected,
    refetchInterval: 30000,
  });

  const brokerConnected = stats?.brokerConnected;
  const completedOrders = (orders || []).filter((o: any) => o.status === "COMPLETE");
  const pendingOrders = (orders || []).filter((o: any) => o.status === "OPEN" || o.status === "TRIGGER PENDING");
  const rejectedOrders = (orders || []).filter((o: any) => o.status === "REJECTED");
  const netPositions = positions?.net || [];
  const openPositions = netPositions.filter((p: any) => p.quantity !== 0);

  if (isLoading && brokerConnected) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!brokerConnected) {
    return (
      <div className="p-6 space-y-6 overflow-auto h-full">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-trades-title">Trade History</h1>
          <p className="text-sm text-muted-foreground">View orders and positions from your Zerodha account</p>
        </div>
        <Card>
          <CardContent className="p-12 text-center">
            <Plug className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-1">Connect your broker</h3>
            <p className="text-sm text-muted-foreground mb-4">Link your Zerodha account to see live orders and positions</p>
            <Link href="/brokers">
              <Button data-testid="button-connect-broker-trades">
                <Plug className="w-4 h-4 mr-2" />
                Connect Broker
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-trades-title">Trade History</h1>
        <p className="text-sm text-muted-foreground">Live orders and positions from Zerodha</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Orders</p>
            <p className="text-xl font-bold tabular-nums mt-1" data-testid="text-total-orders">{orders.length}</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Completed</p>
            <p className="text-xl font-bold tabular-nums mt-1 text-emerald-500" data-testid="text-completed">{completedOrders.length}</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Pending</p>
            <p className="text-xl font-bold tabular-nums mt-1" data-testid="text-pending">{pendingOrders.length}</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Open Positions</p>
            <p className="text-xl font-bold tabular-nums mt-1" data-testid="text-open-positions">{openPositions.length}</p>
          </CardContent>
        </Card>
      </div>

      {openPositions.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              Open Positions
              <Badge variant="default" className="text-xs">{openPositions.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Exchange</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Avg Price</TableHead>
                  <TableHead className="text-right">LTP</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {openPositions.map((pos: any, i: number) => (
                  <TableRow key={i} data-testid={`row-position-${i}`}>
                    <TableCell className="font-medium">{pos.tradingsymbol}</TableCell>
                    <TableCell>
                      <Badge variant={pos.quantity > 0 ? "default" : "destructive"} className="text-xs">
                        {pos.quantity > 0 ? "LONG" : "SHORT"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{pos.exchange}</TableCell>
                    <TableCell className="text-right tabular-nums">{Math.abs(pos.quantity)}</TableCell>
                    <TableCell className="text-right tabular-nums">{pos.average_price?.toFixed(2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{pos.last_price?.toFixed(2)}</TableCell>
                    <TableCell className={`text-right font-semibold tabular-nums ${(pos.pnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                      {(pos.pnl || 0) >= 0 ? "+" : ""}{pos.pnl?.toFixed(2) || "0.00"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <History className="w-4 h-4" />
            Today's Orders
          </CardTitle>
        </CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <p className="text-sm text-center text-muted-foreground py-8">No orders placed today</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Order Type</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order: any, i: number) => (
                  <TableRow key={order.order_id || i} data-testid={`row-order-${i}`}>
                    <TableCell className="font-medium">{order.tradingsymbol}</TableCell>
                    <TableCell>
                      <Badge variant={order.transaction_type === "BUY" ? "default" : "destructive"} className="text-xs">
                        {order.transaction_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{order.product}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{order.order_type}</TableCell>
                    <TableCell className="text-right tabular-nums">{order.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {order.average_price > 0 ? order.average_price.toFixed(2) : order.price?.toFixed(2) || "-"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          order.status === "COMPLETE" ? "secondary" :
                          order.status === "REJECTED" ? "destructive" :
                          "outline"
                        }
                        className="text-xs"
                      >
                        {order.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {order.order_timestamp ? new Date(order.order_timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {rejectedOrders.length > 0 && (
        <Card className="border-destructive/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-destructive">Rejected Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {rejectedOrders.map((order: any, i: number) => (
                <div key={i} className="flex items-center justify-between gap-2 py-2 border-b border-border/50 last:border-0">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="destructive" className="text-xs">{order.transaction_type}</Badge>
                      <span className="text-sm font-medium">{order.tradingsymbol}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{order.status_message || "Order rejected"}</p>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">{order.quantity} qty</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
