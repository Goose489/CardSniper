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

## What's Been Implemented (Phase 2 — Feb 2026)
- ✅ **Sold comps**: `/api/comps` endpoint + parallel sold-comp fetch in `/api/search` (eBay Finding API `findCompletedItems`). Graceful fallback when app lacks Finding API entitlement.
- ✅ **Monetization**: 3 subscription tiers (Lite $0 / Pro $9 / Elite $29) via Stripe Checkout. `/api/plans`, `/api/billing/checkout`, `/api/billing/status/{id}`, `/api/webhook/stripe`. New collections: `payment_transactions`, `ai_usage`. Plan upgrades last 30 days.
- ✅ **eBay Partner Network affiliate**: `affiliate_wrap()` helper auto-injects `mkevt/mkcid/mkrid/campid/toolid` query params into every outbound eBay URL returned by backend. Uses `EBAY_EPN_CAMPAIGN_ID` env var (placeholder until user adds real Campaign ID).
- ✅ **eBay Account Connect (Elite only)**: `/api/ebay/my-listings` calls eBay Trading API `GetMyeBaySelling` with user's IAF token, returns 50 active listings. Integrated into Portfolio page as "My eBay Active Listings" section.
- ✅ **Feature gating**: per-plan caps on watchlist (5/50/∞), portfolio (10/100/∞), AI estimates/day (3/50/∞), auto-refresh (Pro+), Elite-only eBay connect. 402 errors with `{error, cap, plan}` payload; frontend toasts guide user to upgrade.
- ✅ **Pricing page** (`/pricing`): 3 tier cards with feature matrix, highlighted "Most Popular" on Pro, plan chip in header showing current plan.
- ✅ **Graceful billing status fallback**: `/api/billing/status` returns stored DB status if Stripe API call fails (bug fix from iteration 2).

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
