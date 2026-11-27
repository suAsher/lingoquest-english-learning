import { test, expect } from "@playwright/test";
import { build } from "esbuild";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { buildServiceWorker } from "../../scripts/build-sw.mjs";

const project = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

/** Two isolated bundles exercise actual SW/controller races without replacing dist. */
async function createRevision(folder: string, name: string) {
  await mkdir(join(folder, "assets"), { recursive: true });
  const source = `
    import React, { useEffect } from 'react';
    import { createRoot } from 'react-dom/client';
    import AppUpdateNotice from ${JSON.stringify(join(project, "src/components/AppUpdateNotice.tsx"))};
    function Fixture() {
      useEffect(() => { navigator.serviceWorker.register('/sw.js'); }, []);
      return <><h1>${name}</h1><AppUpdateNotice beforeUpdate={async () => {
        const count = Number(localStorage.getItem('lingoquest.test-saves') || 0) + 1;
        localStorage.setItem('lingoquest.test-saves', String(count));
        localStorage.setItem('lingoquest.progress.v8', 'saved-' + count);
        return true;
      }} notify={() => {}} /></>;
    }
    createRoot(document.getElementById('root')).render(<Fixture />);
  `;
  await build({
    stdin: { contents: source, resolveDir: project, loader: "tsx" },
    bundle: true,
    format: "esm",
    jsx: "automatic",
    outfile: join(folder, "assets/app.js"),
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  await writeFile(
    join(folder, "index.html"),
    '<html><meta charset="utf-8"><div id="root"></div><link rel="stylesheet" href="/assets/app.css"><script type="module" src="/assets/app.js"></script></html>',
  );
  return { folder, ...(await buildServiceWorker(folder)) };
}

test("a prepared app update repairs evicted content and only reopens the window that saved and requested it", async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  const temporary = await mkdtemp(join(tmpdir(), "lingoquest-update-browser-"));
  let active = "";
  const server = createServer(async (request, response) => {
    try {
      const path = new URL(request.url ?? "/", "http://fixture.test").pathname;
      const name = path === "/" ? "index.html" : path.slice(1);
      if (name.includes("..")) throw new Error("invalid path");
      const bytes = await readFile(join(active, name));
      const types: Record<string, string> = {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
      };
      response.setHeader("Cache-Control", "no-cache");
      response.setHeader(
        "Content-Type",
        types[extname(name)] ?? "application/octet-stream",
      );
      response.end(bytes);
    } catch {
      response.writeHead(404);
      response.end("missing");
    }
  });
  try {
    const first = await createRevision(
      join(temporary, "first"),
      "first release",
    );
    const next = await createRevision(join(temporary, "next"), "next release");
    active = first.folder;
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("fixture server failed");
    const url = `http://127.0.0.1:${address.port}`;
    await page.goto(url);
    await page.waitForFunction(() =>
      Boolean(navigator.serviceWorker.controller),
    );
    await expect(
      page.getByRole("heading", { name: "first release", exact: true }),
    ).toBeVisible();
    const other = await context.newPage();
    await other.goto(url);
    await expect(
      other.getByRole("heading", { name: "first release", exact: true }),
    ).toBeVisible();
    active = next.folder;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())!.update();
    });
    await expect(page.getByText("新版已准备好", { exact: true })).toBeVisible();
    await page.evaluate(async (hash) => {
      const cache = await caches.open(`lingoquest-static-v1-${hash}`);
      await cache.delete("/assets/app.js");
    }, next.version);
    await page
      .getByRole("button", { name: "保存并更新此窗口", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText(
      "新版离线内容还没有准备完整",
    );
    await expect(
      page.getByText("新版内容需要重新准备", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("lingoquest.progress.v8")),
    ).toBe("saved-1");
    await page
      .getByRole("button", { name: "重新下载新版内容", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "保存并更新此窗口", exact: true }),
    ).toBeEnabled();
    expect(
      await page.evaluate(() => localStorage.getItem("lingoquest.progress.v8")),
    ).toBe("saved-1");
    await page
      .getByRole("button", { name: "保存并更新此窗口", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "next release", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem("lingoquest.progress.v8")),
    ).toBe("saved-2");
    await expect(
      other.getByRole("heading", { name: "first release", exact: true }),
    ).toBeVisible();
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(temporary, { recursive: true, force: true });
  }
});
