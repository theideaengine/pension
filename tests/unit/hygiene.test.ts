import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(import.meta.dirname, "../../src");

function files(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (/\.(ts|tsx|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("restyling stays possible", () => {
  it("no colour is written outside src/theme (tokens.ts is the one place)", () => {
    const offenders: string[] = [];
    for (const f of files(SRC)) {
      const rel = path.relative(SRC, f).replace(/\\/g, "/");
      if (rel.startsWith("theme/")) continue;
      const text = fs.readFileSync(f, "utf8");
      if (/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|rgba?\(\s*\d/.test(text)) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });

  it("no cream or terracotta values, no blur, no clipped gradient text, no transition: all, no uppercase labels", () => {
    const bad = /#f7f3ec|#fffdf9|#f0e9dc|#e6decf|#dcc9b6|#bf5a36|backdropFilter|WebkitBackgroundClip|transition:\s*"?all\b|textTransform:\s*"uppercase"|variant="overline"|glass-card/;
    const offenders = files(SRC)
      .filter((f) => bad.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(SRC, f));
    expect(offenders).toEqual([]);
  });

  it("one font family only", () => {
    const offenders = files(SRC)
      .filter((f) => !f.replace(/\\/g, "/").includes("/theme/"))
      .filter((f) => /fontFamily\s*:|font-family\s*:(?!\s*var\(--font\))/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(SRC, f));
    expect(offenders).toEqual([]);
  });
});

describe("broker access is read-only", () => {
  const brokerFiles = [...files(path.join(SRC, "lib/ibkr")), path.join(SRC, "lib/trading212.ts")];

  it("only the session calls of the IBKR gateway use POST", () => {
    for (const f of brokerFiles) {
      const text = fs.readFileSync(f, "utf8");
      const posts = [...text.matchAll(/method:\s*"(POST|PUT|PATCH|DELETE)"/g)];
      for (const m of posts) {
        const around = text.slice(Math.max(0, m.index! - 160), m.index! + 60);
        expect(around, `${path.basename(f)}: ${m[0]}`).toMatch(/auth\/status|reauthenticate/);
      }
    }
  });

  it("never mentions order placement", () => {
    for (const f of brokerFiles) {
      expect(fs.readFileSync(f, "utf8")).not.toMatch(/placeOrder|submitOrder|createOrder|\/orders\/.*POST|account\/.*\/orders"\s*,\s*\{\s*method: "POST"/i);
    }
  });

  it("the Trading 212 client only reads (GET) and has no write endpoint", () => {
    const text = fs.readFileSync(path.join(SRC, "lib/trading212.ts"), "utf8");
    expect(text).not.toMatch(/method:\s*"(POST|PUT|PATCH|DELETE)"/);
    expect(text).not.toMatch(/orders\/(limit|market|stop)/);
  });
});
