// Run after a local build. The same font and landscape as the site are
// bundled in these static previews. No request-time image work on Workers.
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const css = readdirSync(".next/static/chunks")
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(".next/static/chunks/" + f, "utf8"))
  .join("\n");
const font = Array.from(
  css.matchAll(
    /@font-face\{font-family:["']?Space Grotesk["']?;[^}]*?url\(\.\.\/media\/([^)]*?\.woff2)\)[^}]*?unicode-range:U\+(?:0{1,4}-FF|\?\?)/g,
  ),
)[0]?.[1];
if (!font) throw Error("Build the app first so the Latin display font is available.");
const data = (file) => readFileSync(file).toString("base64");
const background = data("public/images/aoe2/valley.webp");
const base = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family:OB; font-weight:300 700; src:url(data:font/woff2;base64,${data(".next/static/media/" + font)}) format("woff2"); }
  * { box-sizing:border-box }
  body { margin:0; color:#f6f4ec; font:600 36px/1 OB; background:#0b0e13; }
  main { width:1200px; height:630px; position:relative; isolation:isolate; display:grid;
    padding:65px 72px 61px; grid-template-rows:1fr auto auto; }
  main::before,main::after { content:""; position:absolute; inset:0; z-index:-1; }
  main::before { background:center right 0/cover no-repeat url(data:image/webp;base64,${background}); }
  main::after { background:linear-gradient(90deg,rgba(8,13,20,.96) 0%,rgba(7,13,20,.74) 32%,rgba(7,13,20,.1) 82%),
    linear-gradient(0deg,#060b12cc,transparent 58%); }
  header { letter-spacing:-.05em; display:flex; align-items:center; gap:13px; align-self:start; }
  header svg { width:52px; height:45px; stroke:#e9ad40; }
  h1 { font-size:86px; letter-spacing:-.06em; line-height:1.04; margin:0; font-weight:700; }
  p { color:#f9c365; text-transform:uppercase; font-size:22px; line-height:1.2; margin:0 0 16px; letter-spacing:.1em; }
  footer { margin-top:42px; display:flex; align-items:center; gap:16px; color:#cfd9e7; font-size:25px; letter-spacing:-.025em; }
  footer::before { width:46px; height:3px; content:""; background:#e9ad40; }
  .general::before { background-color:#101620; background-image:linear-gradient(#1b233080 2px,transparent 2px),linear-gradient(90deg,#1b233080 2px,transparent 2px); background-size:64px 64px; }
  .general::after { background:radial-gradient(ellipse at 91% -20%,#284b6766,transparent 65%); }
  .draw { position:absolute; top:120px; right:40px; width:375px; }
</style>
<main><header><svg viewBox="0 0 36 28" fill="none" stroke-width="2.4"><path d="M1 2h13v24H1M1 14h13M14 8h13v12H14m13-6h8"/></svg>OpenBracket</header>
<section><p></p><h1></h1></section><footer>openbrackets.org</footer></main>`;

const cards = [
  ["home", "Esports encyclopedia", "Tournaments,", "players & results"],
  ["aoe2", "Definitive Edition", "Age of Empires II"],
  ["players", "Age of Empires II", "Players & teams"],
  ["events", "Age of Empires II", "Tournaments"],
  ["guides", "Age of Empires II", "Game guides"],
  ["ranked", "Age of Empires II", "Ranked play"],
];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(base);
  mkdirSync("public/images/social", { recursive: true });
  for (const [file, category, line1, line2] of cards) {
    await page.evaluate(
      async ({ file, category, line1, line2 }) => {
        const main = document.querySelector("main");
        main.className = file === "home" ? "general" : "";
        main.querySelector("p").textContent = category;
        main.querySelector("h1").innerHTML = line1 + (line2 ? "<br>" + line2 : "");
        main.querySelector(".draw")?.remove();
        if (file === "home")
          main.insertAdjacentHTML(
            "beforeend",
            '<svg class="draw" viewBox="0 0 360 382" fill="none" stroke-width="5" stroke-linejoin="round"><path stroke="#4d6177" d="M0 50h100v92H0m100-46h106v184H100m0-46v92H0M0 234h100m106-46h100"/><path stroke="#efb74b" d="M0 142h100V96h106v92h100"/><circle cx="306" cy="188" r="13" stroke="#efb74b" fill="#171c24"/></svg>',
          );
        await document.fonts.ready;
      },
      { file, category, line1, line2 },
    );
    await page.screenshot({ path: "public/images/social/" + file + ".jpg", type: "jpeg", quality: 90 });
  }
} finally {
  await browser.close();
}
