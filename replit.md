# AlgoTrader - Autonomous Algorithmic Trading SaaS

## Overview
A full-stack autonomous algorithmic trading platform for Nifty and BankNifty with 10 built-in strategies, broker integrations, risk management, and real-time dashboard.

## Tech Stack
- **Frontend**: React + TailwindCSS + Shadcn UI + Recharts
- **Backend**: Express.js (TypeScript)
- **Database**: PostgreSQL with Drizzle ORM
- **Auth**: Passport.js with session-based authentication
- **Routing**: Wouter (frontend), Express (backend)

## Architecture
- `client/src/` - React frontend with pages and components
- `server/` - Express backend with routes, auth, storage, and seed data
- `shared/schema.ts` - Shared Drizzle schemas and Zod validation

## Key Features
- JWT/Session authentication with login/register
- 10 trading strategies (EMA Crossover, ORB, VWAP, Supertrend, RSI Volume, Bollinger, OI Analysis, Options Scalper, Gamma Scalper, AI Prediction)
- Broker connection management (Zerodha, Upstox, Angel One)
- Risk management with configurable limits
- Trade history with open/closed position tracking
- Dashboard with equity curve, win/loss charts, strategy performance
- Alert notifications system
- Subscription plans (Free, Pro, Enterprise)
- Dark mode support

## Demo Credentials
- Username: `demo`
- Password: `demo123`

## Database
PostgreSQL with tables: users, broker_connections, strategies, trades, risk_settings, alerts
