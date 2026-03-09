# KyroTrade - Autonomous Algorithmic Trading SaaS

## Overview
A full-stack autonomous algorithmic trading platform for Nifty and BankNifty with 10 built-in strategies, Zerodha Kite Connect live broker integration, risk management, and real-time dashboard.

## Tech Stack
- **Frontend**: React + TailwindCSS + Shadcn UI + Recharts
- **Backend**: Express.js (TypeScript)
- **Database**: PostgreSQL with Drizzle ORM
- **Auth**: Passport.js with session-based authentication
- **Routing**: Wouter (frontend), Express (backend)
- **Broker**: Zerodha Kite Connect API (OAuth login, live data)

## Architecture
- `client/src/` - React frontend with pages and components
- `server/` - Express backend with routes, auth, storage
- `server/zerodha.ts` - Zerodha Kite Connect API client (OAuth, margins, positions, orders, holdings, place/cancel orders)
- `shared/schema.ts` - Shared Drizzle schemas and Zod validation

## Key Features
- Session-based authentication with login/register
- Zerodha Kite Connect OAuth integration (live broker data, no mock data)
- Dashboard shows live positions, orders, margins from Zerodha
- Trade history page with live Zerodha orders and positions
- 10 trading strategies (EMA Crossover, ORB, VWAP, Supertrend, RSI Volume, Bollinger, OI Analysis, Options Scalper, Gamma Scalper, AI Prediction)
- Risk management with configurable limits
- Alert notifications system
- Subscription plans (Free, Pro, Enterprise)
- Dark mode support

## Zerodha Integration Flow
1. User saves Kite Connect API key + secret
2. User clicks "Login to Zerodha" → redirected to Kite OAuth
3. Callback exchanges request_token for access_token (SHA256 checksum)
4. Access token stored in DB; all data fetched via Kite Connect API
5. API key/secret masked in responses (***XXXX); access token shown as "active" or null

## API Endpoints
- `GET /api/brokers` - List broker connections (masked)
- `POST /api/brokers` - Save Zerodha API credentials
- `GET /api/brokers/:id/login-url` - Get Kite OAuth login URL
- `GET /api/brokers/zerodha/callback` - OAuth callback (exchanges token)
- `GET /api/zerodha/margins` - Live Zerodha margins
- `GET /api/zerodha/positions` - Live Zerodha positions
- `GET /api/zerodha/orders` - Live Zerodha orders
- `GET /api/zerodha/holdings` - Live Zerodha holdings
- `GET /api/zerodha/profile` - Zerodha user profile
- `POST /api/zerodha/orders` - Place order via Zerodha
- `DELETE /api/zerodha/orders/:orderId` - Cancel order
- `GET /api/dashboard/stats` - Aggregated stats (from Zerodha if connected, else local DB)

## Market Data
Live market data is fetched from Zerodha and stored in the `market_data` table:
- **Auto-scheduler**: runs every 60 seconds for all users with active Zerodha sessions
- **Instruments tracked**: NIFTY 50 (token: 256265) and NIFTY BANK (token: 260105)
- **Data stored**: Full quotes (LTP, OHLC, volume, OI) + 5-minute historical candles for today
- **Pruning**: Data older than 7 days is automatically removed every 6 hours
- **Manual trigger**: `POST /api/market-data/fetch` lets users force-fetch immediately
- **Candle endpoint**: `GET /api/market-data/candles?symbol=NIFTY+50&interval=5minute`

## Database
PostgreSQL with tables: users, broker_connections (with accessToken + lastConnected), strategies, trades, risk_settings, alerts, market_data (OHLC candles + live quotes)
