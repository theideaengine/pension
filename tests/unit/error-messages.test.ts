import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(import.meta.dirname, "../../src");

function files(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "api") files(p, out);
    } else if (/\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

const rel = (f: string) => path.relative(SRC, f).replace(/\\/g, "/");

describe("a failed call is never only written to the console", () => {
  it("no page or component logs an error instead of showing it", () => {
    const offenders = files(SRC)
      .filter((f) => /console\.(error|warn)\(/.test(fs.readFileSync(f, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it("pages and components call the API through requestJson, except the few that read the answer themselves", () => {
    // These check the answer and show a message themselves: sign-in and first-run (a 401 there means a wrong
    // password, not a lost session), the calculators' post helper, broker sync, the chat stream and the currency read.
    const own = [
      "app/login/page.tsx",
      "app/setup/SetupForm.tsx",
      "components/Calculators/ui.tsx",
      "components/portfolio/BrokerSync.tsx",
      "components/AI/AIChat.tsx",
      "components/CurrencyProvider.tsx",
    ];
    const offenders = files(SRC)
      .filter((f) => /(?<![\w.])fetch\(/.test(fs.readFileSync(f, "utf8")))
      .map(rel)
      .filter((f) => !own.includes(f));
    expect(offenders).toEqual([]);
  });

  it("no catch block in a page or component is empty", () => {
    const offenders = files(SRC)
      .filter((f) => /catch\s*(\([^)]*\))?\s*\{\s*\}/.test(fs.readFileSync(f, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});
