# Card Sniper — Product Requirements Document

## Original Problem Statement
Build a Card Sniper web app for tracking and buying sports cards in real time. Features: live marketplace tracking (eBay), player/set/grade search, price filters, sniper alerts, watchlist, real-time price comparison, auto-refresh, countdown timers, undervalued deal highlighting (green), AI pricing estimator, profit calculator, portfolio tracker. Dark mode UI.

## User Personas
- **Card Flipper**: Resells cards for profit, needs fast alerts for undervalued listings and ROI math.
- **Collector**: Tracks personal portfolio value over time, adds wishlist items with target prices.
- **Grader Analyst**: Compares PSA/BGS/SGC prices across grades to spot mispricings.

## Architecture
- **Backend**: FastAPI (Python) + Motor (Mongo async driver)
- **Frontend**: React 19 + Tailwind + Shadcn/UI primitives + sonner toasts
- **Integrations**:
  - eBay Browse API (Client Credentials OAuth, production keys)
  - Claude Sonnet 4.5 via `emergentintegrations.llm.chat.LlmChat` (Emergent Universal Key)
  - Emergent-managed Google OAuth (`auth.emergentagent.com`) + `session-data` exchange

## Core Requirements
- Live eBay marketplace search by keyword, grade, price range, BIN/Auction
- Market-average calculation per query; undervalued flag when ≤80% of avg
- Auction countdown timers + "ending soon + low bids" alerts
- Watchlist with target-price triggers
- Portfolio tracker with cost basis, current value, P&L
- AI fair-value estimator (Claude) with verdict + rationale
- Profit calculator with eBay fees, shipping, grading cost, ROI
- Sniper alerts panel (right aside) auto-refreshed every 45s

## What's Been Implemented (Phase 1 — Feb 2026)
- ✅ Backend: `/api/search`, `/api/auth/session`, `/api/auth/me`, `/api/auth/logout`, `/api/watchlist` CRUD, `/api/portfolio` CRUD + PATCH, `/api/alerts`, `/api/ai/estimate`, `/api/profit`
- ✅ eBay OAuth token caching + category-filtered search (261328 = Sports Trading Cards)
- ✅ Claude Sonnet 4.5 JSON-structured fair-value estimator
- ✅ Emergent Google OAuth flow (httpOnly cookie + DB session, Bearer fallback)
- ✅ Frontend: Landing, AuthCallback, ProtectedRoute, Dashboard (search/filters/grid), ListingCard (countdown/undervalued/buy-now), AlertsPanel (sticky right), Watchlist, Portfolio (editable current value), AIAnalyzer modal, ProfitCalculator modal
- ✅ Dark tactical theme (Chivo + DM Sans + JetBrains Mono, #00FF66 neon green)
- ✅ data-testid attributes on all interactive elements

## Prioritized Backlog
### P1 (Post-MVP)
- Email alerts via Resend (user didn't provide key in v1)
- Sold comps API (eBay's findCompletedItems / scraper) for more accurate AI comp data
- Persistent alert history with read/unread state

### P2 (Nice-to-have)
- StockX / COMC integration
- Browser push notifications
- Charts: portfolio value over time
- Shared watchlists / public deals feed
- CSV export of portfolio

## Known Limitations
- StockX and COMC require unofficial APIs — deferred
- Sold-comp data uses active-listing averages as proxy (Browse API doesn't expose sold prices)
- Alerts endpoint triggers live eBay scans (capped to 8 watchlist items per request)
