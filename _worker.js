// src/nxProxy.ts — NEXUS STUDY AryaVidya Upstream & Anti-Block Proxy
var DEFAULT_ARYAVIDYA_ORIGIN = "https://stream.aryavidya.cc";
var NX_XOR_KEY = "fgsbhv235793853rifjb";
var NX_CORS_PDF_PREFIX = "https://cors.testfile.eu.org/";
var BRAND_NAME = "NEXUS STUDY";
var TELEGRAM_URL = "https://t.me/Nexus_Study";
var LOCAL_ICON_PATH = "/nexus-study-icon.png";

var NX_USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
];

function getAryaOrigin(env) {
  const raw = env && env.ARYAVIDYA_ORIGIN && String(env.ARYAVIDYA_ORIGIN).trim();
  return (raw || DEFAULT_ARYAVIDYA_ORIGIN).replace(/\/+$/, "");
}

function getAryaOrigins(env) {
  const primary = getAryaOrigin(env);
  const fallback = env && env.ARYAVIDYA_FALLBACK_ORIGIN && String(env.ARYAVIDYA_FALLBACK_ORIGIN).trim().replace(/\/+$/, "");
  return fallback && fallback !== primary ? [primary, fallback] : [primary];
}

function pickUserAgent(seed) {
  let hash = 0;
  const s = String(seed || "");
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return NX_USER_AGENTS[hash % NX_USER_AGENTS.length];
}

function makeRandomUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "c69a939b-2f99-4273-9599-309880d6229d";
}

function encodeNxMetaData(apiPath) {
  const normalized = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  let xored = "";
  for (let i = 0; i < normalized.length; i++) {
    xored += String.fromCharCode(
      normalized.charCodeAt(i) ^ NX_XOR_KEY.charCodeAt(i % NX_XOR_KEY.length)
    );
  }
  const bytes = new Uint8Array(xored.length);
  for (let i = 0; i < xored.length; i++) {
    bytes[i] = xored.charCodeAt(i) & 255;
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function wrapCorsPdfUrl(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith(NX_CORS_PDF_PREFIX)) return trimmed;
  if (/^https?:\/\/static\.pw\.live\//i.test(trimmed)) {
    const withoutProto = trimmed.replace(/^https?:\/\//i, "");
    return `${NX_CORS_PDF_PREFIX}${withoutProto}`;
  }
  return trimmed;
}

function buildMediaUrl(media) {
  if (!media) return "";
  if (typeof media === "string") return media.trim();
  if (media.url && typeof media.url === "string" && media.url.trim()) return media.url.trim();
  if (media.fileUrl && typeof media.fileUrl === "string" && media.fileUrl.trim()) return media.fileUrl.trim();
  const base = (media.baseUrl || "").trim();
  const key = (media.key || "").trim();
  if (!key) {
    return base && /\.(png|jpe?g|webp|gif|svg|pdf)(\?.*)?$/i.test(base) ? base : "";
  }
  if (/^https?:\/\//i.test(key)) return key;
  if (!base) return key;
  if (base.endsWith("/") && key.startsWith("/")) return base + key.slice(1);
  if (base.endsWith("/") || key.startsWith("/")) return base + key;
  return `${base}/${key}`;
}

function solvePwSecChkFromHtml(html) {
  if (!html.includes("pw_chk_") && !html.includes("_pw_sec_chk")) return "";
  const spanMap = new Map();
  const spanRegex = /<span\s+id=['"](s_[0-9a-f]+)['"](?:\s+data-[0-9a-f]+=['"]([^'"]*)['"])?[^>]*>([^<]*)<\/span>/gi;
  let match;
  while ((match = spanRegex.exec(html)) !== null) {
    const id = match[1];
    const attrVal = match[2] ?? "";
    const innerVal = match[3] ?? "";
    spanMap.set(id, attrVal || innerVal);
  }
  const parts = [];
  const callRegex = /document\.getElementById\(['"](s_[0-9a-f]+)['"]\)/g;
  while ((match = callRegex.exec(html)) !== null) {
    parts.push(spanMap.get(match[1]) || "");
  }
  return parts.join("");
}

function rewritePlayerHtml(html, origin) {
  const baseOrigin = origin || DEFAULT_ARYAVIDYA_ORIGIN;
  let out = html
    .replace(/AryaVidya/gi, BRAND_NAME)
    .replace(/StudyRays/gi, BRAND_NAME)
    .replace(/StudyPanda/gi, BRAND_NAME)
    .replace(/GB STUDY/gi, BRAND_NAME)
    .replace(/https?:\/\/t\.me\/(?!Nexus_Study\b|Nexus_0wner\b)[A-Za-z0-9_+]+/gi, TELEGRAM_URL);
  const readyBridge = `<base href="${baseOrigin}/"><script>(function(){function notify(){try{if(window.parent&&window.parent!==window){window.parent.postMessage({type:"nexus-player-ready"},"*");}}catch(e){}}if(document.readyState==="complete"||document.readyState==="interactive"){setTimeout(notify,250);}else{document.addEventListener("DOMContentLoaded",function(){setTimeout(notify,250);});}window.addEventListener("load",notify);})();</script>`;
  if (out.includes("<head>")) {
    out = out.replace("<head>", `<head>${readyBridge}`);
  } else if (out.includes("<head ")) {
    out = out.replace(/<head[^>]*>/i, (tag) => `${tag}${readyBridge}`);
  } else {
    out = readyBridge + out;
  }
  return out;
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function rewriteBrandContent(text) {
  return text
    .replace(/if\s*\(\s*window\.top\s*!==\s*window\.self\s*\)/g, "if (false)")
    .replace(/https?:\/\/studypanda\.live\/icon-192x192\.png/gi, LOCAL_ICON_PATH)
    .replace(/https?:\/\/streampw\.studypanda\.live\/icon-192x192\.png/gi, LOCAL_ICON_PATH)
    .replace(/(["'`(])\/icon-192x192\.png/gi, `$1${LOCAL_ICON_PATH}`)
    .replace(/(["'`(])\/gb-study-icon\.png/gi, `$1${LOCAL_ICON_PATH}`)
    .replace(/https?:\/\/t\.me\/\+cksVWUi0uOs1YjJl/gi, TELEGRAM_URL)
    .replace(/https?:\/\/t\.me\/\+[A-Za-z0-9_-]+/g, TELEGRAM_URL)
    .replace(/https?:\/\/t\.me\/GBFreestudy/gi, TELEGRAM_URL)
    .replace(/("tg_channel"\s*:\s*)"[^"]*"/g, `$1"${TELEGRAM_URL}"`)
    .replace(/(\\"tg_channel\\"\s*:\s*\\")[^"\\]*(\\")/g, `$1${TELEGRAM_URL}$2`)
    .replace(/("tgChannel"\s*:\s*)"[^"]*"/g, `$1"${TELEGRAM_URL}"`)
    .replace(/(\\"tgChannel\\"\s*:\s*\\")[^"\\]*(\\")/g, `$1${TELEGRAM_URL}$2`)
    .replace(/AryaVidya/gi, BRAND_NAME)
    .replace(/StudyPanda/g, BRAND_NAME)
    .replace(/Study Panda/g, BRAND_NAME)
    .replace(/STUDYPANDA/g, BRAND_NAME)
    .replace(/GB STUDY/gi, BRAND_NAME);
}

function rewriteJsonValue(data) {
  if (Array.isArray(data)) {
    return data.map(rewriteJsonValue);
  }
  if (data && typeof data === "object") {
    const obj = data;
    const updated = {};
    for (const [key, value] of Object.entries(obj)) {
      if (key === "webName" || key === "sidebarTitle") {
        updated[key] = BRAND_NAME;
      } else if (key === "sidebarLogoUrl") {
        updated[key] = LOCAL_ICON_PATH;
      } else if (key === "tg_channel" || key === "tgChannel") {
        updated[key] = TELEGRAM_URL;
      } else if (typeof value === "string") {
        updated[key] = rewriteBrandContent(value);
      } else {
        updated[key] = rewriteJsonValue(value);
      }
    }
    return updated;
  }
  if (typeof data === "string") {
    return rewriteBrandContent(data);
  }
  return data;
}

// --- ANTI-IP-BLOCK ENGINE: Cache + Edge Cache + Singleflight + Concurrency Queue + Pacing + Backoff ---
var NX_MEM_CACHE_MAX = 400;
var nxMemCache = new Map();
var nxInFlight = new Map();
var nxPlayCookieCache = { cookie: "", expiresAt: 0 };
var nxRateCooldownUntil = 0;

var NX_MAX_CONCURRENT = 2;
var NX_MIN_SPACING_MS = 130;
var nxActiveFetches = 0;
var nxLastDispatchAt = 0;
var nxQueue = [];

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pumpNxQueue() {
  if (nxActiveFetches >= NX_MAX_CONCURRENT || nxQueue.length === 0) return;
  const now = Date.now();
  const wait = Math.max(0, nxLastDispatchAt + NX_MIN_SPACING_MS - now);
  if (wait > 0) {
    setTimeout(pumpNxQueue, wait);
    return;
  }
  const job = nxQueue.shift();
  if (!job) return;
  nxActiveFetches += 1;
  nxLastDispatchAt = Date.now();
  Promise.resolve()
    .then(job.fn)
    .then(job.resolve, job.reject)
    .finally(() => {
      nxActiveFetches = Math.max(0, nxActiveFetches - 1);
      pumpNxQueue();
    });
  if (nxActiveFetches < NX_MAX_CONCURRENT && nxQueue.length > 0) {
    setTimeout(pumpNxQueue, NX_MIN_SPACING_MS);
  }
}

function enqueueUpstream(fn) {
  return new Promise((resolve, reject) => {
    nxQueue.push({ fn, resolve, reject });
    pumpNxQueue();
  });
}

function getMemCache(key) {
  const entry = nxMemCache.get(key);
  if (!entry) return null;
  const now = Date.now();
  if (now <= entry.expiresAt) {
    return { fresh: true, entry };
  }
  if (now <= entry.staleUntil) {
    return { fresh: false, entry };
  }
  nxMemCache.delete(key);
  return null;
}

function setMemCache(key, data, status, ttlMs, staleMs) {
  if (nxMemCache.size >= NX_MEM_CACHE_MAX) {
    const oldestKey = nxMemCache.keys().next().value;
    if (oldestKey) nxMemCache.delete(oldestKey);
  }
  const now = Date.now();
  nxMemCache.set(key, {
    data,
    status,
    expiresAt: now + ttlMs,
    staleUntil: now + staleMs
  });
}

function getEdgeCache() {
  try {
    if (typeof caches !== "undefined" && caches && caches.default) {
      return caches.default;
    }
  } catch {
  }
  return null;
}

function buildEdgeCacheReq(cacheKey) {
  return new Request(`https://nx-edge-cache.internal/${encodeURIComponent(cacheKey)}`, {
    method: "GET"
  });
}

async function readEdgeCache(cacheKey) {
  const cache = getEdgeCache();
  if (!cache) return null;
  try {
    const hit = await cache.match(buildEdgeCacheReq(cacheKey));
    if (!hit) return null;
    const json = await hit.json();
    return { data: json, status: hit.status || 200 };
  } catch {
    return null;
  }
}

function writeEdgeCache(cacheKey, data, ttlSeconds, ctx) {
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    const res = new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${ttlSeconds}`
      }
    });
    const p = cache.put(buildEdgeCacheReq(cacheKey), res).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(p);
    }
  } catch {
  }
}

function isCloudflareBlockHtml(status, text) {
  if (status !== 403 && status !== 429 && status !== 503) return false;
  const lower = (text || "").toLowerCase();
  return (
    lower.includes("attention required") ||
    lower.includes("cf-error-details") ||
    lower.includes("just a moment") ||
    lower.includes("enable cookies") ||
    lower.includes("rate limit")
  );
}

function buildAryaHeaders(origin, extraHeaders = {}, clientIp = "") {
  const ua = pickUserAgent(clientIp || Date.now());
  const headers = {
    "User-Agent": ua,
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9,en-IN;q=0.8",
    Referer: `${origin}/`,
    Origin: origin,
    ...extraHeaders
  };
  if (clientIp && !headers["X-Forwarded-For"]) {
    headers["X-Forwarded-For"] = clientIp;
  }
  return headers;
}

async function fetchJsonCached(opts) {
  const {
    cacheKey,
    pathAndQuery,
    extraHeaders = {},
    timeoutMs = 15e3,
    ttlMs = 900e3,
    staleMs = 3600e3,
    env,
    ctx,
    clientIp = ""
  } = opts;

  const memHit = cacheKey ? getMemCache(cacheKey) : null;
  if (memHit && memHit.fresh) {
    return { ok: true, status: memHit.entry.status, data: memHit.entry.data, fromCache: true };
  }

  if (cacheKey) {
    const edgeHit = await readEdgeCache(cacheKey);
    if (edgeHit) {
      setMemCache(cacheKey, edgeHit.data, edgeHit.status, ttlMs, staleMs);
      return { ok: true, status: edgeHit.status, data: edgeHit.data, fromCache: true };
    }
  }

  if (Date.now() < nxRateCooldownUntil) {
    if (memHit) {
      return { ok: true, status: memHit.entry.status, data: memHit.entry.data, fromCache: true, stale: true };
    }
    return {
      ok: false,
      blocked: true,
      status: 502,
      data: { success: false, message: "AryaVidya blocked this server IP (Cloudflare 403/429). Please retry shortly or deploy on Cloudflare Pages." }
    };
  }

  const flightKey = cacheKey || pathAndQuery;
  if (nxInFlight.has(flightKey)) {
    return await nxInFlight.get(flightKey);
  }

  const runPromise = (async () => {
    const origins = getAryaOrigins(env);
    let lastError = "Upstream request failed";
    let lastStatus = 502;
    let wasBlocked = false;

    for (const origin of origins) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) {
          await sleepMs(900 * attempt);
        }
        try {
          const result = await enqueueUpstream(async () => {
            const res = await fetch(`${origin}${pathAndQuery}`, {
              method: "GET",
              signal: AbortSignal.timeout(timeoutMs),
              headers: buildAryaHeaders(origin, extraHeaders, clientIp)
            });
            const text = await res.text();
            return { status: res.status, text, retryAfter: res.headers.get("retry-after") };
          });

          lastStatus = result.status;

          if (isCloudflareBlockHtml(result.status, result.text)) {
            wasBlocked = true;
            if (result.status === 429) {
              const ra = Number(result.retryAfter || "0");
              nxRateCooldownUntil = Date.now() + Math.min(30e3, Math.max(5e3, (ra || 8) * 1e3));
              if (attempt === 0) continue;
            } else {
              nxRateCooldownUntil = Date.now() + 20e3;
            }
            lastError = "AryaVidya blocked this server IP (Cloudflare 403/429). Please retry shortly or deploy on Cloudflare Pages.";
            break;
          }

          if (!result.text.trim()) {
            lastError = `Empty response (${result.status})`;
            continue;
          }

          let parsed = null;
          try {
            parsed = JSON.parse(result.text);
          } catch {
            if (result.status >= 400) {
              lastError = `Upstream HTTP ${result.status}`;
              continue;
            }
          }

          if (result.status === 429 || (result.status >= 500 && attempt === 0)) {
            lastError = `Upstream HTTP ${result.status}`;
            continue;
          }

          if (parsed !== null) {
            const rewritten = rewriteJsonValue(parsed);
            if (result.status >= 200 && result.status < 300 && cacheKey) {
              setMemCache(cacheKey, rewritten, result.status, ttlMs, staleMs);
              writeEdgeCache(cacheKey, rewritten, Math.max(60, Math.floor(ttlMs / 1000)), ctx);
            }
            return { ok: result.status < 400, status: result.status, data: rewritten };
          }

          return { ok: result.status < 400, status: result.status, rawText: result.text };
        } catch (err) {
          lastError = err instanceof Error ? err.message : "Upstream fetch error";
        }
      }
    }

    if (memHit) {
      return { ok: true, status: memHit.entry.status, data: memHit.entry.data, fromCache: true, stale: true };
    }
    return {
      ok: false,
      blocked: wasBlocked,
      status: lastStatus >= 400 ? lastStatus : 502,
      data: { success: false, message: lastError }
    };
  })().finally(() => {
    nxInFlight.delete(flightKey);
  });

  nxInFlight.set(flightKey, runPromise);
  return await runPromise;
}

async function fetchArshyaJson(apiPath, opts = {}) {
  const normalized = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  const meta = encodeNxMetaData(normalized);
  const ttlMs = opts.ttlMs ?? 900e3;
  return await fetchJsonCached({
    cacheKey: `arshya:${normalized}`,
    pathAndQuery: `/arshya/index.php?type=contents&metaData=${encodeURIComponent(meta)}`,
    extraHeaders: {
      "client-type": "WEB",
      "client-version": "300",
      "content-type": "application/json",
      randomid: makeRandomUuid()
    },
    timeoutMs: opts.timeoutMs ?? 15e3,
    ttlMs,
    staleMs: opts.staleMs ?? 3600e3,
    env: opts.env,
    ctx: opts.ctx,
    clientIp: opts.clientIp || ""
  });
}

function unwrapV3LectureItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    if (item && item.data && typeof item.data === "object" && !item.videoDetails) {
      return { ...item.data, _id: item._id || item.data._id };
    }
    return item;
  });
}

function normalizeBatchItem(item) {
  if (!item || typeof item !== "object") return item;
  const id = item.batchId || item._id || item.id || "";
  const name = item.batchName || item.name || item.title || "";
  const img = item.batchImage || buildMediaUrl(item.previewImage) || buildMediaUrl(item.image) || "";
  const rawPrice = item.batchPrice ?? item.fee?.total ?? item.fee?.amount ?? item.price ?? 0;
  const price = typeof rawPrice === "number" ? rawPrice : Number(rawPrice) || 0;
  return {
    ...item,
    _id: item._id || id,
    batchId: id,
    batchName: name,
    name: item.name || name,
    batchImage: img,
    batchPrice: price,
    batchStatus: item.batchStatus !== undefined ? item.batchStatus : item.status !== false,
    language: item.language || item.lang || "",
    byName: item.byName || item.class || "",
    startDate: item.startDate || item.start_date || "",
    endDate: item.endDate || item.end_date || ""
  };
}

function normalizeBatchListResponse(payload, page) {
  const list = Array.isArray(payload?.data) ? payload.data.map(normalizeBatchItem) : [];
  const totalCount = Number(payload?.paginate?.totalCount || payload?.totalCount || 0);
  const limit = Number(payload?.paginate?.limit || list.length || 20);
  const totalPages =
    Number(payload?.totalPages) ||
    (totalCount > 0 && limit > 0 ? Math.ceil(totalCount / limit) : list.length >= 10 ? page + 1 : page);
  return {
    success: true,
    data: list,
    currentPage: Number(payload?.currentPage || page),
    totalPages
  };
}

function matchesBatchQuery(item, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return true;
  const name = String(item?.batchName || item?.name || item?.title || "").toLowerCase();
  if (name.includes(q)) return true;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return false;
  return tokens.every((tok) => name.includes(tok));
}

async function fetchAryaBatchesPage(page, env, ctx, clientIp) {
  const candidates = [
    `/v3/batches/all-batches?page=${page}&tag=all`,
    `/v3/batches/all-batches?page=${page}`,
    `/v3/batches/all-batches?page=${page}&filter=false`,
    `/batch-service/v1/batches?page=${page}`,
    `/v3/batches?page=${page}&limit=20`
  ];
  let lastFail = null;
  for (const path of candidates) {
    const res = await fetchArshyaJson(path, { env, ctx, clientIp, ttlMs: 900e3 });
    if (res.blocked) {
      return { ok: false, blocked: true, status: 502, data: res.data };
    }
    if (res.ok && res.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
      return { ok: true, ...normalizeBatchListResponse(res.data, page) };
    }
    if (!res.ok) {
      lastFail = res;
    }
  }
  if (lastFail) {
    return { ok: false, status: lastFail.status || 502, data: lastFail.data };
  }
  return { ok: true, success: true, data: [], currentPage: page, totalPages: page };
}

async function fetchAryaSearchBatches(name, page, env, ctx, clientIp) {
  const q = (name || "").trim();
  if (!q) {
    return await fetchAryaBatchesPage(page, env, ctx, clientIp);
  }
  const enc = encodeURIComponent(q);
  const res = await fetchArshyaJson(`/v3/batches/all-batches?page=${page}&name=${enc}`, {
    env,
    ctx,
    clientIp,
    ttlMs: 900e3
  });
  if (res.blocked || !res.ok) {
    return { ok: false, blocked: Boolean(res.blocked), status: 502, data: res.data };
  }
  if (res.ok && res.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
    const normalized = res.data.data.map(normalizeBatchItem);
    const matched = normalized.filter((b) => matchesBatchQuery(b, q));
    if (matched.length > 0) {
      return {
        ok: true,
        success: true,
        data: matched,
        currentPage: page,
        totalPages: res.data.totalPages || (matched.length >= 10 ? page + 1 : page)
      };
    }
  }

  // Fallback: check cached page 1 of all-batches and match locally
  const pageRes = await fetchAryaBatchesPage(1, env, ctx, clientIp);
  if (!pageRes.ok) {
    return pageRes;
  }
  const collected = [];
  const seen = new Set();
  for (const item of pageRes.data || []) {
    const id = item.batchId || item._id;
    if (id && !seen.has(id) && matchesBatchQuery(item, q)) {
      seen.add(id);
      collected.push(item);
    }
  }
  return {
    ok: true,
    success: true,
    data: collected,
    currentPage: page,
    totalPages: 1
  };
}

async function handleAryaPlayRequest(playSearch, env, clientIp) {
  const origin = getAryaOrigin(env);
  const target = `${origin}/play.php${playSearch.startsWith("?") ? playSearch : playSearch ? `?${playSearch}` : ""}`;
  const ua = pickUserAgent(clientIp || Date.now());
  const now = Date.now();
  const cachedCookie = nxPlayCookieCache.expiresAt > now ? nxPlayCookieCache.cookie : "";

  try {
    const step1 = await enqueueUpstream(() =>
      fetch(target, {
        method: "GET",
        signal: AbortSignal.timeout(14e3),
        headers: {
          "User-Agent": ua,
          Referer: `${origin}/`,
          Origin: origin,
          ...(cachedCookie ? { Cookie: cachedCookie } : {}),
          ...(clientIp ? { "X-Forwarded-For": clientIp } : {})
        }
      })
    );
    const html1 = await step1.text();
    if (isCloudflareBlockHtml(step1.status, html1)) {
      nxRateCooldownUntil = Date.now() + 15e3;
      return new Response(
        `<!doctype html><html><body style="background:#020617;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,sans-serif;text-align:center;padding:24px;"><div><h3 style="color:#f87171;">Player temporarily rate-limited</h3><p style="color:#94a3b8;font-size:14px;">Please wait a few seconds and retry.</p></div></body></html>`,
        { status: 502, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    const solvedChk = solvePwSecChkFromHtml(html1);
    if (!solvedChk) {
      return new Response(rewritePlayerHtml(html1, origin), {
        status: step1.status,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    }

    const rawSetCookie = step1.headers.get("set-cookie") || "";
    const phpSess = rawSetCookie.split(";")[0]?.trim() || "";
    const cookieStr = [phpSess, `_pw_sec_chk=${solvedChk}`].filter(Boolean).join("; ");
    nxPlayCookieCache = { cookie: cookieStr, expiresAt: Date.now() + 5 * 60e3 };

    const step2 = await enqueueUpstream(() =>
      fetch(target, {
        method: "GET",
        signal: AbortSignal.timeout(14e3),
        headers: {
          "User-Agent": ua,
          Referer: `${origin}/`,
          Origin: origin,
          Cookie: cookieStr,
          ...(clientIp ? { "X-Forwarded-For": clientIp } : {})
        }
      })
    );
    const html2 = await step2.text();
    return new Response(rewritePlayerHtml(html2, origin), {
      status: step2.status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unable to load player";
    return new Response(
      `<!doctype html><html><body style="background:#020617;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,sans-serif;text-align:center;padding:24px;"><div><h3 style="color:#f87171;">Player temporarily unavailable</h3><p style="color:#94a3b8;font-size:14px;">${escapeHtml(msg)}</p></div></body></html>`,
      { status: 502, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}

async function handleNxProxyRequest(incomingUrl, env, ctx, clientIp) {
  const path = incomingUrl.pathname;
  if (path === "/api/nx/arshya") {
    const apiPath = incomingUrl.searchParams.get("path") || "";
    if (!apiPath) {
      return jsonResponse({ success: false, message: "Missing path parameter" }, 400);
    }
    const res = await fetchArshyaJson(apiPath, { env, ctx, clientIp });
    if (res.data !== undefined) {
      return jsonResponse(res.data, res.status);
    }
    return new Response(res.rawText || "", {
      status: res.status,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
  if (path === "/api/nx/dpp") {
    const testId = incomingUrl.searchParams.get("test_id") || "";
    if (!testId) {
      return jsonResponse({ success: false, message: "Missing test_id" }, 400);
    }
    const res = await fetchJsonCached({
      cacheKey: `dpp:${testId}`,
      pathAndQuery: `/api/dpp.php?test_id=${encodeURIComponent(testId)}`,
      timeoutMs: 22e3,
      ttlMs: 900e3,
      env,
      ctx,
      clientIp
    });
    return jsonResponse(res.data ?? { success: false, message: "Empty DPP response" }, res.status);
  }
  if (path === "/api/nx/test") {
    const batchId = incomingUrl.searchParams.get("batchId") || "";
    const testId = incomingUrl.searchParams.get("testId") || "";
    if (!testId) {
      return jsonResponse({ success: false, message: "Missing testId" }, 400);
    }
    const res = await fetchJsonCached({
      cacheKey: `test:${batchId}:${testId}`,
      pathAndQuery: `/api/test.php?batchId=${encodeURIComponent(batchId)}&testId=${encodeURIComponent(testId)}`,
      timeoutMs: 22e3,
      ttlMs: 900e3,
      env,
      ctx,
      clientIp
    });
    return jsonResponse(res.data ?? { success: false, message: "Empty test response" }, res.status);
  }
  if (path === "/api/nx/play") {
    return await handleAryaPlayRequest(incomingUrl.search, env, clientIp);
  }
  if (path === "/api/nx/pdf") {
    const rawPdfUrl = incomingUrl.searchParams.get("url") || "";
    if (!rawPdfUrl || !/^https?:\/\//i.test(rawPdfUrl)) {
      return jsonResponse({ success: false, message: "Invalid PDF url" }, 400);
    }
    const corsWrapped = wrapCorsPdfUrl(rawPdfUrl);
    const candidates = corsWrapped !== rawPdfUrl ? [corsWrapped, rawPdfUrl] : [rawPdfUrl];
    const ua = pickUserAgent(clientIp || rawPdfUrl);
    for (const candidate of candidates) {
      try {
        const res = await fetch(candidate, {
          method: "GET",
          signal: AbortSignal.timeout(25e3),
          headers: {
            "User-Agent": ua,
            Accept: "application/pdf,*/*"
          }
        });
        if (!res.ok || !res.body) continue;
        return new Response(res.body, {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'inline; filename="document.pdf"',
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=3600"
          }
        });
      } catch {
      }
    }
    return jsonResponse({ success: false, message: "Unable to load PDF document" }, 502);
  }
  return jsonResponse({ success: false, message: "Unknown /api/nx endpoint" }, 404);
}

// --- ARYAVIDYA ADAPTER FOR STANDARD /api/* & /watch ROUTES ---
var NX_ENROLLED_COOKIE = "nx_enrolled";

function parseCookieMap(cookieHeader) {
  const map = new Map();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (name) map.set(name, val);
  }
  return map;
}

function readEnrolledBatches(request) {
  const map = parseCookieMap(request.headers.get("cookie") || "");
  const raw = map.get(NX_ENROLLED_COOKIE);
  if (!raw) return [];
  try {
    const decoded = JSON.parse(decodeURIComponent(raw));
    return Array.isArray(decoded)
      ? decoded.filter((b) => b && typeof b.batchId === "string" && b.batchId)
      : [];
  } catch {
    return [];
  }
}

function buildEnrolledCookie(batches, isHttps) {
  const trimmed = batches.slice(0, 30).map((b) => ({
    batchId: String(b.batchId || ""),
    name: String(b.name || "Batch").slice(0, 80),
    isPurchased: true
  }));
  const val = encodeURIComponent(JSON.stringify(trimmed));
  return buildVerificationCookie(NX_ENROLLED_COOKIE, val, 30 * 86400, isHttps);
}

async function handleStandardApiAndWatch(request, incomingUrl, env, ctx) {
  const pathname = incomingUrl.pathname;
  const clientIp =
    request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "";
  const isHttps = isHttpsRequest(request, incomingUrl);

  if (pathname === "/api/logout") {
    return jsonResponse({ success: true, message: "Direct access mode active" }, 200);
  }
  if (pathname === "/api/auth/check-verification") {
    return jsonResponse({ success: true, isShortnerEnabled: false, verified: true }, 200);
  }

  // User Enrolled Batches (Cookie-persisted, no StudyPanda dependency)
  if (pathname === "/api/AboutMe") {
    return jsonResponse({ success: true, enrolledBatches: readEnrolledBatches(request) }, 200);
  }
  if (pathname === "/api/enrollBatch" && request.method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch {
    }
    const batchId = String(body?.batchId || "").trim();
    const name = String(body?.name || "Batch").trim();
    const current = readEnrolledBatches(request).filter((b) => b.batchId !== batchId);
    if (batchId) {
      current.unshift({ batchId, name, isPurchased: true });
    }
    return jsonResponse(
      { success: true, enrolledBatches: current },
      200,
      { "Set-Cookie": buildEnrolledCookie(current, isHttps) }
    );
  }
  if (pathname === "/api/UnenrollBatch" && request.method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch {
    }
    const batchId = String(body?.batchId || "").trim();
    const current = readEnrolledBatches(request).filter((b) => b.batchId !== batchId);
    return jsonResponse(
      { success: true, enrolledBatches: current },
      200,
      { "Set-Cookie": buildEnrolledCookie(current, isHttps) }
    );
  }

  // Batches Listing
  if (pathname === "/api/AllBatches") {
    const page = Math.max(1, Number(incomingUrl.searchParams.get("page") || "1") || 1);
    const out = await fetchAryaBatchesPage(page, env, ctx, clientIp);
    if (!out.ok) {
      return jsonResponse(out.data ?? { success: false, message: "Unable to load batches from AryaVidya" }, out.status || 502);
    }
    return jsonResponse(out, 200);
  }

  // Batch Search
  if (pathname === "/api/searchBatch") {
    const name = incomingUrl.searchParams.get("name") || "";
    const page = Math.max(1, Number(incomingUrl.searchParams.get("page") || "1") || 1);
    const out = await fetchAryaSearchBatches(name, page, env, ctx, clientIp);
    if (!out.ok) {
      return jsonResponse(out.data ?? { success: false, message: "Unable to search batches on AryaVidya" }, out.status || 502);
    }
    return jsonResponse(out, 200);
  }

  // Batch Details / Announcements
  if (pathname === "/api/BatchInfo") {
    const batchId = incomingUrl.searchParams.get("BatchId") || incomingUrl.searchParams.get("batchId") || "";
    const type = (incomingUrl.searchParams.get("Type") || "details").toLowerCase();
    const page = Math.max(1, Number(incomingUrl.searchParams.get("page") || "1") || 1);
    if (!batchId) {
      return jsonResponse({ success: false, message: "Missing BatchId" }, 400);
    }
    if (type === "announcement") {
      const res = await fetchArshyaJson(
        `/v1/batches/${encodeURIComponent(batchId)}/announcement/v2?page=${page}&limit=10`,
        { env, ctx, clientIp, ttlMs: 300e3 }
      );
      if (res.ok && res.data) {
        return jsonResponse(res.data, 200);
      }
      return jsonResponse({ success: true, data: [] }, 200);
    }
    const res = await fetchArshyaJson(
      `/v3/batches/${encodeURIComponent(batchId)}/details`,
      { env, ctx, clientIp, ttlMs: 900e3 }
    );
    if (res.ok && res.data) {
      const normalized = res.data.data ? { ...res.data, data: normalizeBatchItem(res.data.data) } : res.data;
      return jsonResponse(normalized, 200);
    }
    return jsonResponse(res.data ?? { success: false, message: "Unable to load batch details" }, res.status);
  }

  // Today's Schedule
  if (pathname === "/api/todays-schedule") {
    let batchId = incomingUrl.searchParams.get("batchId") || "";
    if (!batchId && request.method === "POST") {
      try {
        const body = await request.json();
        batchId = String(body?.batchId || "").trim();
      } catch {
      }
    }
    if (!batchId) {
      return jsonResponse({ success: true, data: [] }, 200);
    }
    const schedulePaths = [
      `/v1/batches/${encodeURIComponent(batchId)}/todays-schedule`,
      `/batch-service/v1/batches/${encodeURIComponent(batchId)}/todays-schedule`,
      `/v2/batches/${encodeURIComponent(batchId)}/todays-schedule`,
      `/v3/batches/${encodeURIComponent(batchId)}/todays-schedule`
    ];
    for (const sp of schedulePaths) {
      const res = await fetchArshyaJson(sp, { env, ctx, clientIp, ttlMs: 120e3 });
      if (res.ok && res.data && Array.isArray(res.data.data)) {
        return jsonResponse({ ...res.data, data: unwrapV3LectureItems(res.data.data) }, 200);
      }
    }
    return jsonResponse({ success: true, data: [] }, 200);
  }

  // Subject Topics
  if (pathname === "/api/SubjectInfo") {
    const batchId = incomingUrl.searchParams.get("BatchId") || incomingUrl.searchParams.get("batchId") || "";
    const subjectId = incomingUrl.searchParams.get("SubjectId") || incomingUrl.searchParams.get("subjectId") || "";
    const page = Math.max(1, Number(incomingUrl.searchParams.get("page") || "1") || 1);
    if (!batchId || !subjectId) {
      return jsonResponse({ success: false, message: "Missing BatchId or SubjectId" }, 400);
    }
    const res = await fetchArshyaJson(
      `/v2/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subjectId)}/topics?page=${page}`,
      { env, ctx, clientIp, ttlMs: 900e3 }
    );
    return jsonResponse(res.data ?? { success: true, data: [] }, res.ok ? 200 : res.status);
  }

  // Topic Contents (Videos, Notes, DPP Notes, DPP Exercises)
  if (pathname === "/api/TopicInfo") {
    const batchId = incomingUrl.searchParams.get("BatchId") || incomingUrl.searchParams.get("batchId") || "";
    const subjectId = incomingUrl.searchParams.get("SubjectId") || incomingUrl.searchParams.get("subjectId") || "";
    const topicId = incomingUrl.searchParams.get("TopicId") || incomingUrl.searchParams.get("topicId") || "";
    const contentType = incomingUrl.searchParams.get("ContentType") || incomingUrl.searchParams.get("contentType") || "videos";
    const page = Math.max(1, Number(incomingUrl.searchParams.get("page") || "1") || 1);
    if (!batchId || !subjectId) {
      return jsonResponse({ success: false, message: "Missing BatchId or SubjectId" }, 400);
    }
    const tagParam = topicId && topicId !== "all" ? `tag=${encodeURIComponent(topicId)}&` : "";
    if (contentType === "exercises") {
      const chParam = topicId && topicId !== "all" ? `&chapterId=${encodeURIComponent(topicId)}` : "";
      const dppList = await fetchArshyaJson(
        `/v3/test-service/tests/new-dpp-list?page=${page}&batchId=${encodeURIComponent(batchId)}&batchSubjectId=${encodeURIComponent(subjectId)}${chParam}&dppType=ALL&limit=20`,
        { env, ctx, clientIp, ttlMs: 900e3 }
      );
      if (dppList.ok && dppList.data && Array.isArray(dppList.data.data) && dppList.data.data.length > 0) {
        return jsonResponse(dppList.data, 200);
      }
    }

    const v2Res = await fetchArshyaJson(
      `/v2/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subjectId)}/contents?${tagParam}contentType=${encodeURIComponent(contentType)}&page=${page}`,
      { env, ctx, clientIp, ttlMs: 900e3 }
    );
    if (v2Res.ok && v2Res.data && Array.isArray(v2Res.data.data) && v2Res.data.data.length > 0) {
      return jsonResponse({ ...v2Res.data, data: unwrapV3LectureItems(v2Res.data.data) }, 200);
    }

    if (contentType === "videos") {
      const skip = Math.max(0, (page - 1) * 20);
      const tagIdParam = topicId && topicId !== "all" ? `&tagId=${encodeURIComponent(topicId)}` : "";
      const v3Res = await fetchArshyaJson(
        `/batch-service/v3/batch-subject-schedules/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subjectId)}/contents?skip=${skip}&limit=20&contentType=LECTURES&contentFilter=ALL${tagIdParam}`,
        { env, ctx, clientIp, ttlMs: 900e3 }
      );
      if (v3Res.ok && v3Res.data && Array.isArray(v3Res.data.data)) {
        return jsonResponse({ ...v3Res.data, data: unwrapV3LectureItems(v3Res.data.data) }, 200);
      }
    }

    return jsonResponse(v2Res.data ?? { success: true, data: [] }, 200);
  }

  // Schedule Details / PDF Attachment Lookup
  if (pathname === "/api/Schedule" || pathname === "/api/GetPdf") {
    const batchId = incomingUrl.searchParams.get("BatchId") || incomingUrl.searchParams.get("batchId") || "";
    const subjectId = incomingUrl.searchParams.get("SubjectId") || incomingUrl.searchParams.get("subjectId") || "";
    const contentId =
      incomingUrl.searchParams.get("ContentId") ||
      incomingUrl.searchParams.get("contentId") ||
      incomingUrl.searchParams.get("PdfId") ||
      incomingUrl.searchParams.get("pdfId") ||
      "";
    if (!batchId || !subjectId || !contentId) {
      return jsonResponse({ success: false, message: "Missing parameters" }, 400);
    }
    const res = await fetchArshyaJson(
      `/v1/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subjectId)}/schedule-details/${encodeURIComponent(contentId)}`,
      { env, ctx, clientIp, ttlMs: 900e3 }
    );
    return jsonResponse(res.data ?? { success: false, data: null }, res.ok ? 200 : res.status);
  }

  // Start Test (AryaVidya test.php -> dpp.php -> arshya)
  if (pathname === "/api/StartTest") {
    const batchId = incomingUrl.searchParams.get("batchId") || "";
    const testId = incomingUrl.searchParams.get("testId") || "";
    if (!testId) {
      return jsonResponse({ success: false, message: "Missing testId" }, 400);
    }
    const testRes = await fetchJsonCached({
      cacheKey: `test:${batchId}:${testId}`,
      pathAndQuery: `/api/test.php?batchId=${encodeURIComponent(batchId)}&testId=${encodeURIComponent(testId)}`,
      timeoutMs: 22e3,
      ttlMs: 900e3,
      env,
      ctx,
      clientIp
    });
    if (testRes.ok && testRes.data && !testRes.data.error) {
      return jsonResponse(testRes.data, 200);
    }
    const dppRes = await fetchJsonCached({
      cacheKey: `dpp:${testId}`,
      pathAndQuery: `/api/dpp.php?test_id=${encodeURIComponent(testId)}`,
      timeoutMs: 22e3,
      ttlMs: 900e3,
      env,
      ctx,
      clientIp
    });
    if (dppRes.ok && dppRes.data) {
      return jsonResponse(dppRes.data, 200);
    }
    return jsonResponse(testRes.data ?? { success: false, message: "Test unavailable" }, 200);
  }

  // Lecture Watch Player -> AryaVidya /play.php
  if (pathname === "/watch" || pathname.startsWith("/watch/")) {
    const batchId = incomingUrl.searchParams.get("batchId") || incomingUrl.searchParams.get("batch_id") || "";
    const subjectId = incomingUrl.searchParams.get("SubjectId") || incomingUrl.searchParams.get("subjectId") || "";
    const childId = incomingUrl.searchParams.get("ChildId") || incomingUrl.searchParams.get("childId") || "";
    const contentId = incomingUrl.searchParams.get("ContentId") || incomingUrl.searchParams.get("contentId") || childId;
    const urlType = incomingUrl.searchParams.get("Type") || incomingUrl.searchParams.get("urlType") || "penpencilvdo";

    const playParams = new URLSearchParams();
    if (batchId) {
      playParams.set("batchId", batchId);
      playParams.set("batch_id", batchId);
    }
    if (subjectId) {
      playParams.set("SubjectId", subjectId);
      playParams.set("subjectId", subjectId);
    }
    if (childId) {
      playParams.set("ChildId", childId);
      playParams.set("childId", childId);
    }
    if (contentId) {
      playParams.set("ContentId", contentId);
      playParams.set("contentId", contentId);
    }
    playParams.set("Type", urlType);
    playParams.set("urlType", urlType);

    if (batchId && subjectId && (contentId || childId)) {
      const targetContentId = contentId || childId;
      const details = await fetchArshyaJson(
        `/v1/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subjectId)}/schedule-details/${encodeURIComponent(targetContentId)}`,
        { env, ctx, clientIp, ttlMs: 900e3 }
      );
      const item = details?.data?.data || details?.data || null;
      if (item && typeof item === "object") {
        const vDetails = item.videoDetails || {};
        const videoId = vDetails._id || vDetails.id || item._id || targetContentId;
        const videoUrl = vDetails.videoUrl || item.url || "";
        const resolvedType = item.urlType || urlType;
        if (videoId) {
          playParams.set("videoId", videoId);
          playParams.set("video_key", videoId);
        }
        if (videoUrl) {
          playParams.set("videoUrl", videoUrl);
        }
        if (resolvedType) {
          playParams.set("urlType", resolvedType);
          playParams.set("Type", resolvedType);
        }
        playParams.set("playBackType", "batch");
      }
    }

    return await handleAryaPlayRequest(playParams.toString(), env, clientIp);
  }

  return jsonResponse({ success: false, message: "Endpoint not available" }, 404);
}

// --- STATIC ASSET HELPERS ---
async function fetchStaticAsset(origin, candidatePaths, env) {
  if (!env || !env.ASSETS) return null;
  for (const candidatePath of candidatePaths) {
    const assetUrl = new URL(candidatePath, origin);
    const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString()));
    if (assetRes.ok) {
      return assetRes;
    }
  }
  return null;
}

async function serveCustomIcon(requestUrl, env) {
  const assetRes = await fetchStaticAsset(
    requestUrl.origin,
    [LOCAL_ICON_PATH, `/dist${LOCAL_ICON_PATH}`, `/public${LOCAL_ICON_PATH}`],
    env
  );
  if (!assetRes) return null;
  const headers = new Headers(assetRes.headers);
  headers.set("Content-Type", "image/png");
  headers.set("Cache-Control", "public, max-age=86400");
  return new Response(assetRes.body, { status: 200, headers });
}

// --- NEXUS STUDY SECURITY & 24H LECTURE ACCESS VERIFICATION ---
var NX_HUMAN_COOKIE = "nx_human_verified";
var NX_LECTURE_COOKIE = "nx_lec_access";
var NX_HUMAN_TTL_MS = 30 * 60 * 1e3;
var NX_LECTURE_TTL_MS = 24 * 60 * 60 * 1e3;
var NX_YT_VIDEO_ID = "ieoCvI8VNVo";
var NX_YT_SHARE_URL = "https://youtu.be/ieoCvI8VNVo?si=kKh38OzWANQFlweo";
var NX_OWNER_TELEGRAM_URL = "https://t.me/Nexus_0wner";
var DEFAULT_AROLINK_API_URL = "https://arolinks.com/api";
var DEFAULT_VPLINK_API_URL = "https://vplink.in/api";
var DEFAULT_AROLINK_API_KEY = "";
var DEFAULT_VPLINK_API_KEY = "";
var DEFAULT_VERIFY_FALLBACK_SECRET = "nexus-study-hmac-key-2026-v1";

function getVerifySecret(env) {
  return (
    (env && env.GATE_SECRET && String(env.GATE_SECRET).trim()) ||
    (env && env.VERIFY_SECRET && String(env.VERIFY_SECRET).trim()) ||
    DEFAULT_VERIFY_FALLBACK_SECRET
  );
}

function getTurnstileConfig(env) {
  const siteKey = (env && env.TURNSTILE_SITE_KEY && String(env.TURNSTILE_SITE_KEY).trim()) || "";
  const secretKey = (env && env.TURNSTILE_SECRET_KEY && String(env.TURNSTILE_SECRET_KEY).trim()) || "";
  return { siteKey, secretKey, enabled: Boolean(siteKey && secretKey) };
}

function isHttpsRequest(request, incomingUrl) {
  return (
    incomingUrl.protocol === "https:" ||
    (request.headers.get("x-forwarded-proto") || "").toLowerCase().includes("https")
  );
}

function buildVerificationCookie(name, value, maxAgeSeconds, isHttps) {
  const attrs = [`${name}=${value}`, "Path=/", `Max-Age=${maxAgeSeconds}`];
  if (isHttps) {
    attrs.push("SameSite=None", "Secure", "Partitioned");
  } else {
    attrs.push("SameSite=Lax");
  }
  return attrs.join("; ");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeReturnTo(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  return trimmed;
}

function b64urlEncodeBytes(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlDecodeToBytes(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function hmacSignString(data, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return b64urlEncodeBytes(new Uint8Array(sig));
}

async function signVerificationToken(payload, secret) {
  const enc = new TextEncoder();
  const body = b64urlEncodeBytes(enc.encode(JSON.stringify(payload)));
  const sig = await hmacSignString(body, secret);
  return `${body}.${sig}`;
}

async function verifyVerificationToken(token, secret, expectedPurpose) {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig) return null;
  try {
    const expectedSig = await hmacSignString(body, secret);
    if (sig.length !== expectedSig.length) return null;
    let diff = 0;
    for (let i = 0; i < sig.length; i++) {
      diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
    }
    if (diff !== 0) return null;
    const jsonStr = new TextDecoder().decode(b64urlDecodeToBytes(body));
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp <= Date.now()) {
      return null;
    }
    if (expectedPurpose && parsed.purpose !== expectedPurpose) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function verifySignedCookie(request, cookieName, expectedPurpose, env) {
  const cookieHeader = request.headers.get("cookie") || "";
  if (!cookieHeader) return null;
  const cookieMap = parseCookieMap(cookieHeader);
  const token = cookieMap.get(cookieName);
  if (!token) return null;
  return await verifyVerificationToken(token, getVerifySecret(env), expectedPurpose);
}

function isHtmlNavigationRequest(request, pathname) {
  if (request.method !== "GET") return false;
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/nx-verify/") ||
    pathname === "/verify-access" ||
    pathname === "/watch" ||
    pathname.startsWith("/watch/") ||
    pathname === "/key-generate" ||
    pathname === "/verify" ||
    pathname === LOCAL_ICON_PATH ||
    pathname === "/gb-study-icon.png" ||
    pathname === "/icon-192x192.png" ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/download/")
  ) {
    return false;
  }
  const accept = (request.headers.get("accept") || "").toLowerCase();
  const fetchDest = (request.headers.get("sec-fetch-dest") || "").toLowerCase();
  return fetchDest === "document" || accept.includes("text/html");
}

function renderHumanSecurityPage(challengeToken, turnstileSiteKey) {
  const safeTokenJson = JSON.stringify(challengeToken).replace(/</g, "\\u003c");
  const safeSiteKey = escapeHtml(turnstileSiteKey || "");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NEXUS STUDY SECURITY VERIFICATION</title>
  <link rel="icon" href="/nexus-study-icon.png" />
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{height:100%;background:#06090f;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Plus Jakarta Sans",sans-serif;-webkit-font-smoothing:antialiased}
    body{display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 20%,#0f172a 0%,#06090f 70%)}
    .card{width:100%;max-width:420px;background:#0e121a;border:1px solid rgba(255,255,255,0.08);border-radius:18px;padding:36px 26px 30px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.65)}
    .shield-wrap{width:54px;height:54px;border-radius:50%;background:#13242b;border:1px solid rgba(148,163,184,0.16);display:inline-flex;align-items:center;justify-content:center;margin-bottom:22px}
    .title{font-size:20px;font-weight:800;letter-spacing:0.03em;line-height:1.35;color:#ffffff;text-transform:uppercase;margin-bottom:12px}
    .subtitle{font-size:14px;line-height:1.5;color:#94a3b8;margin-bottom:26px}
    .status-text{font-size:13px;font-weight:500;color:#94a3b8}
    .powered{margin-top:26px;font-size:11px;font-weight:600;letter-spacing:0.18em;color:#64748b;text-transform:uppercase}
  </style>
</head>
<body>
  <main class="card">
    <div class="shield-wrap" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
        <path d="M12 2.5L4.5 5.8V11.6C4.5 16.55 7.7 21.05 12 22.5C16.3 21.05 19.5 16.55 19.5 11.6V5.8L12 2.5Z" fill="url(#nxShieldGrad)" stroke="#cbd5e1" stroke-width="1.2"/>
        <path d="M12 4.3V20.6C15.2 19.3 17.7 15.6 17.7 11.6V7L12 4.3Z" fill="rgba(15,23,42,0.28)"/>
        <defs>
          <linearGradient id="nxShieldGrad" x1="4.5" y1="2.5" x2="19.5" y2="22.5" gradientUnits="userSpaceOnUse">
            <stop stop-color="#e2e8f0"/>
            <stop offset="1" stop-color="#94a3b8"/>
          </linearGradient>
        </defs>
      </svg>
    </div>
    <h1 class="title">NEXUS STUDY SECURITY<br/>VERIFICATION</h1>
    <p class="subtitle">Please complete the security verification to continue.</p>
    <div style="display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;">
      <div class="cf-turnstile" data-sitekey="${safeSiteKey}" data-theme="dark" data-callback="nxOnTurnstile" data-error-callback="nxOnTurnstileError"></div>
      <div id="nxStatusText" class="status-text">Complete the human check above to continue...</div>
    </div>
    <div class="powered">POWERED BY NEXUS STUDY</div>
  </main>
  <script>
    (function(){
      var ct = ${safeTokenJson};
      var started = false;
      var statusText = document.getElementById("nxStatusText");
      function submitVerification(turnstileToken) {
        if (started) return;
        started = true;
        if (statusText) statusText.textContent = "Verifying...";
        fetch("/api/nx/human-verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ ct: ct, turnstileToken: turnstileToken || "" })
        }).then(function(res){
          if (!res.ok) throw new Error("Verification failed");
          return res.json();
        }).then(function(data){
          if (!data || !data.success) throw new Error("Verification rejected");
          if (statusText) {
            statusText.textContent = "Verified! Loading NEXUS STUDY...";
            statusText.style.color = "#4ade80";
          }
          setTimeout(function(){ window.location.reload(); }, 250);
        }).catch(function(){
          started = false;
          if (statusText) {
            statusText.textContent = "Verification failed. Please retry above.";
            statusText.style.color = "#fca5a5";
          }
        });
      }
      window.nxOnTurnstile = function(token) {
        submitVerification(token);
      };
      window.nxOnTurnstileError = function() {
        if (statusText) {
          statusText.textContent = "Turnstile failed to load. Refresh page.";
          statusText.style.color = "#fca5a5";
        }
      };
    })();
  </script>
</body>
</html>`;
}

function renderLectureVerificationPage(opts) {
  const safeReturnTo = sanitizeReturnTo(opts.returnTo);
  const encodedReturnTo = encodeURIComponent(safeReturnTo);
  const startHref = `/nx-verify/start?returnTo=${encodedReturnTo}`;
  const safeReturnJson = JSON.stringify(safeReturnTo).replace(/</g, "\\u003c");
  const parentRedirectScript = opts.redirectParentIfIframe
    ? `try{
        if(window.parent&&window.parent!==window.self){
          window.parent.postMessage({type:"nexus-player-ready"},"*");
          if(window.parent.location.origin===window.location.origin&&window.parent.location.pathname==="/player"){
            var pUrl=window.parent.location.pathname+window.parent.location.search;
            window.parent.location.replace("/verify-access?returnTo="+encodeURIComponent(pUrl));
          }
        }
      }catch(e){}`
    : `try{if(window.parent&&window.parent!==window.self){window.parent.postMessage({type:"nexus-player-ready"},"*");}}catch(e){}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <title>Nexus Study - Verification Required</title>
  <link rel="icon" href="/nexus-study-icon.png" />
  <script>${parentRedirectScript}</script>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{min-height:100%;background:#06090f;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"DM Sans",sans-serif;-webkit-font-smoothing:antialiased}
    body{display:flex;align-items:center;justify-content:center;padding:18px 14px;background:radial-gradient(circle at 50% 0%,#10192b 0%,#06090f 68%)}
    .card{width:100%;max-width:440px;background:#0e1420;border:1px solid rgba(255,255,255,0.08);border-radius:22px;padding:28px 20px 24px;box-shadow:0 24px 60px rgba(0,0,0,0.65)}
    .header{text-align:center;margin-bottom:22px}
    .logo{width:64px;height:64px;border-radius:16px;object-fit:cover;border:1px solid rgba(255,255,255,0.12);background:#090d16;margin-bottom:14px;box-shadow:0 8px 24px rgba(0,0,0,0.4)}
    .title{font-size:23px;font-weight:800;letter-spacing:-0.01em;color:#ffffff;margin-bottom:6px}
    .sub{font-size:14px;font-weight:600;color:#94a3b8;margin-bottom:10px}
    .desc{font-size:13.5px;line-height:1.5;color:#94a3b8;max-width:340px;margin:0 auto}
    .video-box{background:#111826;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:14px;margin-bottom:22px}
    .video-title{font-size:13.5px;font-weight:600;color:#e2e8f0;margin-bottom:11px;text-align:left}
    .yt-frame-wrap{position:relative;width:100%;padding-top:56.25%;border-radius:12px;overflow:hidden;background:#05070c;border:1px solid rgba(255,255,255,0.08)}
    .yt-frame-wrap iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
    .yt-fallback{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.06);font-size:12px;color:#94a3b8}
    .yt-fallback a{color:#f8fafc;font-weight:600;text-decoration:none;background:#1e293b;padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);white-space:nowrap}
    .yt-fallback a:hover{background:#334155}
    .method-title{font-size:17px;font-weight:800;color:#ffffff;text-align:center;margin-bottom:6px}
    .method-desc{font-size:13px;line-height:1.45;color:#94a3b8;text-align:center;margin-bottom:14px}
    .servers{display:flex;flex-direction:column;gap:10px}
    .server-btn{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:14px 16px;background:#121a29;border:1px solid rgba(255,255,255,0.12);border-radius:14px;color:#ffffff;text-decoration:none;transition:background .18s,border-color .18s,transform .12s;cursor:pointer}
    .server-btn:hover{background:#172236;border-color:rgba(99,102,241,0.55);transform:translateY(-1px)}
    .server-left{min-width:0;text-align:left}
    .server-name{font-size:15px;font-weight:700;color:#ffffff;display:flex;align-items:center;gap:8px}
    .server-sub{font-size:12px;color:#94a3b8;margin-top:2px}
    .chevron{color:#94a3b8;flex-shrink:0}
    .footer{margin-top:20px;text-align:center;font-size:12.5px;color:#94a3b8}
    .footer a{color:#f8fafc;font-weight:700;text-decoration:none}
    .footer a:hover{text-decoration:underline}
    .back-row{margin-top:14px;text-align:center}
    .back-link{font-size:12px;color:#64748b;text-decoration:none}
    .back-link:hover{color:#cbd5e1}
  </style>
</head>
<body>
  <main class="card">
    <div class="header">
      <img class="logo" src="/nexus-study-icon.png" alt="NEXUS STUDY" />
      <h1 class="title">Verification Required</h1>
      <div class="sub">Quick one-time check</div>
      <p class="desc">Complete the short verification to unlock all lectures for the next 24 hours.</p>
    </div>

    <section class="video-box">
      <div class="video-title">How to generate access key (watch video)</div>
      <div class="yt-frame-wrap">
        <iframe
          src="https://www.youtube.com/embed/${NX_YT_VIDEO_ID}?rel=0&modestbranding=1&playsinline=1"
          title="How to generate access key"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
        ></iframe>
      </div>
      <div class="yt-fallback">
        <span>Video not playing?</span>
        <a href="${NX_YT_SHARE_URL}" target="_blank" rel="noopener noreferrer">Watch on YouTube &nearr;</a>
      </div>
    </section>

    <section>
      <h2 class="method-title">Choose Verification Method</h2>
      <p class="method-desc">Tap the button below, finish the steps, then you will be brought back here.</p>
      <div class="servers">
        <a class="server-btn" href="${escapeHtml(startHref)}">
          <div class="server-left">
            <div class="server-name">Recommended Server</div>
            <div class="server-sub">Click to verify</div>
          </div>
          <svg class="chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </a>
      </div>
    </section>

    <div class="footer">
      Problem in verification? <a href="${NX_OWNER_TELEGRAM_URL}" target="_blank" rel="noopener noreferrer">Contact on Telegram</a>
    </div>
    <div class="back-row">
      <a class="back-link" href="/" id="nxBackHome">&larr; Back to NEXUS STUDY</a>
    </div>
  </main>
  <script>
    (function(){
      var ret = ${safeReturnJson};
      if (ret && ret !== "/" && !ret.startsWith("/player") && !ret.startsWith("/watch") && !ret.startsWith("/api/nx/play")) {
        document.getElementById("nxBackHome").setAttribute("href", ret);
      }
    })();
  </script>
</body>
</html>`;
}

function renderShortenerStepPage(provider, vt) {
  const callbackHref = `/nx-verify/callback?vt=${encodeURIComponent(vt)}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NEXUS STUDY - Verification</title>
  <link rel="icon" href="/nexus-study-icon.png" />
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{height:100%;background:#06090f;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    body{display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 0%,#10192b 0%,#06090f 70%)}
    .card{width:100%;max-width:420px;background:#0e1420;border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:28px 22px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.65)}
    .logo{width:56px;height:56px;border-radius:14px;margin-bottom:14px;border:1px solid rgba(255,255,255,0.12)}
    .pill{display:inline-block;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#38bdf8;background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.28);padding:4px 10px;border-radius:999px;margin-bottom:12px}
    h1{font-size:21px;font-weight:800;margin-bottom:8px}
    p{font-size:13.5px;color:#94a3b8;line-height:1.5;margin-bottom:22px}
    .timer-box{background:#111928;border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:16px;margin-bottom:18px}
    .count{font-size:28px;font-weight:800;color:#38bdf8;margin-bottom:4px}
    .timer-label{font-size:12px;color:#94a3b8}
    .btn{display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 18px;border-radius:12px;font-size:14.5px;font-weight:700;text-decoration:none;border:0;cursor:pointer;transition:opacity .2s,transform .12s}
    .btn-disabled{background:#1e293b;color:#64748b;pointer-events:none}
    .btn-ready{background:linear-gradient(135deg,#2563eb,#4f46e5);color:#ffffff;box-shadow:0 10px 24px rgba(37,99,235,0.35)}
    .btn-ready:hover{transform:translateY(-1px)}
    .tg{margin-top:18px;font-size:12px;color:#94a3b8}
    .tg a{color:#f8fafc;font-weight:700;text-decoration:none}
  </style>
</head>
<body>
  <main class="card">
    <img class="logo" src="/nexus-study-icon.png" alt="NEXUS STUDY" />
    <div><span class="pill">Recommended Server &bull; 24H Access</span></div>
    <h1>Generating 24-Hour Access</h1>
    <p>Please wait a few seconds while we prepare your 24-hour lecture pass and redirect you back.</p>
    <div class="timer-box">
      <div id="nxCount" class="count">5s</div>
      <div id="nxTimerLbl" class="timer-label">Verifying session...</div>
    </div>
    <a id="nxContinueBtn" class="btn btn-disabled" href="${escapeHtml(callbackHref)}">Please wait...</a>
    <div class="tg">Need help? <a href="${NX_OWNER_TELEGRAM_URL}" target="_blank" rel="noopener noreferrer">Contact on Telegram</a></div>
  </main>
  <script>
    (function(){
      var left = 5;
      var countEl = document.getElementById("nxCount");
      var lblEl = document.getElementById("nxTimerLbl");
      var btnEl = document.getElementById("nxContinueBtn");
      var iv = setInterval(function(){
        left -= 1;
        if (left <= 0) {
          clearInterval(iv);
          countEl.textContent = "Ready";
          countEl.style.color = "#4ade80";
          lblEl.textContent = "Click below to unlock 24 hours of lecture access";
          btnEl.className = "btn btn-ready";
          btnEl.textContent = "Unlock 24 Hours Access & Play Lecture";
        } else {
          countEl.textContent = left + "s";
        }
      }, 1000);
    })();
  </script>
</body>
</html>`;
}

function renderUnlockSuccessPage(returnTo) {
  const safeReturnTo = sanitizeReturnTo(returnTo);
  const safeReturnJson = JSON.stringify(safeReturnTo).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>24 Hours Access Unlocked - NEXUS STUDY</title>
  <link rel="icon" href="/nexus-study-icon.png" />
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{height:100%;background:#06090f;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    body{display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 0%,#0f2922 0%,#06090f 70%)}
    .card{width:100%;max-width:410px;background:#0e1420;border:1px solid rgba(34,197,94,0.28);border-radius:20px;padding:30px 24px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.65)}
    .icon{width:56px;height:56px;border-radius:50%;background:rgba(34,197,94,0.16);border:1.5px solid #22c55e;color:#4ade80;display:inline-flex;align-items:center;justify-content:center;margin-bottom:16px}
    h1{font-size:21px;font-weight:800;margin-bottom:8px;color:#ffffff}
    p{font-size:13.5px;color:#94a3b8;line-height:1.5;margin-bottom:20px}
    .btn{display:inline-flex;align-items:center;justify-content:center;width:100%;padding:12px 18px;border-radius:12px;background:#16a34a;color:#fff;font-size:14px;font-weight:700;text-decoration:none}
  </style>
</head>
<body>
  <main class="card">
    <div class="icon">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
    </div>
    <h1>24 Hours Access Unlocked!</h1>
    <p>Verification successful. Redirecting you back to your lecture now...</p>
    <a class="btn" href="${escapeHtml(safeReturnTo)}">Continue to Lecture</a>
  </main>
  <script>
    (function(){
      var target = ${safeReturnJson};
      setTimeout(function(){ window.location.replace(target); }, 650);
    })();
  </script>
</body>
</html>`;
}

function resolveActiveShortener(env) {
  const vplinkKey =
    (env && env.VPLINK_KEY && String(env.VPLINK_KEY).trim()) ||
    (env && env.VPLINK_API_KEY && String(env.VPLINK_API_KEY).trim()) ||
    DEFAULT_VPLINK_API_KEY;
  const arolinkKey =
    (env && env.AROLINK_KEY && String(env.AROLINK_KEY).trim()) ||
    (env && env.AROLINK_API_KEY && String(env.AROLINK_API_KEY).trim()) ||
    DEFAULT_AROLINK_API_KEY;
  if (arolinkKey && !vplinkKey) return "arolink";
  if (vplinkKey && !arolinkKey) return "vplink";
  if (vplinkKey && arolinkKey) {
    const pref = (env && env.SHORTENER_PROVIDER && String(env.SHORTENER_PROVIDER).trim().toLowerCase()) || "";
    return pref === "arolink" ? "arolink" : "vplink";
  }
  return "default";
}

function isLectureGateEnabled(env) {
  return resolveActiveShortener(env) !== "default";
}

async function createShortenedVerifyUrl(provider, callbackUrl, env) {
  const isVp = provider === "vplink";
  const apiKey = isVp
    ? (env && env.VPLINK_KEY && String(env.VPLINK_KEY).trim()) ||
      (env && env.VPLINK_API_KEY && String(env.VPLINK_API_KEY).trim()) ||
      DEFAULT_VPLINK_API_KEY
    : (env && env.AROLINK_KEY && String(env.AROLINK_KEY).trim()) ||
      (env && env.AROLINK_API_KEY && String(env.AROLINK_API_KEY).trim()) ||
      DEFAULT_AROLINK_API_KEY;
  if (!apiKey) {
    return null;
  }
  const apiBase = isVp
    ? (env && env.VPLINK_API_URL && String(env.VPLINK_API_URL).trim()) || DEFAULT_VPLINK_API_URL
    : (env && env.AROLINK_API_URL && String(env.AROLINK_API_URL).trim()) || DEFAULT_AROLINK_API_URL;
  const endpoint = `${apiBase}?api=${encodeURIComponent(apiKey)}&url=${encodeURIComponent(callbackUrl)}`;
  const res = await fetch(endpoint, {
    method: "GET",
    signal: AbortSignal.timeout(1e4),
    headers: { Accept: "application/json" }
  });
  if (!res.ok) {
    throw new Error(`Shortener API HTTP ${res.status}`);
  }
  const data = await res.json();
  const shortUrl = data && (data.shortenedUrl || data.short_url || data.shortUrl || data.url);
  if (typeof shortUrl === "string" && /^https?:\/\//i.test(shortUrl)) {
    return shortUrl;
  }
  throw new Error((data && (data.message || data.error)) || "Invalid shortener response");
}

var worker_default = {
  async fetch(request, env, ctx) {
    try {
      const incomingUrl = new URL(request.url);
      const clientIp =
        request.headers.get("cf-connecting-ip") ||
        (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
        "";

      if (
        incomingUrl.pathname === LOCAL_ICON_PATH ||
        incomingUrl.pathname === "/gb-study-icon.png" ||
        incomingUrl.pathname === "/icon-192x192.png" ||
        incomingUrl.pathname === "/favicon.ico"
      ) {
        const iconRes = await serveCustomIcon(incomingUrl, env);
        if (iconRes) return iconRes;
      }

      if (incomingUrl.pathname === "/_next/image") {
        const imageUrl = incomingUrl.searchParams.get("url") || "";
        if (
          imageUrl.includes("nexus-study-icon") ||
          imageUrl.includes("gb-study-icon") ||
          imageUrl.includes("icon-192x192.png")
        ) {
          const iconRes = await serveCustomIcon(incomingUrl, env);
          if (iconRes) return iconRes;
        }
      }

      // Human verification endpoint (only active when Turnstile keys are configured)
      if (request.method === "POST" && incomingUrl.pathname === "/api/nx/human-verify") {
        const tsConfig = getTurnstileConfig(env);
        if (!tsConfig.enabled) {
          return jsonResponse({ success: true }, 200);
        }
        let bodyData = {};
        try {
          bodyData = await request.json();
        } catch {
          return jsonResponse({ success: false, message: "Invalid JSON body" }, 400);
        }
        const secret = getVerifySecret(env);
        const challenge = await verifyVerificationToken(bodyData && bodyData.ct, secret, "human_challenge");
        if (!challenge) {
          return jsonResponse({ success: false, message: "Invalid or expired challenge" }, 403);
        }
        const tsToken = bodyData && typeof bodyData.turnstileToken === "string" ? bodyData.turnstileToken.trim() : "";
        if (!tsToken) {
          return jsonResponse({ success: false, message: "Turnstile verification required" }, 403);
        }
        const form = new URLSearchParams();
        form.set("secret", tsConfig.secretKey);
        form.set("response", tsToken);
        const remoteIp = request.headers.get("cf-connecting-ip") || "";
        if (remoteIp) form.set("remoteip", remoteIp);
        const tsRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
          method: "POST",
          body: form
        });
        const tsJson = await tsRes.json();
        if (!tsJson || !tsJson.success) {
          return jsonResponse({ success: false, message: "Turnstile verification failed" }, 403);
        }
        const now = Date.now();
        const humanToken = await signVerificationToken(
          { purpose: "human_verified", iat: now, exp: now + NX_HUMAN_TTL_MS },
          secret
        );
        const isHttps = isHttpsRequest(request, incomingUrl);
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "Set-Cookie": buildVerificationCookie(NX_HUMAN_COOKIE, humanToken, 1800, isHttps)
          }
        });
      }

      if (incomingUrl.pathname === "/api/nx/verify-status") {
        const tsConfig = getTurnstileConfig(env);
        const human = tsConfig.enabled
          ? await verifySignedCookie(request, NX_HUMAN_COOKIE, "human_verified", env)
          : true;
        const lecture = await verifySignedCookie(request, NX_LECTURE_COOKIE, "lecture_access", env);
        const gateOn = isLectureGateEnabled(env);
        return jsonResponse({
          success: true,
          humanVerified: tsConfig.enabled ? Boolean(human) : true,
          turnstileEnabled: tsConfig.enabled,
          lectureAccess: gateOn ? Boolean(lecture) : true,
          gateEnabled: gateOn,
          lectureExpiresAt: lecture ? lecture.exp : null
        });
      }

      if (request.method === "GET" && incomingUrl.pathname === "/verify-access") {
        const returnTo = sanitizeReturnTo(incomingUrl.searchParams.get("returnTo") || "/");
        const existingAccess = await verifySignedCookie(request, NX_LECTURE_COOKIE, "lecture_access", env);
        if (existingAccess || !isLectureGateEnabled(env)) {
          return new Response(null, { status: 302, headers: { Location: returnTo, "Cache-Control": "no-store" } });
        }
        return new Response(
          renderLectureVerificationPage({
            origin: incomingUrl.origin,
            returnTo,
            redirectParentIfIframe: false
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "Referrer-Policy": "strict-origin-when-cross-origin"
            }
          }
        );
      }

      if (request.method === "GET" && incomingUrl.pathname === "/nx-verify/start") {
        const requestedProvider = (incomingUrl.searchParams.get("provider") || "").toLowerCase();
        const provider =
          requestedProvider === "vplink" || requestedProvider === "arolink"
            ? requestedProvider
            : resolveActiveShortener(env);
        const returnTo = sanitizeReturnTo(incomingUrl.searchParams.get("returnTo") || "/");
        if (!isLectureGateEnabled(env)) {
          return new Response(null, { status: 302, headers: { Location: returnTo, "Cache-Control": "no-store" } });
        }
        const now = Date.now();
        const vt = await signVerificationToken(
          {
            purpose: "lecture_verify",
            provider,
            returnTo,
            iat: now,
            exp: now + 30 * 60 * 1e3
          },
          getVerifySecret(env)
        );
        const callbackUrl = `${incomingUrl.origin}/nx-verify/callback?vt=${encodeURIComponent(vt)}`;
        try {
          const shortUrl = await createShortenedVerifyUrl(provider, callbackUrl, env);
          if (shortUrl) {
            return new Response(null, {
              status: 302,
              headers: { Location: shortUrl, "Cache-Control": "no-store" }
            });
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Shortener unavailable";
          return new Response(
            `<!doctype html><html><body style="background:#06090f;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,sans-serif;text-align:center;padding:24px;"><div style="max-width:380px;background:#0e1420;border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:24px;"><h2 style="color:#f87171;margin-bottom:8px;">Verification Server Error</h2><p style="color:#94a3b8;font-size:13px;margin-bottom:16px;">${escapeHtml(msg)}</p><a href="/verify-access?returnTo=${encodeURIComponent(returnTo)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-size:13px;font-weight:600;">Try Another Server</a></div></body></html>`,
            { status: 502, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
          );
        }
        return new Response(null, {
          status: 302,
          headers: {
            Location: `/nx-verify/step?provider=${encodeURIComponent(provider)}&vt=${encodeURIComponent(vt)}`,
            "Cache-Control": "no-store"
          }
        });
      }

      if (request.method === "GET" && incomingUrl.pathname === "/nx-verify/step") {
        const provider = (incomingUrl.searchParams.get("provider") || "arolink").toLowerCase() === "vplink" ? "vplink" : "arolink";
        const vt = incomingUrl.searchParams.get("vt") || "";
        const parsed = await verifyVerificationToken(vt, getVerifySecret(env), "lecture_verify");
        if (!parsed) {
          return new Response(null, { status: 302, headers: { Location: "/verify-access", "Cache-Control": "no-store" } });
        }
        return new Response(renderShortenerStepPage(provider, vt), {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
        });
      }

      if (request.method === "GET" && incomingUrl.pathname === "/nx-verify/callback") {
        const vt = incomingUrl.searchParams.get("vt") || "";
        const secret = getVerifySecret(env);
        const parsed = await verifyVerificationToken(vt, secret, "lecture_verify");
        if (!parsed) {
          return new Response(
            `<!doctype html><html><body style="background:#06090f;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,sans-serif;text-align:center;padding:24px;"><div style="max-width:380px;background:#0e1420;border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:24px;"><h2 style="color:#f87171;margin-bottom:8px;">Verification Link Expired</h2><p style="color:#94a3b8;font-size:13px;margin-bottom:16px;">Please complete the verification again to unlock 24 hours access.</p><a href="/verify-access" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-size:13px;font-weight:600;">Verify Again</a></div></body></html>`,
            { status: 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
          );
        }
        const now = Date.now();
        const lecToken = await signVerificationToken(
          { purpose: "lecture_access", provider: parsed.provider, iat: now, exp: now + NX_LECTURE_TTL_MS },
          secret
        );
        const humanToken = await signVerificationToken(
          { purpose: "human_verified", iat: now, exp: now + NX_HUMAN_TTL_MS },
          secret
        );
        const isHttps = isHttpsRequest(request, incomingUrl);
        const headers = new Headers({
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store"
        });
        headers.append("Set-Cookie", buildVerificationCookie(NX_LECTURE_COOKIE, lecToken, 86400, isHttps));
        headers.append("Set-Cookie", buildVerificationCookie(NX_HUMAN_COOKIE, humanToken, 1800, isHttps));
        return new Response(renderUnlockSuccessPage(parsed.returnTo), {
          status: 200,
          headers
        });
      }

      if (request.method === "GET" && incomingUrl.pathname === "/auth") {
        const fetchDest = (request.headers.get("sec-fetch-dest") || "").toLowerCase();
        if (fetchDest === "iframe") {
          return new Response(
            '<!doctype html><html><body><script>try{if(window.top&&window.top!==window){window.top.location.replace("/");}else{window.location.replace("/");}}catch(e){window.location.replace("/");}</script></body></html>',
            { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }
        return new Response(null, {
          status: 307,
          headers: { Location: "/" }
        });
      }

      if (incomingUrl.pathname === "/cf-export") {
        return new Response("Not Found", {
          status: 404,
          headers: { "Cache-Control": "no-store" }
        });
      }

      // Human verification gate: ONLY shown when TURNSTILE_SITE_KEY & TURNSTILE_SECRET_KEY are set
      const tsConfig = getTurnstileConfig(env);
      if (tsConfig.enabled && isHtmlNavigationRequest(request, incomingUrl.pathname)) {
        const humanVerified = await verifySignedCookie(request, NX_HUMAN_COOKIE, "human_verified", env);
        if (!humanVerified) {
          const now = Date.now();
          const ct = await signVerificationToken(
            { purpose: "human_challenge", iat: now, exp: now + 10 * 60 * 1e3 },
            getVerifySecret(env)
          );
          return new Response(renderHumanSecurityPage(ct, tsConfig.siteKey), {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store"
            }
          });
        }
      }

      // 24h Lecture verification gate (when AroLink / VPLink key is configured)
      const isLecturePlayPath =
        incomingUrl.pathname === "/api/nx/play" ||
        incomingUrl.pathname === "/watch" ||
        incomingUrl.pathname.startsWith("/watch/");
      if (isLecturePlayPath) {
        const hasLectureAccess = await verifySignedCookie(request, NX_LECTURE_COOKIE, "lecture_access", env);
        if (!hasLectureAccess && isLectureGateEnabled(env)) {
          return new Response(
            renderLectureVerificationPage({
              origin: incomingUrl.origin,
              returnTo: incomingUrl.pathname + incomingUrl.search,
              redirectParentIfIframe: true
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "Referrer-Policy": "strict-origin-when-cross-origin"
              }
            }
          );
        }
      }

      if (incomingUrl.pathname.startsWith("/api/nx/")) {
        return await handleNxProxyRequest(incomingUrl, env, ctx, clientIp);
      }

      if (
        incomingUrl.pathname.startsWith("/api/") ||
        incomingUrl.pathname === "/watch" ||
        incomingUrl.pathname.startsWith("/watch/")
      ) {
        return await handleStandardApiAndWatch(request, incomingUrl, env, ctx);
      }

      if (incomingUrl.pathname.startsWith("/assets/")) {
        const rootFallback = incomingUrl.pathname.slice("/assets".length);
        const assetRes = await fetchStaticAsset(
          incomingUrl.origin,
          [incomingUrl.pathname, `/dist${incomingUrl.pathname}`, rootFallback],
          env
        );
        if (assetRes) {
          return assetRes;
        }
        return new Response("Asset not found", { status: 404 });
      }

      const spaRes = await fetchStaticAsset(
        incomingUrl.origin,
        ["/index.html", "/dist/index.html"],
        env
      );
      if (spaRes) {
        const headers = new Headers(spaRes.headers);
        headers.set("Content-Type", "text/html; charset=utf-8");
        return new Response(spaRes.body, { status: 200, headers });
      }
      return new Response("SPA index.html asset not found", { status: 404 });
    } catch (error) {
      console.error("Worker proxy error:", error);
      return new Response(JSON.stringify({ error: "Upstream proxy error" }), {
        status: 502,
        headers: { "Content-Type": "application/json" }
      });
    }
  }
};

// --- SITE PROTECTION: domain lock, anti-inspect script, security headers ---
var NX_MAIN_DOMAIN = "elitestudys.xyz";
var NX_ALLOWED_HOSTS = ["elitestudys.xyz", "www.elitestudys.xyz", "localhost", "127.0.0.1"];
var NX_GUARD_DOMAIN_SCRIPT = "  var HOSTS = ['elitestudys.xyz', 'www.elitestudys.xyz', 'localhost', '127.0.0.1'];\n  try {\n    if (HOSTS.indexOf(location.hostname) === -1) {\n      location.replace('https://elitestudys.xyz' + location.pathname + location.search + location.hash);\n      return;\n    }\n  } catch (e) {}\n";
var NX_GUARD_BODY_SCRIPT = "  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });\n  document.addEventListener('keydown', function (e) {\n    var k = (e.key || '').toLowerCase();\n    var devCombo = (e.ctrlKey && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) ||\n                   (e.metaKey && e.altKey && (k === 'i' || k === 'j' || k === 'c' || k === 'u'));\n    if (e.key === 'F12' || devCombo || ((e.ctrlKey || e.metaKey) && k === 'u')) {\n      e.preventDefault();\n      e.stopPropagation();\n      return false;\n    }\n  }, true);\n\n  var isTop = false;\n  try { isTop = window.top === window.self; } catch (e) {}\n  var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||\n                 (navigator.maxTouchPoints > 1 && window.matchMedia && window.matchMedia('(pointer:coarse)').matches);\n  if (!isTop || isMobile) return;\n\n  var probe = new Image();\n  var opened = false;\n  Object.defineProperty(probe, 'id', { get: function () { opened = true; return 'x'; } });\n\n  var overlay = null;\n  function show() {\n    if (overlay || !document.body) return;\n    overlay = document.createElement('div');\n    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#020617;color:#f8fafc;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;text-align:center;padding:24px;';\n    overlay.innerHTML = '<div><h2 style=\"margin:0 0 8px\">Access denied</h2><p style=\"margin:0;color:#94a3b8;font-size:14px\">Close Developer Tools to continue.</p></div>';\n    document.body.appendChild(overlay);\n  }\n  function hide() {\n    if (overlay) { overlay.remove(); overlay = null; }\n  }\n\n  var misses = 0;\n  setInterval(function () {\n    opened = false;\n    try { console.debug(probe); } catch (e) {}\n    var sizeHit = window.devicePixelRatio === 1 &&\n      (window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 200);\n    if (opened || sizeHit) { misses = 0; show(); }\n    else if (++misses >= 2) { hide(); }\n  }, 1000);\n})();\n</script>";

function buildNxGuardHtml(lockOff) {
  return "<script>(function () {\n" + (lockOff ? "" : NX_GUARD_DOMAIN_SCRIPT) + NX_GUARD_BODY_SCRIPT;
}

function nxHardenResponse(res, lockOff) {
  const headers = new Headers(res.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.append("Content-Security-Policy", "frame-ancestors 'self'");
  if (!headers.has("Referrer-Policy")) headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  const type = (headers.get("Content-Type") || "").toLowerCase();
  let out = new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  if (type.includes("text/html") && res.status !== 101) {
    const guardHtml = buildNxGuardHtml(lockOff);
    let injected = false;
    const inject = {
      element(el) {
        if (injected) return;
        injected = true;
        el.prepend(guardHtml, { html: true });
      }
    };
    out = new HTMLRewriter().on("head", inject).on("body", inject).transform(out);
  }
  return out;
}

var protected_worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const lockOff = env && String(env.DISABLE_DOMAIN_LOCK || "").trim() === "1";
    if (!lockOff && !NX_ALLOWED_HOSTS.includes(url.hostname)) {
      return new Response(null, {
        status: 308,
        headers: { Location: "https://" + NX_MAIN_DOMAIN + url.pathname + url.search, "Cache-Control": "no-store" }
      });
    }
    const res = await worker_default.fetch(request, env, ctx);
    if (res.status === 101 || res.webSocket) return res;
    return nxHardenResponse(res, lockOff);
  }
};

export {
  protected_worker as default,
  worker_default
};
