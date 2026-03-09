import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import type { Trade } from "@shared/schema";

export default function TradesPage() {
  const { data: trades = [], isLoading } = useQuery<Trade[]>({
    queryKey: ["/api/trades"],
  });

  const openTrades = trades.filter(t => t.status === "open");
  const closedTrades = trades.filter(t => t.status === "closed");
  const totalPnl = closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);
  const wins = closedTrades.filter(t => (t.pnl || 0) > 0).length;
  const winRate = closedTrades.length > 0 ? ((wins / closedTrades.length) * 100).toFixed(1) : "0";

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-trades-title">Trade History</h1>
        <p className="text-sm text-muted-foreground">Complete log of all executed trades</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Trades</p>
            <p className="text-xl font-bold tabular-nums mt-1" data-testid="text-total-trades">{trades.length}</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Open</p>
            <p className="text-xl font-bold tabular-nums mt-1" data-testid="text-open-count">{openTrades.length}</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Win Rate</p>
            <p className="text-xl font-bold tabular-nums mt-1" data-testid="text-trade-win-rate">{winRate}%</p>
          </CardContent>
        </Card>
        <Card className="hover-elevate">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Total P&L</p>
            <p className={`text-xl font-bold tabular-nums mt-1 ${totalPnl >= 0 ? "text-emerald-500" : "text-red-500"}`} data-testid="text-trade-total-pnl">
              {totalPnl >= 0 ? "+" : ""}{totalPnl.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
            </p>
          </CardContent>
        </Card>
      </div>

      {openTrades.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              Open Positions
              <Badge variant="default" className="text-xs">{openTrades.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Instrument</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead>Strategy</TableHead>
                  <TableHead className="text-right">Entry</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {openTrades.map((trade) => (
                  <TableRow key={trade.id} data-testid={`row-open-trade-${trade.id}`}>
                    <TableCell className="font-medium">{trade.instrument}</TableCell>
                    <TableCell>
                      <Badge variant={trade.side === "BUY" ? "default" : "destructive"} className="text-xs">{trade.side}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{trade.strategyName}</TableCell>
                    <TableCell className="text-right tabular-nums">{trade.entryPrice.toFixed(2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{trade.quantity}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {format(new Date(trade.entryTime), "dd MMM HH:mm")}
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
          <CardTitle className="text-base">Closed Trades</CardTitle>
        </CardHeader>
        <CardContent>
          {closedTrades.length === 0 ? (
            <p className="text-sm text-center text-muted-foreground py-8">No closed trades yet</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Instrument</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead>Strategy</TableHead>
                  <TableHead className="text-right">Entry</TableHead>
                  <TableHead className="text-right">Exit</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                  <TableHead className="text-right">Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {closedTrades.map((trade) => (
                  <TableRow key={trade.id} data-testid={`row-closed-trade-${trade.id}`}>
                    <TableCell className="font-medium">{trade.instrument}</TableCell>
                    <TableCell>
                      <Badge variant={trade.side === "BUY" ? "default" : "destructive"} className="text-xs">{trade.side}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{trade.strategyName}</TableCell>
                    <TableCell className="text-right tabular-nums">{trade.entryPrice.toFixed(2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{trade.exitPrice?.toFixed(2) || "-"}</TableCell>
                    <TableCell className={`text-right font-semibold tabular-nums ${(trade.pnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                      {(trade.pnl || 0) >= 0 ? "+" : ""}{trade.pnl?.toFixed(0) || "0"}
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {format(new Date(trade.entryTime), "dd MMM HH:mm")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
