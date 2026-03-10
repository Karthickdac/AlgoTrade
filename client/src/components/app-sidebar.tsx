import {
  LayoutDashboard, TrendingUp, Plug, ShieldCheck, History,
  Bell, CreditCard, LogOut, Sun, Moon, Bot, CandlestickChart, FlaskConical,
  Activity, Wallet, BookOpen,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarHeader, SidebarFooter,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/button";

const mainItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard, adminOnly: false },
  { title: "Live Trade", url: "/live-trade", icon: Activity, adminOnly: false },
  { title: "Orders", url: "/orders", icon: BookOpen, adminOnly: false },
  { title: "Portfolio", url: "/portfolio", icon: Wallet, adminOnly: false },
  { title: "Charts", url: "/market", icon: CandlestickChart, adminOnly: false },
  { title: "Strategies", url: "/strategies", icon: TrendingUp, adminOnly: false },
  { title: "Backtesting", url: "/backtest", icon: FlaskConical, adminOnly: true },
  { title: "Brokers", url: "/brokers", icon: Plug, adminOnly: false },
  { title: "Trade History", url: "/trades", icon: History, adminOnly: false },
  { title: "Risk Management", url: "/risk", icon: ShieldCheck, adminOnly: false },
  { title: "Alerts", url: "/alerts", icon: Bell, adminOnly: false },
  { title: "Plans", url: "/plans", icon: CreditCard, adminOnly: false },
];

export function AppSidebar() {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-md bg-primary">
            <Bot className="w-4 h-4 text-primary-foreground" />
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-tight" data-testid="text-app-name">KyroTrade</h2>
            <p className="text-xs text-muted-foreground">Autonomous Trading</p>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Platform</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.filter(item => !item.adminOnly || user?.role === "admin").map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild data-active={location === item.url}>
                    <Link href={item.url} data-testid={`link-${item.title.toLowerCase().replace(/\s/g, '-')}`}>
                      <item.icon className="w-4 h-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3 space-y-2">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate" data-testid="text-username">{user?.username}</p>
            {user?.role === "admin" ? (
              <Badge className="text-xs bg-amber-500/20 text-amber-400 border border-amber-500/30" data-testid="badge-role">ADMIN</Badge>
            ) : (
              <Badge variant="secondary" className="text-xs" data-testid="badge-plan">{user?.plan?.toUpperCase()}</Badge>
            )}
          </div>
          <Button size="icon" variant="ghost" onClick={toggleTheme} data-testid="button-theme-toggle">
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
          <Button size="icon" variant="ghost" onClick={logout} data-testid="button-logout">
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
