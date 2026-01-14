from fastapi import FastAPI, Request
from fastapi.responses import RedirectResponse, JSONResponse
import hashlib
import httpx
import os
import urllib.parse
from dotenv import load_dotenv
from fastapi.responses import RedirectResponse, JSONResponse, HTMLResponse
import os, hashlib, urllib.parse, httpx
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

PAYNOW_ID = os.getenv("PAYNOW_ID", "22072")
PAYNOW_KEY = os.getenv("PAYNOW_KEY", "32c0006e-2aa3-4891-83d9-c72ecbe8898a")
AUTH_EMAIL = os.getenv("PAYNOW_EMAIL", "info@territechnologies.com")
RETURN_URL = os.getenv("PAYNOW_RETURN_URL", "https://ridgemarathon.territechnologies.net/success")
RESULT_URL = os.getenv("PAYNOW_RESULT_URL", "https://ridgemarathon.territechnologies.net/success")
PAYNOW_URL = os.getenv("PAYNOW_URL", "https://www.paynow.co.zw/interface/initiatetransaction")

def create_hash(fields: dict) -> str:
    keys = sorted(fields.keys())
    to_hash = "".join(str(fields[k]) for k in keys) + PAYNOW_KEY
    return hashlib.sha512(to_hash.encode()).hexdigest().upper()

def normalize_redirect_url(raw_url: str) -> str:
    # Decode once, ensure absolute https:// URL (never /paynow/https%3A//...)
    url = urllib.parse.unquote(raw_url).strip()
    if url.startswith("http%3A") or url.startswith("https%3A"):
        url = urllib.parse.unquote(url)
    if not (url.startswith("http://") or url.startswith("https://")):
        if url.startswith("www."):
            url = "https://" + url
        elif url.startswith("/Payment"):
            url = "https://www.paynow.co.zw" + url
        else:
            url = "https://" + url.lstrip("/")
    return url

@app.get("/paynow/create")
async def create_payment(amount: float, email: str, reference: str):
    # Build payload exactly as Paynow expects
    payload = {
        "id": PAYNOW_ID,
        "reference": reference,
        "amount": f"{amount:.2f}",
        "additionalinfo": "The Ridge Marathon Payment",
        "returnurl": RETURN_URL,
        "resulturl": RESULT_URL,
        "authemail": AUTH_EMAIL,   # your merchant login email
        "status": "Message",       # placeholder included in signature
    }
    payload["hash"] = create_hash(payload)

    # Strict x-www-form-urlencoded in alphabetical field order
    form_fields = [
        ("additionalinfo", payload["additionalinfo"]),
        ("amount",        payload["amount"]),
        ("authemail",     payload["authemail"]),
        ("id",            payload["id"]),
        ("reference",     payload["reference"]),
        ("resulturl",     payload["resulturl"]),
        ("returnurl",     payload["returnurl"]),
        ("status",        payload["status"]),
        ("hash",          payload["hash"]),
    ]
    form_data = urllib.parse.urlencode(form_fields, quote_via=urllib.parse.quote)

    async with httpx.AsyncClient() as client:
        resp = await client.post(
            PAYNOW_URL,
            content=form_data,  # send raw form text (NOT multipart)
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "text/plain",
            },
        )

    txt = resp.text.strip()
    print("🧾 Paynow Raw:", txt)
    parts = dict(p.split("=", 1) for p in txt.split("&") if "=" in p)

    if parts.get("status") == "Ok" and "browserurl" in parts:
        target = normalize_redirect_url(parts["browserurl"])
        print("🌍 Redirecting to:", target)
        # Force absolute external redirect AND provide HTML/JS fallback (belt & braces)
        html = f'''<!doctype html>
<html><head>
<meta http-equiv="refresh" content="0;url={target}">
<script>location.replace({target!r});</script>
</head><body>
Redirecting to Paynow… <a href="{target}">Click here if not redirected</a>.
</body></html>'''
        return HTMLResponse(content=html, status_code=302, headers={"Location": target})

    # Error path
    return JSONResponse(
        {"error": parts.get("error", "Payment initiation failed"), "raw": txt},
        status_code=400,
    )


@app.get("/payment-return")
async def payment_return(request: Request):
    return JSONResponse({"ok": True, "query": dict(request.query_params)})


@app.get("/")
async def home():
    return {"message": "Paynow API running"}
