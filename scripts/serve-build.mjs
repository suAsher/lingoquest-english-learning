/**
 * Serves dist without any API, as a visitor without the account service sees it.
 *   node scripts/serve-build.mjs [port]
 * vite preview forwards /api to port 8787, so account tests running there change the pages of
 * other browser tests. This server never forwards anything.
 */
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist", import.meta.url));
const port = Number(process.argv[2] ?? 4197);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
};
const fileInfo = (path) => {
  try {
    const info = statSync(path);
    return info.isFile() ? info : null;
  } catch {
    return null;
  }
};

createServer((request, response) => {
  const path = decodeURIComponent(
    new URL(request.url, "http://localhost").pathname,
  );
  if (path.startsWith("/api/")) return response.writeHead(502).end();
  let file = resolve(root, `.${path === "/" ? "/index.html" : path}`);
  let info = file.startsWith(root + sep) && fileInfo(file);
  if (!info) {
    if (extname(path)) return response.writeHead(404).end();
    file = join(root, "index.html");
    info = fileInfo(file);
    if (!info) return response.writeHead(503).end("Run npm run build first.");
  }
  // Audio elements ask for parts of a file.
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
  const last = info.size - 1;
  const from = !range
    ? 0
    : range[1]
      ? Number(range[1])
      : info.size - Number(range[2]);
  const to = range?.[1] && range[2] ? Math.min(Number(range[2]), last) : last;
  if (from > to)
    return response
      .writeHead(416, { "Content-Range": `bytes */${info.size}` })
      .end();
  response.writeHead(range ? 206 : 200, {
    "Content-Type": types[extname(file)] ?? "application/octet-stream",
    "Content-Length": to - from + 1,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-cache",
    ...(range ? { "Content-Range": `bytes ${from}-${to}/${info.size}` } : {}),
  });
  if (request.method === "HEAD") return response.end();
  createReadStream(file, { start: from, end: to }).pipe(response);
}).listen(port, "localhost", () =>
  console.log(`dist on http://localhost:${port}`),
);
