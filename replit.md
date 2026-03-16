# KyroTrade - Autonomous Algorithmic Trading SaaS

## Overview
A full-stack autonomous algorithmic trading platform for Nifty and BankNifty with 10 built-in strategies, Zerodha Kite Connect live broker integration, NSE live data via Yahoo Finance, strategy backtesting engine, risk management, and real-time dashboard.

## Tech Stack
- **Frontend**: React + TailwindCSS + Shadcn UI + Recharts
- **Backend**: Express.js (TypeScript)
- **Database**: PostgreSQL with Drizzle ORM
- **Auth**: Passport.js with session-based authentication
- **Routing**: Wouter (frontend), Express (backend)
- **Broker**: Zerodha Kite Connect API (OAuth login, live data)
- **Market Data**: NSE live data via Yahoo Finance (no broker needed) + Zerodha (when connected)

## Architecture
- `client/src/` - React frontend with pages and components
- `server/` - Express backend with routes, auth, storage
- `server/zerodha.ts` - Zerodha Kite Connect API client (OAuth, margins, positions, orders, holdings, place/cancel orders)
- `server/nse.ts` - Yahoo Finance client for live NSE index data (NIFTY 50, NIFTY BANK)
- `server/backtest.ts` - Strategy backtesting engine (technical indicators + trade simulation)
- `shared/schema.ts` - Shared Drizzle schemas and Zod validation

## AI Analytics Engine
- Endpoint: `GET /api/analytics/signals` — returns full analytics for NIFTY 50 and NIFTY BANK
- 13 indicators computed from 1-year daily candles: RSI(14), MACD(12,26,9), MACD Histogram, EMA Trend(9/21/50), EMA Crossover(9/21), Bollinger Bands(20,2), Supertrend(10,3), VWAP, Stochastic(14,3), ADX(14), CCI(20), Williams %R(14), OBV Trend
- Each indicator gets individual signal: BUY / SELL / NEUTRAL with weighted contribution
- Weighted AI score: −100 (STRONG SELL) to +100 (STRONG BUY)
- Recommendation: STRONG BUY / BUY / NEUTRAL / SELL / STRONG SELL
- Results cached 2 minutes server-side to avoid hitting Yahoo Finance rate limits
- One-click trade: AI suggests a Nifty/BankNifty futures contract, user clicks BUY/SELL to place via Zerodha instantly
- Live Trade page: Tabs for NIFTY 50 / NIFTY BANK, score gauge, buy/sell counts, full indicator grid, one-click execution panel

## Key Features
- Session-based authentication with login/register
- Zerodha Kite Connect OAuth integration (live broker data, no mock data)
- Dashboard shows live positions, orders, margins from Zerodha
- Live market data from NSE via Yahoo Finance (no broker required) — SSE stream updates every 3s
- Market Data page: live NIFTY 50 & NIFTY BANK quotes + interactive price chart
- 10 trading strategies (EMA Crossover, ORB, VWAP, Supertrend, RSI, Bollinger, OI Analysis, Options Scalper, Gamma Scalper, AI Prediction)
- **Strategy backtesting**: run any strategy on historical data, see equity curve, drawdown, trade log, and performance metrics
- Risk management with configurable limits
- Alert notifications system
- Subscription plans (Free, Pro, Enterprise)
- Dark mode support

## Backtesting System
- Engine: `server/backtest.ts` — technical indicators (EMA, SMA, RSI, ATR, VWAP, Bollinger, Supertrend) + signal generation per strategy
- Capital simulation: ₹5,00,000 starting, 1.5% risk/trade, ATR-based stop loss, configurable RR ratio
- Metrics: Total P&L, Total Return, Win Rate, Max Drawdown, Sharpe Ratio, Profit Factor
- Data source: stored candles from `market_data` table (preferred) or Yahoo Finance on-the-fly
- Results stored in `backtests` table (equityCurve + trades as JSONB)
- Frontend: strategy selector, symbol/interval/date range, equity curve chart, drawdown chart, trade log table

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
- `GET /api/dashboard/stats` - Aggregated stats
- `GET /api/market-data/stream` - SSE live price stream (Zerodha if connected, else Yahoo Finance/NSE)
- `GET /api/market-data/candles` - Historical candles from DB
- `POST /api/market-data/fetch` - Store candle data to DB
- `POST /api/backtests` - Run a strategy backtest
- `GET /api/backtests` - List past backtests
- `GET /api/backtests/:id` - Get backtest detail
- `DELETE /api/backtests/:id` - Delete a backtest

## Market Data
Live market data streams from NSE (via Yahoo Finance) or Zerodha:
- **Live stream**: SSE at `/api/market-data/stream` — polls every 3s; uses Zerodha if active, Yahoo Finance otherwise
- **Auto-scheduler**: runs every 60 seconds for all users with active Zerodha sessions
- **Instruments tracked**: NIFTY 50 and NIFTY BANK
- **Intervals stored**: minute, 5min, 15min, 60min, day
- **Pruning**: Data older than 7 days is automatically removed every 6 hours

## Orders & Watchlist Module
- `/orders` page: split layout — watchlist panel (left) + order form + today's orders table (right)
- Watchlist: add any NSE/NFO/BSE/MCX/CDS/BFO symbol, shows live LTP + % change (auto-refresh every 5s)
- Click any watchlist row to pre-fill the order form with symbol + LTP
- Order form: symbol, exchange, order type (MARKET/LIMIT/SL/SL-M), product (MIS/NRML/CNC), quantity, price, trigger price
- BUY / SELL buttons post directly to Zerodha via `/api/zerodha/orders`
- Today's orders table: time, symbol, type, side, product, qty, price, avg price, status, cancel button
- Watchlist quotes endpoint: `/api/watchlist/quotes` — fetches LTP from Zerodha for all watchlist items

## API Endpoints
- `GET /api/watchlist` - List watchlist items
- `POST /api/watchlist` - Add symbol to watchlist
- `DELETE /api/watchlist/:id` - Remove from watchlist
- `GET /api/watchlist/quotes` - Live LTP + change for all watchlist items

## Database
PostgreSQL with tables: users, broker_connections, strategies, trades, risk_settings, alerts, market_data (OHLC candles + live quotes), backtests (results with equity curve + trade log as JSONB), watchlist (user watchlist with symbol + exchange)
