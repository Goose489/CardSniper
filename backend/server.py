from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import base64
import asyncio
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
import httpx
from urllib.parse import urlparse, urlencode, parse_qsl, urlunparse

from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout,
    CheckoutSessionRequest,
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')
EBAY_APP_ID = os.environ.get('EBAY_APP_ID', '')
EBAY_CERT_ID = os.environ.get('EBAY_CERT_ID', '')
EBAY_ENV = os.environ.get('EBAY_ENV', 'production')
EBAY_MARKETPLACE = os.environ.get('EBAY_MARKETPLACE', 'EBAY_US')
EBAY_EPN_CAMPAIGN_ID = os.environ.get('EBAY_EPN_CAMPAIGN_ID', '')
EBAY_EPN_ROTATION_ID = os.environ.get('EBAY_EPN_ROTATION_ID', '711-53200-19255-0')
EBAY_USER_TOKEN = os.environ.get('EBAY_USER_TOKEN', '')
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY', '')

# -------- Plans & gating --------
PLANS = {
    "lite": {"name": "Lite", "price": 0.0, "watchlist_cap": 5, "portfolio_cap": 10, "ai_daily": 3, "auto_refresh": False, "ebay_connect": False, "priority_alerts": False},
    "pro": {"name": "Pro", "price": 9.0, "watchlist_cap": 50, "portfolio_cap": 100, "ai_daily": 50, "auto_refresh": True, "ebay_connect": False, "priority_alerts": True},
    "elite": {"name": "Elite", "price": 29.0, "watchlist_cap": 100000, "portfolio_cap": 100000, "ai_daily": 100000, "auto_refresh": True, "ebay_connect": True, "priority_alerts": True},
}

def effective_plan(user: Dict[str, Any]) -> str:
    plan = user.get("plan", "lite")
    exp = user.get("plan_expires_at")
    if plan != "lite" and exp:
        try:
            if isinstance(exp, str):
                exp_dt = datetime.fromisoformat(exp)
            else:
                exp_dt = exp
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            if exp_dt < datetime.now(timezone.utc):
                return "lite"
        except Exception:
            return "lite"
    return plan if plan in PLANS else "lite"


def affiliate_wrap(url: Optional[str]) -> Optional[str]:
    """Append eBay Partner Network tracking params to an eBay item URL."""
    if not url or "ebay.com" not in url:
        return url
    try:
        p = urlparse(url)
        q = dict(parse_qsl(p.query))
        q.update({
            "mkevt": "1",
            "mkcid": "1",
            "mkrid": EBAY_EPN_ROTATION_ID,
            "campid": EBAY_EPN_CAMPAIGN_ID or "YOUR_EPN_CAMPAIGN_ID",
            "toolid": "10001",
        })
        return urlunparse((p.scheme, p.netloc, p.path, p.params, urlencode(q), p.fragment))
    except Exception:
        return url


# -------- Card signature extraction (per-card comps grouping) --------
import re as _re

_YEAR_RE = _re.compile(r"\b(19[5-9]\d|20\d{2})\b")
_GRADE_RE = _re.compile(r"\b(PSA|BGS|SGC|CGC|CSG|HGA)\s*(?:GEM\s*MINT\s*)?(\d+(?:\.\d)?)\b", _re.I)
_CARDNUM_RE = _re.compile(r"(?:#|No\.?\s*|Card\s*#?)\s*([A-Z]{0,4}-?\d{1,4}[A-Z]?)\b", _re.I)
# Common sports-card set keywords to group variants
_SET_TOKENS = [
    "topps chrome", "topps update", "topps heritage", "topps", "bowman chrome", "bowman draft",
    "bowman", "panini prizm", "prizm", "panini mosaic", "mosaic", "panini select", "select",
    "panini donruss", "donruss", "panini optic", "optic", "fleer", "upper deck", "stadium club",
    "finest", "skybox", "hoops", "contenders", "national treasures", "immaculate", "flawless",
    "allen ginter", "gypsy queen", "refractor", "rookie",
]
# Parallel/color tokens — these drastically affect card value, must be part of signature
_PARALLEL_TOKENS = [
    "red refractor", "gold refractor", "orange refractor", "blue refractor", "green refractor",
    "purple refractor", "pink refractor", "black refractor", "aqua refractor", "teal refractor",
    "superfractor", "xfractor", "pulsar", "sepia", "camo", "mojo", "silver prizm", "gold prizm",
    "red prizm", "blue prizm", "green prizm", "purple prizm", "orange prizm", "black prizm",
    "auto", "autograph", "patch", "1/1", "one of one",
]

def card_signature(title: str) -> str:
    """Extract a signature that identifies the SAME card across listings.
    Combines (year, set_token, parallel, card_number, grade). Used to group comps per-card."""
    if not title:
        return ""
    t = title.lower()
    year_m = _YEAR_RE.search(t)
    year = year_m.group(1) if year_m else ""
    grade_m = _GRADE_RE.search(title)
    grade = f"{grade_m.group(1).upper()}{grade_m.group(2)}" if grade_m else "RAW"
    num_m = _CARDNUM_RE.search(title)
    num = num_m.group(1).upper() if num_m else ""
    set_token = ""
    for tok in _SET_TOKENS:
        if tok in t:
            set_token = tok.replace(" ", "-")
            break
    parallel = ""
    for tok in _PARALLEL_TOKENS:
        if tok in t:
            parallel = tok.replace(" ", "-").replace("/", "-")
            break
    # Require year; card# strongly preferred. Without card# AND without parallel, signature is too weak.
    if not year:
        return ""
    parts = [year, set_token, parallel, num, grade]
    sig = "|".join(p for p in parts if p)
    # If we only have year+grade (no set/parallel/num), return empty so we don't over-group
    if not (set_token or parallel or num):
        return ""
    return sig

EBAY_TOKEN_URL = (
    "https://api.ebay.com/identity/v1/oauth2/token"
    if EBAY_ENV == "production"
    else "https://api.sandbox.ebay.com/identity/v1/oauth2/token"
)
EBAY_BROWSE_BASE = (
    "https://api.ebay.com/buy/browse/v1"
    if EBAY_ENV == "production"
    else "https://api.sandbox.ebay.com/buy/browse/v1"
)

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Card Sniper API")
api_router = APIRouter(prefix="/api")

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

# ---------------- eBay Service ----------------
class EBayService:
    def __init__(self):
        self.token: Optional[str] = None
        self.token_exp: Optional[datetime] = None
        self.lock = asyncio.Lock()

    async def get_token(self) -> str:
        async with self.lock:
            if self.token and self.token_exp and datetime.now(timezone.utc) < self.token_exp:
                return self.token
            creds = f"{EBAY_APP_ID}:{EBAY_CERT_ID}"
            encoded = base64.b64encode(creds.encode()).decode()
            headers = {
                "Authorization": f"Basic {encoded}",
                "Content-Type": "application/x-www-form-urlencoded",
            }
            data = {"grant_type": "client_credentials", "scope": "https://api.ebay.com/oauth/api_scope"}
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.post(EBAY_TOKEN_URL, headers=headers, data=data)
                if r.status_code != 200:
                    logger.error(f"eBay token fail: {r.status_code} {r.text}")
                    raise HTTPException(status_code=502, detail="eBay auth failed")
                j = r.json()
                self.token = j["access_token"]
                self.token_exp = datetime.now(timezone.utc) + timedelta(seconds=int(j.get("expires_in", 7200)) - 60)
                return self.token

    async def search(
        self,
        query: str,
        price_min: Optional[float] = None,
        price_max: Optional[float] = None,
        buying_options: Optional[str] = None,
        sort: Optional[str] = None,
        limit: int = 30,
    ) -> Dict[str, Any]:
        token = await self.get_token()
        headers = {
            "Authorization": f"Bearer {token}",
            "X-EBAY-C-MARKETPLACE-ID": EBAY_MARKETPLACE,
            "Content-Type": "application/json",
        }
        filters = ["categoryIds:{261328}"]  # Sports Trading Cards
        if price_min is not None or price_max is not None:
            lo = f"{price_min}" if price_min is not None else ""
            hi = f"{price_max}" if price_max is not None else ""
            filters.append(f"price:[{lo}..{hi}]")
            filters.append(f"priceCurrency:USD")
        if buying_options:
            filters.append(f"buyingOptions:{{{buying_options}}}")
        params = {
            "q": query,
            "limit": min(limit, 50),
            "filter": ",".join(filters),
        }
        if sort:
            params["sort"] = sort
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(f"{EBAY_BROWSE_BASE}/item_summary/search", headers=headers, params=params)
            if r.status_code == 429:
                raise HTTPException(status_code=429, detail="eBay rate limit")
            if r.status_code != 200:
                logger.error(f"eBay search fail: {r.status_code} {r.text[:400]}")
                raise HTTPException(status_code=502, detail="eBay search failed")
            return r.json()

    def parse(self, data: Dict[str, Any]) -> List[Dict[str, Any]]:
        out = []
        for item in data.get("itemSummaries", []):
            price = item.get("price", {})
            img = item.get("image", {}).get("imageUrl") or (
                item.get("thumbnailImages", [{}])[0].get("imageUrl") if item.get("thumbnailImages") else None
            )
            raw_url = item.get("itemWebUrl")
            out.append({
                "item_id": item.get("itemId"),
                "legacy_item_id": item.get("legacyItemId"),
                "title": item.get("title"),
                "price": float(price.get("value")) if price.get("value") else None,
                "currency": price.get("currency", "USD"),
                "condition": item.get("condition"),
                "condition_id": item.get("conditionId"),
                "image_url": img,
                "item_web_url": affiliate_wrap(raw_url),
                "seller": (item.get("seller") or {}).get("username"),
                "seller_feedback": (item.get("seller") or {}).get("feedbackPercentage"),
                "bid_count": item.get("bidCount"),
                "end_time": item.get("itemEndDate"),
                "buying_options": item.get("buyingOptions", []),
                "location": (item.get("itemLocation") or {}).get("country"),
            })
        return out

    async def search_sold(self, query: str, limit: int = 30) -> Dict[str, Any]:
        """Fetch recently sold items via Finding API (findCompletedItems + SoldItemsOnly)."""
        params = {
            "OPERATION-NAME": "findCompletedItems",
            "SERVICE-VERSION": "1.13.0",
            "SECURITY-APPNAME": EBAY_APP_ID,
            "RESPONSE-DATA-FORMAT": "JSON",
            "GLOBAL-ID": "EBAY-US",
            "keywords": query,
            "categoryId": "261328",  # Sports Trading Cards
            "paginationInput.entriesPerPage": str(min(limit, 50)),
            "sortOrder": "EndTimeSoonest",
            "itemFilter(0).name": "SoldItemsOnly",
            "itemFilter(0).value": "true",
        }
        url = "https://svcs.ebay.com/services/search/FindingService/v1"
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(url, params=params)
            if r.status_code != 200:
                logger.error(f"eBay Finding fail: {r.status_code} {r.text[:400]}")
                raise HTTPException(status_code=502, detail="eBay sold-comps failed")
            return r.json()

    def parse_sold(self, data: Dict[str, Any]) -> List[Dict[str, Any]]:
        out = []
        resp = data.get("findCompletedItemsResponse", [{}])[0]
        items = (resp.get("searchResult", [{}])[0] or {}).get("item", []) or []
        for it in items:
            sell_state = (it.get("sellingStatus", [{}])[0] or {})
            price_obj = (sell_state.get("currentPrice", [{}])[0] or {})
            try:
                price = float(price_obj.get("__value__")) if price_obj.get("__value__") else None
            except Exception:
                price = None
            if not price:
                continue
            end_time = (it.get("listingInfo", [{}])[0] or {}).get("endTime", [None])[0]
            out.append({
                "item_id": (it.get("itemId", [None])[0]),
                "title": (it.get("title", [""])[0]),
                "price": price,
                "condition": ((it.get("condition", [{}])[0] or {}).get("conditionDisplayName", [None])[0]),
                "image_url": (it.get("galleryURL", [None])[0]),
                "item_web_url": affiliate_wrap((it.get("viewItemURL", [None])[0])),
                "end_time": end_time,
            })
        return out

ebay = EBayService()

# ---------------- Auth (Emergent Google) ----------------
async def get_current_user(request: Request) -> Dict[str, Any]:
    # Prefer cookie, fallback to Authorization header
    token = request.cookies.get("session_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not sess:
        raise HTTPException(status_code=401, detail="Invalid session")
    exp = sess.get("expires_at")
    if isinstance(exp, str):
        exp = datetime.fromisoformat(exp)
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp and exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")
    user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


@api_router.post("/auth/session")
async def create_session(request: Request, response: Response):
    session_id = request.headers.get("X-Session-ID")
    if not session_id:
        body = {}
        try:
            body = await request.json()
        except Exception:
            pass
        session_id = body.get("session_id") if isinstance(body, dict) else None
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")

    async with httpx.AsyncClient(timeout=15.0) as c:
        r = await c.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id},
        )
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="Failed to exchange session")
        data = r.json()

    email = data["email"]
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": data.get("name"), "picture": data.get("picture")}},
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": data.get("name", ""),
            "picture": data.get("picture", ""),
            "plan": "lite",
            "plan_expires_at": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    session_token = data["session_token"]
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at,
        "created_at": datetime.now(timezone.utc),
    })

    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=7 * 24 * 60 * 60,
        path="/",
    )
    return {
        "user_id": user_id,
        "email": email,
        "name": data.get("name", ""),
        "picture": data.get("picture", ""),
    }


@api_router.get("/auth/me")
async def auth_me(user: dict = Depends(get_current_user)):
    plan = effective_plan(user)
    features = PLANS[plan]
    out = {k: user.get(k) for k in ("user_id", "email", "name", "picture")}
    out["plan"] = plan
    out["plan_name"] = features["name"]
    out["plan_expires_at"] = user.get("plan_expires_at")
    out["features"] = features
    return out


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ---------------- Search ----------------
@api_router.get("/search")
async def search_cards(
    q: str = Query(..., min_length=1),
    grade: Optional[str] = None,
    price_min: Optional[float] = None,
    price_max: Optional[float] = None,
    buying_options: Optional[str] = None,  # FIXED_PRICE | AUCTION
    sort: Optional[str] = None,  # price | -price | newlyListed | endingSoonest
    limit: int = 30,
):
    query = q.strip()
    if grade and grade.lower() != "any":
        query = f"{query} {grade}"

    sort_map = {
        "price": "price",
        "-price": "-price",
        "ending_soon": "endingSoonest",
        "newest": "newlyListed",
    }
    mapped_sort = sort_map.get(sort) if sort else None

    try:
        active_task = ebay.search(
            query=query,
            price_min=price_min,
            price_max=price_max,
            buying_options=buying_options,
            sort=mapped_sort,
            limit=limit,
        )
        sold_task = ebay.search_sold(query=query, limit=30)
        raw, sold_raw = await asyncio.gather(active_task, sold_task, return_exceptions=True)
        if isinstance(raw, Exception):
            raise raw
    except HTTPException:
        raise
    listings = ebay.parse(raw)

    # Active (BIN) market avg
    bin_prices = [l["price"] for l in listings if l.get("price") and "FIXED_PRICE" in (l.get("buying_options") or [])]
    market_avg = round(sum(bin_prices) / len(bin_prices), 2) if bin_prices else None

    # Per-card (signature-based) grouping for more accurate comps
    groups: Dict[str, Dict[str, Any]] = {}
    for l in listings:
        sig = card_signature(l.get("title") or "")
        if not sig or not l.get("price"):
            continue
        g = groups.setdefault(sig, {"prices": [], "bin_prices": []})
        g["prices"].append(l["price"])
        if "FIXED_PRICE" in (l.get("buying_options") or []):
            g["bin_prices"].append(l["price"])
    # Reduce to avg per group (prefer BIN prices if available, need ≥2 samples to be meaningful)
    for sig, g in groups.items():
        src = g["bin_prices"] if len(g["bin_prices"]) >= 2 else g["prices"]
        g["avg"] = round(sum(src) / len(src), 2) if src else None
        g["count"] = len(g["prices"])

    # Sold comps (recent) from Finding API
    sold_items: List[Dict[str, Any]] = []
    sold_avg = None
    sold_low = None
    sold_high = None
    sold_groups: Dict[str, List[float]] = {}
    if not isinstance(sold_raw, Exception):
        sold_items = ebay.parse_sold(sold_raw)
        sold_prices = [s["price"] for s in sold_items if s.get("price")]
        if sold_prices:
            sold_prices_sorted = sorted(sold_prices)
            sold_avg = round(sum(sold_prices) / len(sold_prices), 2)
            sold_low = round(sold_prices_sorted[0], 2)
            sold_high = round(sold_prices_sorted[-1], 2)
        # Per-card sold groups
        for s in sold_items:
            sig = card_signature(s.get("title") or "")
            if sig and s.get("price"):
                sold_groups.setdefault(sig, []).append(s["price"])

    # Assign per-card benchmarks (sold group avg > active group avg > overall sold_avg > overall market_avg)
    for l in listings:
        sig = card_signature(l.get("title") or "")
        grp = groups.get(sig, {})
        card_market_avg = grp.get("avg")
        card_sold_prices = sold_groups.get(sig, [])
        card_sold_avg = round(sum(card_sold_prices) / len(card_sold_prices), 2) if card_sold_prices else None

        # Benchmark priority for undervalued flag
        benchmark = card_sold_avg or card_market_avg or sold_avg or market_avg

        l["card_signature"] = sig
        l["card_market_avg"] = card_market_avg
        l["card_sold_avg"] = card_sold_avg
        l["card_comp_count"] = grp.get("count", 0)
        l["market_avg"] = card_market_avg or market_avg  # Prefer per-card, fallback to query avg
        l["sold_avg"] = card_sold_avg or sold_avg
        if benchmark and l.get("price"):
            ratio = l["price"] / benchmark
            l["is_undervalued"] = ratio <= 0.80
            l["discount_pct"] = round((1 - ratio) * 100, 1)
        else:
            l["is_undervalued"] = False
            l["discount_pct"] = None

    return {
        "listings": listings,
        "market_avg": market_avg,
        "sold_avg": sold_avg,
        "sold_low": sold_low,
        "sold_high": sold_high,
        "sold_count": len(sold_items),
        "signature_groups": len(groups),
        "query": query,
        "total": len(listings),
    }


# ---------------- AI Price Estimator ----------------
class EstimateReq(BaseModel):
    title: str
    current_price: Optional[float] = None
    condition: Optional[str] = None
    recent_comps: Optional[List[Dict[str, Any]]] = None


@api_router.post("/ai/estimate")
async def ai_estimate(req: EstimateReq, user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM key not configured")

    # Daily quota check
    plan = effective_plan(user)
    daily_cap = PLANS[plan]["ai_daily"]
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    usage_key = {"user_id": user["user_id"], "day": today}
    usage = await db.ai_usage.find_one(usage_key, {"_id": 0}) or {"count": 0}
    if usage["count"] >= daily_cap:
        raise HTTPException(402, detail={"error": "ai_daily_cap_reached", "cap": daily_cap, "plan": plan})

    comps_txt = ""
    if req.recent_comps:
        for i, c in enumerate(req.recent_comps[:10], 1):
            comps_txt += f"\n{i}. ${c.get('price')} — {c.get('condition','?')} — {c.get('title','')[:80]}"

    sys_msg = (
        "You are an expert sports-card pricing analyst. You provide concise, data-driven fair-market-value "
        "estimates based on comps. ALWAYS respond with valid JSON only, no markdown, with keys: "
        "fair_value (number), low (number), high (number), confidence (0-100 integer), "
        "verdict (one of: UNDERVALUED, FAIR, OVERVALUED), rationale (string, 1-2 sentences)."
    )
    user_prompt = (
        f"Card: {req.title}\n"
        f"Condition: {req.condition or 'Unknown'}\n"
        f"Current listing price: ${req.current_price if req.current_price is not None else 'N/A'}\n"
        f"Recent comparable listings:{comps_txt or ' none provided — estimate from title.'}\n\n"
        "Return the JSON only."
    )

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"estimate-{uuid.uuid4().hex[:8]}",
        system_message=sys_msg,
    ).with_model("anthropic", "claude-sonnet-4-5")

    try:
        reply = await chat.send_message(UserMessage(text=user_prompt))
    except Exception as e:
        logger.exception("Claude estimate failed")
        raise HTTPException(status_code=502, detail=f"AI estimate failed: {e}")

    # Parse JSON (tolerant)
    import json, re
    txt = reply.strip()
    m = re.search(r"\{.*\}", txt, re.S)
    parsed = None
    if m:
        try:
            parsed = json.loads(m.group(0))
        except Exception:
            parsed = None
    if not parsed:
        parsed = {"raw": txt, "verdict": "FAIR", "confidence": 50, "rationale": txt[:200]}

    # Increment daily usage
    await db.ai_usage.update_one(
        usage_key,
        {"$inc": {"count": 1}, "$set": {"updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
    )
    return parsed


# ---------------- Watchlist ----------------
class WatchItem(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex)
    user_id: str
    query: str
    grade: Optional[str] = None
    max_price: Optional[float] = None
    note: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class WatchCreate(BaseModel):
    query: str
    grade: Optional[str] = None
    max_price: Optional[float] = None
    note: Optional[str] = None


@api_router.get("/watchlist")
async def list_watch(user: dict = Depends(get_current_user)):
    rows = await db.watchlist.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return rows


@api_router.post("/watchlist")
async def add_watch(payload: WatchCreate, user: dict = Depends(get_current_user)):
    plan = effective_plan(user)
    cap = PLANS[plan]["watchlist_cap"]
    current = await db.watchlist.count_documents({"user_id": user["user_id"]})
    if current >= cap:
        raise HTTPException(402, detail={"error": "watchlist_cap_reached", "cap": cap, "plan": plan})
    item = WatchItem(user_id=user["user_id"], **payload.model_dump())
    await db.watchlist.insert_one(item.model_dump())
    return item.model_dump()


@api_router.delete("/watchlist/{item_id}")
async def del_watch(item_id: str, user: dict = Depends(get_current_user)):
    r = await db.watchlist.delete_one({"id": item_id, "user_id": user["user_id"]})
    if r.deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


# ---------------- Portfolio ----------------
class PortfolioCreate(BaseModel):
    title: str
    image_url: Optional[str] = None
    grade: Optional[str] = None
    purchase_price: float
    current_value: Optional[float] = None
    acquired_date: Optional[str] = None
    note: Optional[str] = None


@api_router.get("/portfolio")
async def list_portfolio(user: dict = Depends(get_current_user)):
    rows = await db.portfolio.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    total_cost = sum(r.get("purchase_price", 0) for r in rows)
    total_value = sum((r.get("current_value") or r.get("purchase_price", 0)) for r in rows)
    return {
        "items": rows,
        "total_cost": round(total_cost, 2),
        "total_value": round(total_value, 2),
        "profit": round(total_value - total_cost, 2),
        "profit_pct": round(((total_value - total_cost) / total_cost * 100), 2) if total_cost else 0,
    }


@api_router.post("/portfolio")
async def add_portfolio(payload: PortfolioCreate, user: dict = Depends(get_current_user)):
    plan = effective_plan(user)
    cap = PLANS[plan]["portfolio_cap"]
    current = await db.portfolio.count_documents({"user_id": user["user_id"]})
    if current >= cap:
        raise HTTPException(402, detail={"error": "portfolio_cap_reached", "cap": cap, "plan": plan})
    doc = payload.model_dump()
    doc["id"] = uuid.uuid4().hex
    doc["user_id"] = user["user_id"]
    doc["created_at"] = datetime.now(timezone.utc).isoformat()
    if doc.get("current_value") is None:
        doc["current_value"] = doc["purchase_price"]
    await db.portfolio.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


class PortfolioUpdate(BaseModel):
    current_value: Optional[float] = None
    note: Optional[str] = None


@api_router.patch("/portfolio/{item_id}")
async def update_portfolio(item_id: str, payload: PortfolioUpdate, user: dict = Depends(get_current_user)):
    upd = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not upd:
        raise HTTPException(400, "no fields")
    r = await db.portfolio.update_one({"id": item_id, "user_id": user["user_id"]}, {"$set": upd})
    if r.matched_count == 0:
        raise HTTPException(404, "Not found")
    doc = await db.portfolio.find_one({"id": item_id, "user_id": user["user_id"]}, {"_id": 0})
    return doc


@api_router.delete("/portfolio/{item_id}")
async def del_portfolio(item_id: str, user: dict = Depends(get_current_user)):
    r = await db.portfolio.delete_one({"id": item_id, "user_id": user["user_id"]})
    if r.deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


# ---------------- Alerts (computed on-demand from watchlist) ----------------
@api_router.get("/alerts")
async def get_alerts(user: dict = Depends(get_current_user)):
    """Scans watchlist against eBay and returns sniper hits."""
    watches = await db.watchlist.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(50)
    alerts: List[Dict[str, Any]] = []
    for w in watches[:8]:  # cap API calls
        q = w["query"]
        if w.get("grade") and w["grade"].lower() != "any":
            q = f"{q} {w['grade']}"
        try:
            raw = await ebay.search(query=q, price_max=w.get("max_price"), sort="newlyListed", limit=10)
            listings = ebay.parse(raw)
        except Exception:
            continue
        bin_prices = [l["price"] for l in listings if l.get("price") and "FIXED_PRICE" in (l.get("buying_options") or [])]
        avg = sum(bin_prices) / len(bin_prices) if bin_prices else None
        for l in listings:
            if not l.get("price"):
                continue
            reasons = []
            if w.get("max_price") and l["price"] <= w["max_price"]:
                reasons.append("UNDER TARGET")
            if avg and l["price"] <= avg * 0.80:
                reasons.append("UNDERVALUED")
            end_time = l.get("end_time")
            if end_time and "AUCTION" in (l.get("buying_options") or []):
                try:
                    et = datetime.fromisoformat(end_time.replace("Z", "+00:00"))
                    mins = (et - datetime.now(timezone.utc)).total_seconds() / 60
                    if 0 < mins < 60 and (l.get("bid_count") or 0) < 3:
                        reasons.append("ENDING SOON · LOW BIDS")
                except Exception:
                    pass
            if reasons:
                alerts.append({
                    "id": l["item_id"],
                    "title": l["title"],
                    "price": l["price"],
                    "image_url": l["image_url"],
                    "item_web_url": l["item_web_url"],
                    "reasons": reasons,
                    "watch_query": w["query"],
                    "end_time": l.get("end_time"),
                    "created_at": datetime.now(timezone.utc).isoformat(),
                })
    alerts.sort(key=lambda a: ("UNDERVALUED" in a["reasons"], "ENDING SOON · LOW BIDS" in a["reasons"]), reverse=True)
    return {"alerts": alerts[:25]}


# ---------------- Profit Calculator ----------------
class ProfitReq(BaseModel):
    buy_price: float
    sell_price: float
    shipping_in: float = 0
    shipping_out: float = 0
    ebay_fee_pct: float = 13.25
    payment_fee_pct: float = 0
    grading_cost: float = 0


@api_router.post("/profit")
async def calc_profit(r: ProfitReq):
    cost = r.buy_price + r.shipping_in + r.grading_cost
    fees = r.sell_price * (r.ebay_fee_pct + r.payment_fee_pct) / 100
    net = r.sell_price - fees - r.shipping_out - cost
    roi = (net / cost * 100) if cost else 0
    return {
        "cost_basis": round(cost, 2),
        "fees": round(fees, 2),
        "net_profit": round(net, 2),
        "roi_pct": round(roi, 2),
    }


# ---------------- Sold Comps (per-card / per-query) ----------------
@api_router.get("/comps")
async def comps(q: str = Query(..., min_length=1), limit: int = 20):
    """Recent sold comps from eBay Finding API (findCompletedItems).
    Falls back gracefully if the app doesn't have Finding API entitlement."""
    try:
        raw = await ebay.search_sold(q.strip(), limit=limit)
        items = ebay.parse_sold(raw)
    except HTTPException:
        return {
            "query": q.strip(),
            "count": 0,
            "avg": None, "low": None, "high": None,
            "items": [],
            "note": "Sold-comps feed temporarily unavailable (eBay Finding API entitlement required). Active-listing averages are shown instead.",
        }
    prices = [i["price"] for i in items if i.get("price")]
    return {
        "query": q.strip(),
        "count": len(items),
        "avg": round(sum(prices) / len(prices), 2) if prices else None,
        "low": round(min(prices), 2) if prices else None,
        "high": round(max(prices), 2) if prices else None,
        "items": items,
    }


# ---------------- Plans & Billing ----------------
@api_router.get("/plans")
async def list_plans():
    return {k: {**v, "id": k} for k, v in PLANS.items()}


class CheckoutReq(BaseModel):
    plan: str  # "pro" or "elite"
    origin_url: str


@api_router.post("/billing/checkout")
async def billing_checkout(body: CheckoutReq, request: Request, user: dict = Depends(get_current_user)):
    if body.plan not in ("pro", "elite"):
        raise HTTPException(400, "Invalid plan")
    amount = float(PLANS[body.plan]["price"])
    if amount <= 0:
        raise HTTPException(400, "Free plan does not require checkout")

    host_url = str(request.base_url)
    webhook_url = f"{host_url.rstrip('/')}/api/webhook/stripe"
    stripe = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)

    success_url = f"{body.origin_url.rstrip('/')}/pricing?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{body.origin_url.rstrip('/')}/pricing"

    metadata = {
        "user_id": user["user_id"],
        "email": user["email"],
        "plan": body.plan,
    }
    req = CheckoutSessionRequest(
        amount=amount,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata,
    )
    session = await stripe.create_checkout_session(req)

    await db.payment_transactions.insert_one({
        "session_id": session.session_id,
        "user_id": user["user_id"],
        "email": user["email"],
        "plan": body.plan,
        "amount": amount,
        "currency": "usd",
        "payment_status": "initiated",
        "status": "open",
        "metadata": metadata,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"url": session.url, "session_id": session.session_id}


async def _apply_paid_plan(session_id: str) -> Dict[str, Any]:
    """Activate plan upgrade idempotently — safe to call multiple times."""
    tx = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if not tx:
        raise HTTPException(404, "Transaction not found")
    if tx["payment_status"] == "paid":
        return tx

    stripe = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url="")
    try:
        status = await stripe.get_checkout_status(session_id)
    except Exception as e:
        logger.warning(f"Stripe get_checkout_status failed for {session_id}: {e}")
        return tx  # Graceful fallback: return stored status

    update = {
        "payment_status": status.payment_status,
        "status": status.status,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.payment_transactions.update_one({"session_id": session_id}, {"$set": update})

    if status.payment_status == "paid" and tx["payment_status"] != "paid":
        plan = tx["plan"]
        user_id = tx["user_id"]
        exp = datetime.now(timezone.utc) + timedelta(days=30)
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"plan": plan, "plan_expires_at": exp.isoformat()}},
        )
    tx.update(update)
    return tx


@api_router.get("/billing/status/{session_id}")
async def billing_status(session_id: str, user: dict = Depends(get_current_user)):
    tx = await _apply_paid_plan(session_id)
    return {
        "session_id": session_id,
        "payment_status": tx.get("payment_status"),
        "status": tx.get("status"),
        "plan": tx.get("plan"),
    }


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    sig = request.headers.get("Stripe-Signature", "")
    stripe = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url="")
    try:
        event = await stripe.handle_webhook(body, sig)
    except Exception as e:
        logger.error(f"Stripe webhook fail: {e}")
        raise HTTPException(400, "Bad webhook")
    if event.session_id and event.payment_status == "paid":
        await _apply_paid_plan(event.session_id)
    return {"received": True}


# ---------------- eBay Account Connect (Elite only) ----------------
async def _call_trading_api(call_name: str, xml_body: str) -> str:
    headers = {
        "X-EBAY-API-CALL-NAME": call_name,
        "X-EBAY-API-SITEID": "0",
        "X-EBAY-API-COMPATIBILITY-LEVEL": "1199",
        "X-EBAY-API-IAF-TOKEN": EBAY_USER_TOKEN,
        "Content-Type": "text/xml",
    }
    async with httpx.AsyncClient(timeout=20.0) as c:
        r = await c.post("https://api.ebay.com/ws/api.dll", headers=headers, content=xml_body)
        if r.status_code != 200:
            logger.error(f"Trading API {call_name} fail: {r.status_code} {r.text[:400]}")
            raise HTTPException(502, "eBay Trading API failed")
        return r.text


def _parse_active_listings_xml(xml: str) -> List[Dict[str, Any]]:
    """Lightweight regex parse of GetMyeBaySelling ActiveList.ItemArray."""
    import re
    items = []
    for m in re.finditer(r"<Item>(.*?)</Item>", xml, re.S):
        chunk = m.group(1)
        def pick(tag):
            mm = re.search(fr"<{tag}[^>]*>([^<]*)</{tag}>", chunk)
            return mm.group(1) if mm else None
        price = pick("CurrentPrice") or pick("StartPrice") or pick("BuyItNowPrice")
        try:
            price_f = float(price) if price else None
        except Exception:
            price_f = None
        item_id = pick("ItemID")
        view_url = pick("ViewItemURL") or (f"https://www.ebay.com/itm/{item_id}" if item_id else None)
        items.append({
            "item_id": item_id,
            "title": pick("Title"),
            "price": price_f,
            "currency": "USD",
            "image_url": pick("GalleryURL") or pick("PictureURL"),
            "item_web_url": affiliate_wrap(view_url),
            "quantity": pick("Quantity"),
            "sold_count": pick("QuantitySold"),
            "watch_count": pick("WatchCount"),
            "end_time": pick("EndTime"),
            "listing_type": pick("ListingType"),
        })
    return items


@api_router.get("/ebay/my-listings")
async def my_listings(user: dict = Depends(get_current_user)):
    plan = effective_plan(user)
    if not PLANS[plan]["ebay_connect"]:
        raise HTTPException(402, detail={"error": "plan_upgrade_required", "required_plan": "elite"})
    if not EBAY_USER_TOKEN:
        raise HTTPException(400, "eBay user token not configured")
    xml = f"""<?xml version='1.0' encoding='utf-8'?>
<GetMyeBaySellingRequest xmlns='urn:ebay:apis:eBLBaseComponents'>
  <ActiveList>
    <Include>true</Include>
    <Pagination>
      <EntriesPerPage>50</EntriesPerPage>
      <PageNumber>1</PageNumber>
    </Pagination>
  </ActiveList>
  <DetailLevel>ReturnAll</DetailLevel>
</GetMyeBaySellingRequest>"""
    resp_xml = await _call_trading_api("GetMyeBaySelling", xml)
    items = _parse_active_listings_xml(resp_xml)
    return {"count": len(items), "items": items}


# ---------------- Hot Deals (Pro+) ----------------
_HOT_QUERIES = [
    "Michael Jordan PSA 10",
    "LeBron James Topps Chrome PSA 10",
    "Mike Trout Rookie PSA 10",
    "Shohei Ohtani Rookie PSA 10",
    "Tom Brady Rookie PSA",
    "Pokemon Charizard PSA 10",
    "Luka Doncic Prizm PSA 10",
    "Patrick Mahomes Rookie PSA 10",
]
_HOT_CACHE: Dict[str, Any] = {"at": None, "data": None}
_HOT_TTL_SEC = 180


async def _scan_hot_deals() -> List[Dict[str, Any]]:
    """Scan popular queries and return undervalued listings across all of them."""
    async def _scan_one(q: str):
        try:
            raw = await ebay.search(query=q, sort="newlyListed", limit=20, buying_options="FIXED_PRICE")
            return q, ebay.parse(raw)
        except Exception as e:
            logger.warning(f"hot-deals scan fail for '{q}': {e}")
            return q, []

    pairs = await asyncio.gather(*[_scan_one(q) for q in _HOT_QUERIES])

    deals: List[Dict[str, Any]] = []
    for q, listings in pairs:
        # per-card grouping within this query
        groups: Dict[str, List[float]] = {}
        for l in listings:
            sig = card_signature(l.get("title") or "")
            if sig and l.get("price") and "FIXED_PRICE" in (l.get("buying_options") or []):
                groups.setdefault(sig, []).append(l["price"])
        group_avg = {sig: round(sum(p) / len(p), 2) for sig, p in groups.items() if len(p) >= 2}

        for l in listings:
            sig = card_signature(l.get("title") or "")
            avg = group_avg.get(sig)
            if not avg or not l.get("price"):
                continue
            discount = (1 - l["price"] / avg) * 100
            # Filter: meaningful (≥20%) but not absurd (≤80%, likely mis-grouping)
            if 20 <= discount <= 80:
                deals.append({
                    "item_id": l["item_id"],
                    "title": l["title"],
                    "price": l["price"],
                    "card_avg": avg,
                    "discount_pct": round(discount, 1),
                    "savings": round(avg - l["price"], 2),
                    "image_url": l["image_url"],
                    "item_web_url": l["item_web_url"],
                    "condition": l.get("condition"),
                    "comp_count": len(groups.get(sig, [])),
                    "query": q,
                })

    deals.sort(key=lambda d: d["discount_pct"], reverse=True)
    return deals[:15]


@api_router.get("/hot-deals")
async def hot_deals(user: dict = Depends(get_current_user)):
    plan = effective_plan(user)
    if plan == "lite":
        raise HTTPException(
            402,
            detail={"error": "plan_upgrade_required", "required_plan": "pro", "feature": "hot_deals"},
        )
    now = datetime.now(timezone.utc)
    cached_at = _HOT_CACHE.get("at")
    if cached_at and (now - cached_at).total_seconds() < _HOT_TTL_SEC and _HOT_CACHE.get("data") is not None:
        return {"deals": _HOT_CACHE["data"], "cached": True, "generated_at": cached_at.isoformat()}
    data = await _scan_hot_deals()
    _HOT_CACHE["at"] = now
    _HOT_CACHE["data"] = data
    return {"deals": data, "cached": False, "generated_at": now.isoformat()}


# ---------------- Root ----------------
@api_router.get("/")
async def root():
    return {"service": "Card Sniper API", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
