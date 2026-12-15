// Rebuild the native WeChat tab PNGs from the same Lucide library as the website.
import { chromium } from "playwright";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
import { House, BookA, Headphones, UserRound, BookOpen } from "lucide-react";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ offline: true });
  for (const [key, icon] of Object.entries({
    today: House,
    vocab: BookA,
    listen: Headphones,
    me: UserRound,
    read: BookOpen,
  })) {
    for (const active of key === "read" ? [true] : [false, true]) {
      const svg = renderToStaticMarkup(
        createElement(icon, {
          size: 48,
          color: active ? "#215d49" : "#5b6b62",
          strokeWidth: active ? 2.4 : 1.8,
        }),
      );
      const png = await page.evaluate(async (src) => {
        const img = new Image();
        img.src = "data:image/svg+xml," + encodeURIComponent(src);
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = 48;
        c.getContext("2d").drawImage(img, 0, 0);
        return c.toDataURL().split(",")[1];
      }, svg);
      writeFileSync(
        new URL(
          "../miniprogram/assets/" + key + (active ? "-on" : "") + ".png",
          import.meta.url,
        ),
        Buffer.from(png, "base64"),
      );
    }
  }
} finally {
  await browser.close();
}
