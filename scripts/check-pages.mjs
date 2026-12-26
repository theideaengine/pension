// Opens every page of a running Pension planner in a headless browser, at a desktop and a phone width, with the
// demo household, and reports console errors, failed requests, horizontal overflow and a missing menu.
//
//   node scripts/check-pages.mjs [http://127.0.0.1:3174]
//
// Needs: npm ci, and a Chromium for Playwright (npx playwright install chromium). Uses its own browser, nothing else.

import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.argv[2] || "http://127.0.0.1:3174").replace(/\/$/, "");
const OUT = "test-results/pages";
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  "/dashboard",
  "/pensions",
  "/calculators",
  "/retirement/monte-carlo",
  "/scenarios",
  "/portfolio",
  "/portfolio/holdings",
  "/portfolio/accounts",
  "/goals",
  "/budget",
  "/cash-flow",
  "/settings",
  "/properties",
  "/healthcare",
  "/estate-planning",
  "/ai-advisor",
  "/retirement-destinations",
];
const SIZES = [
  { name: "1280", width: 1280, height: 900 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
];

const problems = [];
const report = (where, what) => problems.push(`${where}: ${what}`);

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

async function openDemo(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/setup`);
  const demo = page.getByRole("button", { name: /look around with demo data/i });
  if (await demo.count()) {
    await demo.click();
    await page.waitForURL("**/dashboard", { timeout: 60000 });
  } else {
    // demo already open in an earlier run
    await page.goto(`${BASE}/dashboard`);
  }
  await page.close();
}

for (const size of SIZES) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height } });
  await openDemo(context);

  for (const path of PAGES) {
    const where = `${path} @${size.name}`;
    const page = await context.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") report(where, `console error: ${m.text().slice(0, 200)}`);
    });
    page.on("pageerror", (e) => report(where, `page error: ${String(e).slice(0, 200)}`));
    page.on("requestfailed", (r) => report(where, `request failed: ${r.url()} ${r.failure()?.errorText}`));
    page.on("response", (r) => {
      if (r.status() >= 400 && !r.url().includes("/_next/")) report(where, `HTTP ${r.status()} ${r.url()}`);
    });

    const res = await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60000 });
    if (!res || res.status() >= 400) report(where, `page status ${res?.status()}`);
    await page.waitForTimeout(400);

    // horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) report(where, `horizontal overflow of ${overflow}px`);

    // navigation: links visible from 768 up, a Menu button below
    if (size.width >= 768) {
      const links = await page.getByRole("navigation", { name: "Main" }).getByRole("link").all();
      if (links.length < 16) report(where, `only ${links.length} navigation links, expected 16`);
      for (const l of links) if (!(await l.isVisible())) report(where, "a navigation link is not visible");
    } else {
      if (!(await page.getByRole("button", { name: "Menu" }).isVisible())) report(where, "no Menu button on the phone width");
    }

    // text unreadable by emptiness: the page must have a heading
    if ((await page.getByRole("heading").count()) === 0) report(where, "no heading");
    // untouched placeholder strings
    const body = await page.locator("body").innerText();
    for (const bad of ["undefined", "NaN", "[object Object]", "Infinity"]) {
      if (body.includes(bad)) report(where, `page text contains "${bad}"`);
    }

    await page.screenshot({ path: `${OUT}/${path.replace(/\//g, "_")}-${size.name}.png`, fullPage: true });
    await page.close();
  }

  // Calculators: submit each one and read the result
  {
    const where = `calculators submit @${size.name}`;
    const page = await context.newPage();
    page.on("console", (m) => m.type() === "error" && report(where, `console error: ${m.text().slice(0, 200)}`));
    page.on("response", (r) => r.status() >= 400 && !r.url().includes("/_next/") && report(where, `HTTP ${r.status()} ${r.url()}`));
    await page.goto(`${BASE}/calculators`, { waitUntil: "networkidle" });
    await page.getByLabel("Date of birth").fill("1980-01-01");
    await page.getByLabel("Entgeltpunkte so far").fill("25");
    await page.getByRole("button", { name: "Calculate", exact: true }).click();
    await page.getByTestId("german-result").waitFor({ timeout: 15000 }).catch(() => report(where, "no German result"));
    await page.getByRole("tab", { name: /UK State Pension/ }).click();
    await page.getByLabel("Date of birth").fill("1980-01-01");
    await page.getByLabel("Qualifying National Insurance years so far").fill("12");
    await page.getByRole("button", { name: "Calculate", exact: true }).click();
    await page.getByTestId("uk-result").waitFor({ timeout: 15000 }).catch(() => report(where, "no UK result"));
    await page.getByRole("tab", { name: /Retirement gap/ }).click();
    await page.getByLabel("Age now").fill("45");
    await page.getByLabel("Income you want per month").fill("3000");
    await page.getByLabel("Currency of this analysis").selectOption("EUR");
    await page.getByRole("button", { name: /Calculate the gap/ }).click();
    await page.getByTestId("gap-result").waitFor({ timeout: 15000 }).catch(() => report(where, "no gap result"));
    await page.screenshot({ path: `${OUT}/calculators-results-${size.name}.png`, fullPage: true });
    await page.close();
  }

  // Projection: run a simulation and read it
  {
    const where = `projection run @${size.name}`;
    const page = await context.newPage();
    page.on("pageerror", (e) => report(where, `page error: ${String(e).slice(0, 200)}`));
    page.on("console", (m) => m.type() === "error" && report(where, `console error: ${m.text().slice(0, 200)}`));
    page.on("response", (r) => r.status() >= 400 && !r.url().includes("/_next/") && report(where, `HTTP ${r.status()} ${r.url()}`));
    await page.goto(`${BASE}/retirement/monte-carlo`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /run/i }).first().click();
    await page.getByText(/Withdrawal rate at retirement/).waitFor({ timeout: 60000 }).catch(() => report(where, "no simulation result"));
    await page.screenshot({ path: `${OUT}/projection-result-${size.name}.png`, fullPage: true });
    await page.close();
  }

  await context.close();
}

await browser.close();

if (problems.length) {
  console.log(`${problems.length} problem(s):`);
  for (const p of problems) console.log(" - " + p);
  process.exit(1);
}
console.log(`All ${PAGES.length} pages OK at ${SIZES.map((s) => s.width).join(" and ")} px, calculators answer.`);
