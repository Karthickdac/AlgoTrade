import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check, Star, Zap, Crown } from "lucide-react";
import { useAuth } from "@/lib/auth";

const plans = [
  {
    name: "Free",
    price: "0",
    period: "forever",
    icon: Star,
    description: "Get started with algorithmic trading",
    features: [
      "1 active strategy",
      "Basic dashboard",
      "Trade history",
      "Email alerts",
    ],
    limitations: [
      "No backtesting",
      "Limited broker support",
    ],
    value: "free",
  },
  {
    name: "Pro",
    price: "1,999",
    period: "month",
    icon: Zap,
    description: "For serious traders who want more power",
    features: [
      "5 active strategies",
      "Full dashboard analytics",
      "Backtesting engine",
      "All broker integrations",
      "Telegram & email alerts",
      "Priority support",
      "Risk management tools",
    ],
    limitations: [],
    value: "pro",
    popular: true,
  },
  {
    name: "Enterprise",
    price: "4,999",
    period: "month",
    icon: Crown,
    description: "Maximum performance for professional traders",
    features: [
      "Unlimited strategies",
      "AI prediction strategy",
      "Custom strategy builder",
      "All broker integrations",
      "Push, Telegram & email alerts",
      "Dedicated support",
      "Advanced risk controls",
      "API access",
      "Multi-account trading",
    ],
    limitations: [],
    value: "enterprise",
  },
];

export default function PlansPage() {
  const { user } = useAuth();

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="text-center max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-plans-title">Subscription Plans</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Choose the plan that fits your trading needs. Upgrade anytime.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-5xl mx-auto">
        {plans.map((plan) => {
          const isCurrentPlan = user?.plan === plan.value;
          const Icon = plan.icon;

          return (
            <Card
              key={plan.value}
              className={`hover-elevate relative ${plan.popular ? "border-primary" : ""}`}
              data-testid={`card-plan-${plan.value}`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge variant="default" className="text-xs">Most Popular</Badge>
                </div>
              )}
              <CardContent className="p-6">
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10">
                    <Icon className="w-4 h-4 text-primary" />
                  </div>
                  <h3 className="font-semibold">{plan.name}</h3>
                </div>

                <div className="mb-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold tabular-nums">INR {plan.price}</span>
                    <span className="text-sm text-muted-foreground">/{plan.period}</span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">{plan.description}</p>
                </div>

                <Button
                  className="w-full mb-4"
                  variant={isCurrentPlan ? "secondary" : plan.popular ? "default" : "secondary"}
                  disabled={isCurrentPlan}
                  data-testid={`button-plan-${plan.value}`}
                >
                  {isCurrentPlan ? "Current Plan" : "Upgrade"}
                </Button>

                <div className="space-y-2">
                  {plan.features.map((feature, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="text-sm">{feature}</span>
                    </div>
                  ))}
                  {plan.limitations.map((lim, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
                      <span className="text-sm text-muted-foreground line-through">{lim}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="max-w-5xl mx-auto">
        <CardContent className="p-6 text-center">
          <p className="text-sm text-muted-foreground">
            All plans include secure broker connections and real-time trade execution.
            Payment processing powered by Razorpay. Cancel anytime.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
