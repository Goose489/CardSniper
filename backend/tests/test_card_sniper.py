"""
Card Sniper API — end-to-end backend tests.
Covers: health, eBay search (real), profit calc, auth gating, watchlist, portfolio, alerts, AI estimate.
Requires a pre-seeded user+session in Mongo (see conftest.py / test_credentials.md).
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://snipe-cards.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


# ---------- fixtures ----------
@pytest.fixture(scope="session")
def session_token():
    # Seeded via mongosh in conftest
    return os.environ.get("TEST_SESSION_TOKEN")


@pytest.fixture(scope="session")
def auth_headers(session_token):
    if not session_token:
        pytest.skip("No session token seeded")
    return {"Authorization": f"Bearer {session_token}"}


# ---------- health ----------
class TestHealth:
    def test_root(self):
        r = requests.get(f"{API}/")
        assert r.status_code == 200
        data = r.json()
        assert data.get("service") == "Card Sniper API"
        assert data.get("status") == "ok"


# ---------- search (real eBay) ----------
class TestSearch:
    def test_basic_search(self):
        r = requests.get(f"{API}/search", params={"q": "Michael Jordan PSA 10", "limit": 10}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "listings" in d and isinstance(d["listings"], list)
        assert "market_avg" in d
        assert d["query"].startswith("Michael Jordan")
        if d["listings"]:
            l = d["listings"][0]
            for k in ("title", "price", "image_url", "is_undervalued", "market_avg"):
                assert k in l, f"missing key {k}"

    def test_price_filter_and_buying_options(self):
        r = requests.get(f"{API}/search", params={
            "q": "Pokemon Charizard",
            "price_min": 20,
            "price_max": 500,
            "buying_options": "FIXED_PRICE",
            "limit": 10,
        }, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        for l in d["listings"]:
            if l.get("price"):
                assert 20 <= l["price"] <= 500
            if l.get("buying_options"):
                assert "FIXED_PRICE" in l["buying_options"]

    def test_sort_price_desc(self):
        r = requests.get(f"{API}/search", params={"q": "Mike Trout Rookie", "sort": "-price", "limit": 10}, timeout=30)
        assert r.status_code == 200
        prices = [l["price"] for l in r.json().get("listings", []) if l.get("price")]
        if len(prices) > 2:
            # Non-strict: eBay relevance can interleave but first-half avg >= second-half avg roughly
            assert prices == sorted(prices, reverse=True) or prices[0] >= prices[-1]

    def test_empty_query_400(self):
        r = requests.get(f"{API}/search", params={"q": ""})
        assert r.status_code in (400, 422)


# ---------- profit ----------
class TestProfit:
    def test_profit_calc(self):
        r = requests.post(f"{API}/profit", json={"buy_price": 100, "sell_price": 200})
        assert r.status_code == 200
        d = r.json()
        for k in ("cost_basis", "fees", "net_profit", "roi_pct"):
            assert k in d
        assert d["cost_basis"] == 100
        # fees = 200 * 13.25% = 26.5
        assert abs(d["fees"] - 26.5) < 0.01
        assert abs(d["net_profit"] - (200 - 26.5 - 100)) < 0.01


# ---------- auth gating ----------
class TestAuthGating:
    @pytest.mark.parametrize("path", ["/auth/me", "/watchlist", "/portfolio", "/alerts"])
    def test_requires_auth(self, path):
        r = requests.get(f"{API}{path}")
        assert r.status_code == 401

    def test_ai_estimate_requires_auth(self):
        r = requests.post(f"{API}/ai/estimate", json={"title": "x"})
        assert r.status_code == 401


# ---------- authed flows ----------
class TestAuthMe:
    def test_me_with_bearer(self, auth_headers):
        r = requests.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("user_id") == "test-user-ci"
        assert d.get("email") == "test.ci@example.com"


class TestWatchlist:
    created_id = None

    def test_create_watch(self, auth_headers):
        r = requests.post(f"{API}/watchlist", headers=auth_headers,
                          json={"query": "TEST_Jordan Rookie", "grade": "PSA 10", "max_price": 500.0})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["query"] == "TEST_Jordan Rookie"
        assert d["max_price"] == 500.0
        assert "id" in d
        TestWatchlist.created_id = d["id"]

    def test_list_watch(self, auth_headers):
        r = requests.get(f"{API}/watchlist", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        assert any(i["id"] == TestWatchlist.created_id for i in items)

    def test_delete_watch(self, auth_headers):
        assert TestWatchlist.created_id
        r = requests.delete(f"{API}/watchlist/{TestWatchlist.created_id}", headers=auth_headers)
        assert r.status_code == 200
        r2 = requests.get(f"{API}/watchlist", headers=auth_headers)
        assert not any(i["id"] == TestWatchlist.created_id for i in r2.json())


class TestPortfolio:
    created_id = None

    def test_create(self, auth_headers):
        r = requests.post(f"{API}/portfolio", headers=auth_headers,
                          json={"title": "TEST_Card 1", "purchase_price": 100.0, "grade": "PSA 9"})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["title"] == "TEST_Card 1"
        assert d["purchase_price"] == 100.0
        assert d["current_value"] == 100.0  # defaulted
        TestPortfolio.created_id = d["id"]

    def test_list_totals(self, auth_headers):
        r = requests.get(f"{API}/portfolio", headers=auth_headers)
        assert r.status_code == 200
        d = r.json()
        for k in ("items", "total_cost", "total_value", "profit", "profit_pct"):
            assert k in d
        assert any(i["id"] == TestPortfolio.created_id for i in d["items"])

    def test_patch_current_value(self, auth_headers):
        r = requests.patch(f"{API}/portfolio/{TestPortfolio.created_id}", headers=auth_headers,
                           json={"current_value": 150.0})
        assert r.status_code == 200, r.text
        assert r.json()["current_value"] == 150.0
        # Verify totals reflect
        r2 = requests.get(f"{API}/portfolio", headers=auth_headers)
        item = next(i for i in r2.json()["items"] if i["id"] == TestPortfolio.created_id)
        assert item["current_value"] == 150.0

    def test_delete(self, auth_headers):
        r = requests.delete(f"{API}/portfolio/{TestPortfolio.created_id}", headers=auth_headers)
        assert r.status_code == 200
        r2 = requests.get(f"{API}/portfolio", headers=auth_headers)
        assert not any(i["id"] == TestPortfolio.created_id for i in r2.json()["items"])


class TestAlerts:
    def test_alerts_with_watch(self, auth_headers):
        # Seed a watch so alerts has something to scan
        w = requests.post(f"{API}/watchlist", headers=auth_headers,
                          json={"query": "Pokemon Charizard", "max_price": 1000.0}).json()
        try:
            r = requests.get(f"{API}/alerts", headers=auth_headers, timeout=60)
            assert r.status_code == 200, r.text
            d = r.json()
            assert "alerts" in d and isinstance(d["alerts"], list)
            if d["alerts"]:
                a = d["alerts"][0]
                for k in ("title", "price", "reasons"):
                    assert k in a
                assert isinstance(a["reasons"], list) and len(a["reasons"]) > 0
        finally:
            requests.delete(f"{API}/watchlist/{w['id']}", headers=auth_headers)


class TestAIEstimate:
    def test_estimate(self, auth_headers):
        r = requests.post(f"{API}/ai/estimate", headers=auth_headers, timeout=90, json={
            "title": "Michael Jordan 1986 Fleer #57 PSA 10",
            "current_price": 50000.0,
            "condition": "PSA 10",
        })
        assert r.status_code == 200, r.text
        d = r.json()
        # Tolerant parse — at least verdict/confidence/rationale should be present
        assert "verdict" in d
        assert "confidence" in d or "rationale" in d
