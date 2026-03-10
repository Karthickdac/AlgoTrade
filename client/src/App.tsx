import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { AuthProvider, useAuth } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme";
import NotFound from "@/pages/not-found";
import AuthPage from "@/pages/auth";
import Dashboard from "@/pages/dashboard";
import StrategiesPage from "@/pages/strategies";
import BrokersPage from "@/pages/brokers";
import TradesPage from "@/pages/trades";
import RiskPage from "@/pages/risk";
import AlertsPage from "@/pages/alerts";
import PlansPage from "@/pages/plans";
import MarketPage from "@/pages/market";
import BacktestPage from "@/pages/backtest";
import LiveTradePage from "@/pages/live-trade";
import PortfolioPage from "@/pages/portfolio";
import OrdersPage from "@/pages/orders";
import { Skeleton } from "@/components/ui/skeleton";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/strategies" component={StrategiesPage} />
      <Route path="/brokers" component={BrokersPage} />
      <Route path="/trades" component={TradesPage} />
      <Route path="/risk" component={RiskPage} />
      <Route path="/alerts" component={AlertsPage} />
      <Route path="/plans" component={PlansPage} />
      <Route path="/market" component={MarketPage} />
      <Route path="/backtest" component={BacktestPage} />
      <Route path="/live-trade" component={LiveTradePage} />
      <Route path="/portfolio" component={PortfolioPage} />
      <Route path="/orders" component={OrdersPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AuthenticatedApp() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="space-y-4 w-64">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center p-2 border-b shrink-0">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
          </header>
          <main className="flex-1 overflow-hidden">
            <Router />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AuthProvider>
            <AuthenticatedApp />
          </AuthProvider>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
