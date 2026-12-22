#!/usr/bin/env python3
"""
BrickVault — BrickLink Market Price Sync (New & Used, USD)
==========================================================
Fetches 6-month quantity-weighted average sold prices (New & Used) from the
official BrickLink API and updates your Supabase `lego_sets` table.

Why run locally?
  BrickLink's free official API requires a static IP whitelist, which free
  serverless hosts (like Vercel Hobby) do not have. Running this script from
  your home computer uses your home IP at $0 cost.

Usage:
  pip install -r scripts/requirements.txt
  python scripts/sync_bricklink_prices.py --dry-run
  python scripts/sync_bricklink_prices.py --set 10316
  python scripts/sync_bricklink_prices.py
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import sys
import time
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv
from requests_oauthlib import OAuth1

BRICKLINK_API_BASE = "https://api.bricklink.com/api/store/v1"


def load_env() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    for fname in (".env.local", ".env"):
        p = repo_root / fname
        if p.exists():
            load_dotenv(p, override=False)


def normalize_bricklink_set_no(raw: str) -> str:
    cleaned = raw.strip().upper().lstrip("#")
    return cleaned if "-" in cleaned else f"{cleaned}-1"


def get_bricklink_auth() -> OAuth1:
    required = [
        "BRICKLINK_CONSUMER_KEY",
        "BRICKLINK_CONSUMER_SECRET",
        "BRICKLINK_TOKEN_VALUE",
        "BRICKLINK_TOKEN_SECRET",
    ]
    missing = [k for k in required if not os.getenv(k)]
    if missing:
        print(f"[ERROR] Missing BrickLink credentials in .env.local: {', '.join(missing)}")
        print("See scripts/README_BRICKLINK.md for the 2-minute setup guide.")
        sys.exit(1)

    return OAuth1(
        client_key=os.environ["BRICKLINK_CONSUMER_KEY"].strip(),
        client_secret=os.environ["BRICKLINK_CONSUMER_SECRET"].strip(),
        resource_owner_key=os.environ["BRICKLINK_TOKEN_VALUE"].strip(),
        resource_owner_secret=os.environ["BRICKLINK_TOKEN_SECRET"].strip(),
        signature_method="HMAC-SHA1",
    )


def get_supabase_headers() -> tuple[str, dict[str, str]]:
    url = (os.getenv("VITE_SUPABASE_URL") or os.getenv("SUPABASE_URL") or "").strip()
    url = url.removesuffix("/rest/v1/").removesuffix("/rest/v1").rstrip("/")
    anon_key = (
        os.getenv("VITE_SUPABASE_ANON_KEY") or os.getenv("SUPABASE_ANON_KEY") or ""
    ).strip()
    service_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()

    if not url:
        print("[ERROR] Missing VITE_SUPABASE_URL / SUPABASE_URL in .env.local")
        sys.exit(1)

    # Option 1: Service role key (optional)
    if service_key:
        return url, {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        }

    # Option 2 (Recommended): Sign in with your normal BrickVault email + password (respects RLS)
    email = (os.getenv("SUPABASE_EMAIL") or "").strip()
    password = (os.getenv("SUPABASE_PASSWORD") or "").strip()
    if not anon_key or not email or not password:
        print(
            "[ERROR] Provide SUPABASE_EMAIL + SUPABASE_PASSWORD (with VITE_SUPABASE_ANON_KEY) "
            "or SUPABASE_SERVICE_ROLE_KEY in .env.local"
        )
        sys.exit(1)

    auth_resp = requests.post(
        f"{url}/auth/v1/token?grant_type=password",
        headers={"apikey": anon_key, "Content-Type": "application/json"},
        json={"email": email, "password": password},
        timeout=15,
    )
    if auth_resp.status_code != 200:
        print(f"[ERROR] Supabase sign-in failed (HTTP {auth_resp.status_code}): {auth_resp.text}")
        sys.exit(1)

    access_token = auth_resp.json()["access_token"]
    return url, {
        "apikey": anon_key,
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }


def fetch_bricklink_price(
    auth: OAuth1, set_no: str, condition_code: str, guide_type: str = "sold"
) -> tuple[float | None, int]:
    """
    condition_code: 'N' (New / Sealed) or 'U' (Used)
    guide_type: 'sold' (6-month actual sales) or 'stock' (current listings)
    Returns (price_usd, qty_count)
    """
    bl_set_no = normalize_bricklink_set_no(set_no)
    endpoint = f"{BRICKLINK_API_BASE}/items/SET/{bl_set_no}/price"
    params = {
        "guide_type": guide_type,
        "new_or_used": condition_code,
        "currency_code": "USD",
    }

    resp = requests.get(endpoint, params=params, auth=auth, timeout=20)
    data = resp.json()
    meta = data.get("meta", {})
    code = meta.get("code", resp.status_code)

    if code == 401:
        msg = meta.get("description") or meta.get("message") or resp.text
        raise RuntimeError(
            f"BrickLink 401 Unauthorized: {msg}\n"
            "Tip: If your home public IP changed, update it at "
            "https://www.bricklink.com/v2/api/register_consumer.page"
        )
    if code == 404:
        return None, 0
    if code != 200:
        raise RuntimeError(f"BrickLink API error {code}: {meta}")

    payload = data.get("data") or {}
    total_qty = int(payload.get("total_quantity") or 0)
    # Prefer quantity-weighted average sold price; fallback to simple avg_price
    raw_price = payload.get("qty_avg_price") or payload.get("avg_price")
    try:
        price = round(float(raw_price), 2) if raw_price is not None else 0.0
    except (TypeError, ValueError):
        price = 0.0

    if price <= 0 or total_qty == 0:
        return None, 0
    return price, total_qty


def fetch_dual_bricklink_prices(
    auth: OAuth1, set_no: str, delay: float
) -> tuple[float | None, float | None]:
    new_price, _ = fetch_bricklink_price(auth, set_no, "N", "sold")
    time.sleep(delay)
    if new_price is None:
        # Fallback to current stock average if no sales in last 6 months
        new_price, _ = fetch_bricklink_price(auth, set_no, "N", "stock")
        time.sleep(delay)

    used_price, _ = fetch_bricklink_price(auth, set_no, "U", "sold")
    time.sleep(delay)
    if used_price is None:
        used_price, _ = fetch_bricklink_price(auth, set_no, "U", "stock")
        time.sleep(delay)

    return new_price, used_price


def fetch_lego_sets(supabase_url: str, headers: dict[str, str], only_set: str | None) -> list[dict[str, Any]]:
    params = {"select": "id,set_number,name,condition,market_price_new,market_price_used"}
    if only_set:
        params["set_number"] = f"eq.{only_set.strip()}"

    resp = requests.get(f"{supabase_url}/rest/v1/lego_sets", headers=headers, params=params, timeout=20)
    if resp.status_code != 200:
        raise RuntimeError(f"Failed to query lego_sets (HTTP {resp.status_code}): {resp.text}")
    return resp.json()


def update_set_prices(
    supabase_url: str,
    headers: dict[str, str],
    row_id: str,
    condition: str,
    new_price: float | None,
    used_price: float | None,
) -> None:
    today = dt.date.today().isoformat()
    prefers_new = condition in ("Sealed (MISB)", "Wishlist")
    effective_price = (new_price or used_price) if prefers_new else (used_price or new_price)

    patch: dict[str, Any] = {
        "market_price_new": new_price,
        "market_price_used": used_price,
        "market_price": effective_price,
        "market_price_updated_at": today,
    }
    resp = requests.patch(
        f"{supabase_url}/rest/v1/lego_sets",
        headers=headers,
        params={"id": f"eq.{row_id}"},
        json=patch,
        timeout=20,
    )
    if resp.status_code not in (200, 204):
        raise RuntimeError(f"Failed to update {row_id} (HTTP {resp.status_code}): {resp.text}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync BrickLink New & Used prices into Supabase.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch prices without writing to Supabase")
    parser.add_argument("--set", dest="only_set", help="Sync only a single set number (e.g., 10316)")
    parser.add_argument("--delay", type=float, default=0.35, help="Delay in seconds between BrickLink calls")
    args = parser.parse_args()

    load_env()
    bl_auth = get_bricklink_auth()
    supabase_url, sb_headers = get_supabase_headers()

    rows = fetch_lego_sets(supabase_url, sb_headers, args.only_set)
    if not rows:
        print("No matching sets found in Supabase.")
        return

    # Deduplicate BrickLink lookups by set_number
    unique_set_numbers = sorted({r["set_number"] for r in rows if r.get("set_number")})
    print(f"Found {len(rows)} row(s) across {len(unique_set_numbers)} unique LEGO set(s).")
    if args.dry_run:
        print("[DRY RUN] No changes will be written to Supabase.\n")

    price_cache: dict[str, tuple[float | None, float | None]] = {}
    for idx, set_no in enumerate(unique_set_numbers, start=1):
        try:
            new_p, used_p = fetch_dual_bricklink_prices(bl_auth, set_no, args.delay)
            price_cache[set_no] = (new_p, used_p)
            new_str = f"${new_p:,.2f}" if new_p is not None else "N/A"
            used_str = f"${used_p:,.2f}" if used_p is not None else "N/A"
            print(f"[{idx}/{len(unique_set_numbers)}] #{set_no:<8} -> New: {new_str:<10} | Used: {used_str}")
        except Exception as exc:
            print(f"[{idx}/{len(unique_set_numbers)}] #{set_no:<8} -> ERROR: {exc}")
            if "401 Unauthorized" in str(exc):
                sys.exit(1)

    if args.dry_run:
        print("\nDry run complete.")
        return

    updated_count = 0
    for r in rows:
        set_no = r.get("set_number")
        if set_no not in price_cache:
            continue
        new_p, used_p = price_cache[set_no]
        if new_p is None and used_p is None:
            continue
        update_set_prices(supabase_url, sb_headers, r["id"], r["condition"], new_p, used_p)
        updated_count += 1

    print(f"\nDone! Updated {updated_count} row(s) in Supabase with latest BrickLink New & Used prices.")


if __name__ == "__main__":
    main()
