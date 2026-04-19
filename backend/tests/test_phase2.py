"""
Card Sniper Phase 2 — Plans, Billing (Stripe), EPN affiliate wrapping,
Elite eBay connect, feature gating (watchlist/portfolio/ai caps), sold comps.
"""
import os
import pytest
import requests
from pymongo import MongoClient
from datetime import datetime, timezone

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://snipe-cards.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

_client = MongoClient(MONGO_URL)
_db = _client[DB_NAME]


def _ensure_user(user_id, email, plan, plan_expires_at=None, session_token=None):
    _db.users.delete_many({"user_id": user_id})
    _db.user_sessions.delete_many({"user_id": user_id})
    _db.users.insert_one({
        "user_id": user_id, "email": email, "name": email, "picture": "",
        "plan": plan, "plan_expires_at": plan_expires_at,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    exp = datetime(2030, 1, 1, tzinfo=timezone.utc)
    _db.user_sessions.insert_one({
        "user_id": user_id, "session_token": session_token,
        "expires_at": exp, "created_at": datetime.now(timezone.utc),
    })


@pytest.fixture(scope="session", autouse=True)
def seed_users():
    _ensure_user("elite-test", "elite@test.com", "elite",
                 plan_expires_at="2030-01-01T00:00:00+00:00", session_token="elite_session")
    _ensure_user("lite-test", "lite@test.com", "lite", session_token="lite_session")
    yield


@pytest.fixture
def elite_headers():
    return {"Authorization": "Bearer elite_session"}


@pytest.fixture
def lite_headers():
    return {"Authorization": "Bearer lite_session"}


# ---------- Plans ----------
class TestPlans:
    def test_list_plans(self):
        r = requests.get(f"{API}/plans", timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        for p in ("lite", "pro", "elite"):
            assert p in d
        assert d["lite"]["price"] == 0.0
        assert d["pro"]["price"] == 9.0
        assert d["elite"]["price"] == 29.0
        assert d["lite"]["watchlist_cap"] == 5
        assert d["lite"]["portfolio_cap"] == 10
        assert d["lite"]["ai_daily"] == 3
        assert d["elite"]["ebay_connect"] is True
        assert d["lite"]["ebay_connect"] is False


# ---------- /auth/me plan fields ----------
class TestAuthMePlan:
    def test_elite_me(self, elite_headers):
        r = requests.get(f"{API}/auth/me", headers=elite_headers, timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["plan"] == "elite"
        assert d["plan_name"] == "Elite"
        assert "plan_expires_at" in d
        assert "features" in d and d["features"]["ebay_connect"] is True

    def test_lite_me(self, lite_headers):
        r = requests.get(f"{API}/auth/me", headers=lite_headers, timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["plan"] == "lite"
        assert d["features"]["watchlist_cap"] == 5


# ---------- /comps (graceful fallback) ----------
class TestComps:
    def test_comps_graceful(self):
        r = requests.get(f"{API}/comps", params={"q": "Jordan"}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "items" in d and isinstance(d["items"], list)
        # items likely empty due to entitlement; then note field expected
        if not d["items"]:
            assert "note" in d


# ---------- /search affiliate wrap + sold_* ----------
class TestSearchAffiliate:
    def test_search_sold_fields_and_affiliate(self):
        r = requests.get(f"{API}/search", params={"q": "Michael Jordan PSA 10", "limit": 10}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        # sold_* fields present
        for k in ("sold_avg", "sold_low", "sold_high", "sold_count"):
            assert k in d, f"missing {k}"
        assert d["listings"], "expected some listings"
        for l in d["listings"][:5]:
            url = l.get("item_web_url") or ""
            if "ebay.com" in url:
                assert "mkevt=1" in url
                assert "mkrid=" in url
                assert "campid=" in url


# ---------- Billing ----------
class TestBilling:
    session_id = None

    def test_checkout_free_plan_rejected(self, elite_headers):
        r = requests.post(f"{API}/billing/checkout", headers=elite_headers,
                          json={"plan": "lite", "origin_url": BASE_URL}, timeout=20)
        assert r.status_code == 400, r.text

    def test_checkout_unauth(self):
        r = requests.post(f"{API}/billing/checkout",
                          json={"plan": "pro", "origin_url": BASE_URL}, timeout=20)
        assert r.status_code == 401

    def test_checkout_pro(self, elite_headers):
        r = requests.post(f"{API}/billing/checkout", headers=elite_headers,
                          json={"plan": "pro", "origin_url": BASE_URL}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["url"].startswith("https://checkout.stripe.com")
        assert d["session_id"]
        # Verify tx row
        tx = _db.payment_transactions.find_one({"session_id": d["session_id"]})
        assert tx is not None
        assert tx["payment_status"] == "initiated"
        assert tx["plan"] == "pro"
        TestBilling.session_id = d["session_id"]

    def test_billing_status(self, elite_headers):
        assert TestBilling.session_id
        r = requests.get(f"{API}/billing/status/{TestBilling.session_id}",
                         headers=elite_headers, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "payment_status" in d and "status" in d

    def test_webhook_exists(self):
        # No valid signature => 400 expected (but NOT 404)
        r = requests.post(f"{API}/webhook/stripe", data=b"{}",
                          headers={"Stripe-Signature": "t=1,v1=bad"}, timeout=15)
        assert r.status_code != 404
        assert r.status_code in (400, 422)


# ---------- eBay My Listings (Elite) ----------
class TestMyListings:
    def test_elite_listings(self, elite_headers):
        r = requests.get(f"{API}/ebay/my-listings", headers=elite_headers, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "items" in d and "count" in d
        # Expect around ~50 real listings
        if d["count"] > 0:
            it = d["items"][0]
            for k in ("title", "price", "image_url", "item_web_url"):
                assert k in it

    def test_lite_listings_blocked(self, lite_headers):
        r = requests.get(f"{API}/ebay/my-listings", headers=lite_headers, timeout=15)
        assert r.status_code == 402, r.text
        d = r.json().get("detail", {})
        assert d.get("error") == "plan_upgrade_required"
        assert d.get("required_plan") == "elite"


# ---------- Feature gating ----------
class TestGating:
    def test_watchlist_cap(self, lite_headers):
        _db.watchlist.delete_many({"user_id": "lite-test"})
        # Seed 5 rows (cap)
        for i in range(5):
            _db.watchlist.insert_one({
                "id": f"w{i}", "user_id": "lite-test", "query": f"q{i}",
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
        try:
            r = requests.post(f"{API}/watchlist", headers=lite_headers,
                              json={"query": "TEST_over_cap"}, timeout=15)
            assert r.status_code == 402, r.text
            detail = r.json().get("detail", {})
            assert detail.get("error") == "watchlist_cap_reached"
        finally:
            _db.watchlist.delete_many({"user_id": "lite-test"})

    def test_portfolio_cap(self, lite_headers):
        _db.portfolio.delete_many({"user_id": "lite-test"})
        for i in range(10):
            _db.portfolio.insert_one({
                "id": f"p{i}", "user_id": "lite-test", "title": f"c{i}",
                "purchase_price": 10.0, "current_value": 10.0,
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
        try:
            r = requests.post(f"{API}/portfolio", headers=lite_headers,
                              json={"title": "TEST_over", "purchase_price": 5.0}, timeout=15)
            assert r.status_code == 402, r.text
            assert r.json().get("detail", {}).get("error") == "portfolio_cap_reached"
        finally:
            _db.portfolio.delete_many({"user_id": "lite-test"})

    def test_ai_daily_cap(self, lite_headers):
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        _db.ai_usage.delete_many({"user_id": "lite-test"})
        _db.ai_usage.insert_one({"user_id": "lite-test", "day": today, "count": 3})
        try:
            r = requests.post(f"{API}/ai/estimate", headers=lite_headers,
                              json={"title": "Test"}, timeout=30)
            assert r.status_code == 402, r.text
            assert r.json().get("detail", {}).get("error") == "ai_daily_cap_reached"
        finally:
            _db.ai_usage.delete_many({"user_id": "lite-test"})
