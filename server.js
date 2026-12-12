import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { worker_default } from "./_worker.js";

try {
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile();
  }
} catch {
  // Ignore missing .env file
}

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

const assetsBinding = {
  async fetch(input) {
    const reqUrl = new URL(typeof input === "string" ? input : input.url);
    let relPath = "/";
    try {
      relPath = decodeURIComponent(reqUrl.pathname);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }
    const cleanRel = relPath.replace(/^\/+/, "");
    if (!cleanRel) {
      return new Response("Not Found", { status: 404 });
    }
    const resolved = path.resolve(ROOT_DIR, cleanRel);
    if (!resolved.startsWith(ROOT_DIR + path.sep) && resolved !== ROOT_DIR) {
      return new Response("Forbidden", { status: 403 });
    }
    try {
      const stat = await fs.stat(resolved);
      if (!stat.isFile()) {
        return new Response("Not Found", { status: 404 });
      }
      const data = await fs.readFile(resolved);
      const ext = path.extname(resolved).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      return new Response(data, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "no-cache"
        }
      });
    } catch {
      return new Response("Not Found", { status: 404 });
    }
  }
};

const workerEnv = {
  ...process.env,
  ASSETS: assetsBinding
};

const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");
app.use(express.raw({ type: "*/*", limit: "25mb" }));

app.use(async (req, res) => {
  try {
    const protoHeader = String(req.headers["x-forwarded-proto"] || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`)
      .split(",")[0]
      .trim();
    const isLocalHost = hostHeader.startsWith("localhost") || hostHeader.startsWith("127.0.0.1");
    const proto = protoHeader === "https" || protoHeader === "http" ? protoHeader : isLocalHost ? "http" : "https";
    const fullUrl = `${proto}://${hostHeader}${req.originalUrl}`;

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          headers.append(key, item);
        }
      } else {
        headers.set(key, String(value));
      }
    }

    const method = req.method.toUpperCase();
    const hasBody = method !== "GET" && method !== "HEAD" && Buffer.isBuffer(req.body) && req.body.length > 0;
    const webRequest = new Request(fullUrl, {
      method,
      headers,
      body: hasBody ? req.body : undefined
    });

    const workerResponse = await worker_default.fetch(webRequest, workerEnv);

    res.status(workerResponse.status);

    const setCookies =
      typeof workerResponse.headers.getSetCookie === "function"
        ? workerResponse.headers.getSetCookie()
        : [];
    if (setCookies.length > 0) {
      res.setHeader("set-cookie", setCookies);
    }

    workerResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") return;
      res.setHeader(key, value);
    });

    if (method === "HEAD" || !workerResponse.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(workerResponse.body);
    nodeStream.on("error", () => {
      if (!res.headersSent) {
        res.status(502);
      }
      res.end();
    });
    res.on("close", () => {
      nodeStream.destroy();
    });
    nodeStream.pipe(res);
  } catch (err) {
    console.error("Server error:", err);
    if (!res.headersSent) {
      res.status(502).json({ error: "Upstream proxy error" });
    } else {
      res.end();
    }
  }
});

app.listen(PORT, HOST, () => {
  console.log(`NEXUS STUDY server listening on http://${HOST}:${PORT}`);
});
