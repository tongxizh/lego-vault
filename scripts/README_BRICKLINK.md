# BrickLink Automatic Price Sync Setup Guide (Free, $0)

Sync official **BrickLink 6-month average sold prices** (both **New / Sealed** and **Used / Built**, in USD) directly into your BrickVault Supabase database using Python.

## Step 1: Apply for Free BrickLink API Credentials (2 minutes)

1. Sign in to your [BrickLink](https://www.bricklink.com/) account.
2. Open the BrickLink API registration page:
   - [https://www.bricklink.com/v2/api/register_consumer.page](https://www.bricklink.com/v2/api/register_consumer.page)
3. Click **Register** to generate your **Consumer Key** and **Consumer Secret**.
4. Next, add an **Access Token** on the same page:
   - Check your home computer's public IPv4 address at [https://api.ipify.org](https://api.ipify.org).
   - Enter that IP into **IP Address** and `255.255.255.255` into **IP Mask**.
   - Click **Add** to get your **Token Value** and **Token Secret**.

## Step 2: Add Keys to Your Local `.env.local` (Never Committed to GitHub)

Append these lines to your local `.env.local` file in the project root:

```env
# Your BrickVault Supabase login (used to authenticate through RLS)
SUPABASE_EMAIL=your-email@example.com
SUPABASE_PASSWORD=your-password

# BrickLink OAuth 1.0 API credentials (from Step 1)
BRICKLINK_CONSUMER_KEY=
BRICKLINK_CONSUMER_SECRET=
BRICKLINK_TOKEN_VALUE=
BRICKLINK_TOKEN_SECRET=
```

## Step 3: Run the Python Sync Script

```bash
pip install -r scripts/requirements.txt

# 1. Preview prices without writing to Supabase
python scripts/sync_bricklink_prices.py --dry-run

# 2. Test on a single set
python scripts/sync_bricklink_prices.py --set 10316

# 3. Sync your entire LEGO vault!
python scripts/sync_bricklink_prices.py
```

Refresh BrickVault on your phone or computer — every **Sealed (MISB)** set automatically uses the latest **BrickLink New** average, and every **Built / In Progress / Disassembled** set automatically uses the latest **BrickLink Used** average!
