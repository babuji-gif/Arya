# NEXUS STUDY — Cloudflare Pages Deployment Guide

## Option 1: Direct Upload (Cloudflare Dashboard)
1. Download/extract `nexus-study-cloudflare.zip` (or upload the `cloudflare-deploy/` folder directly).
2. Open **Cloudflare Dashboard** → **Workers & Pages** → **nexusstudyy** → **Create deployment** (or **Upload assets**).
3. Upload the folder/zip containing `_worker.js`, `index.html`, `nexus-study-icon.png`, and `assets/`.
4. Click **Deploy site**.

## Option 2: Wrangler CLI / Git Integration
- `wrangler.toml` is configured with `pages_build_output_dir = "cloudflare-deploy"`.
- Run: `npx wrangler pages deploy cloudflare-deploy`
- Or in Cloudflare Pages Git settings, set **Build output directory** to `cloudflare-deploy` (leave Build command blank).

## Variables & Secrets (Cloudflare Pages → Settings → Variables and secrets)
- `ARYAVIDYA_ORIGIN` — Defaults to `https://stream.aryavidya.cc`
- `GATE_SECRET` (or `VERIFY_SECRET`) — Signing secret for 24h access & human verification cookies
- `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` — **Dono keys set hone par hi** **NEXUS STUDY SECURITY VERIFICATION** (human check) dikhega; khali chhodne par kisi ko human check nahi dikhega
- `VPLINK_KEY` (or `VPLINK_API_KEY`) — Your VPLink API key (`https://vplink.in/api`)
- `AROLINK_KEY` (or `AROLINK_API_KEY`) — Your AroLink API key (`https://arolinks.com/api`)
- `SHORTENER_PROVIDER` — `arolink` ya `vplink` (jab dono keys set hon)

## Site Protection (`elitestudys.xyz`)
- Domain lock: sirf `elitestudys.xyz` / `www.elitestudys.xyz` (aur `localhost`) allowed. Baaki hosts 308 redirect hote hain `https://elitestudys.xyz` par.
- `pages.dev` par testing ke liye Cloudflare variable `DISABLE_DOMAIN_LOCK = 1` set karein (server aur client dono redirect disable ho jayenge).
