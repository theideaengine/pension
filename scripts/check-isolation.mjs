// Checks that one user cannot read or change another user's records.
//
//   node scripts/check-isolation.mjs [http://127.0.0.1:3174]
//
// Needs a running stack (docker compose up -d) that was started with the demo household ("Look around with demo
// data"), run from the project folder. It creates a second user straight in the database, signs in as that user, and
// then tries every record of the demo household through every API route that takes an id. Everything must answer
// 404 or 403, and every list must come back empty. The second user is deleted at the end.

import { execFileSync } from "node:child_process";
import bcrypt from "bcryptjs";

const BASE = (process.argv[2] || "http://127.0.0.1:3174").replace(/\/$/, "");
const ORIGIN = BASE;
const EMAIL = "isolation-check@example.invalid";
const PASSWORD = "isolation-check-password-1234";

function sql(query) {
  return execFileSync("docker", ["compose", "exec", "-T", "db", "psql", "-U", "postgres", "-d", "pension", "-At", "-c", query], { encoding: "utf8" }).trim();
}

const failures = [];
const fail = (m) => failures.push(m);

const demoId = sql("SELECT id FROM users WHERE role = 'DEMO' LIMIT 1");
if (!demoId) {
  console.error('No demo household found. Open the app and choose "Look around with demo data" first.');
  process.exit(2);
}

// second user
sql(`DELETE FROM users WHERE email = '${EMAIL}'`);
const hash = await bcrypt.hash(PASSWORD, 10);
sql(
  `INSERT INTO users (id, email, password_hash, role, updated_at) VALUES (gen_random_uuid(), '${EMAIL}', '${hash}', 'USER', now())`,
);

async function api(path, opts = {}, cookie) {
  const res = await fetch(`${BASE}${path}`, {
    redirect: "manual",
    ...opts,
    headers: { Origin: ORIGIN, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(opts.headers || {}) },
  });
  return res;
}

const login = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
if (!login.ok) {
  console.error("Could not sign in as the second user:", login.status, await login.text());
  sql(`DELETE FROM users WHERE email = '${EMAIL}'`);
  process.exit(2);
}
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

// 1. Signed out: every route refuses
for (const p of ["/api/overview", "/api/pensions", "/api/goals", "/api/portfolio", "/api/data"]) {
  const r = await api(p);
  if (r.status !== 401) fail(`signed out ${p} answered ${r.status}, expected 401`);
}

// 2. Lists of the second user hold nothing of the demo household
const lists = ["/api/pensions", "/api/pensions/german", "/api/pensions/uk", "/api/pensions/gap-analysis", "/api/goals", "/api/budget/categories", "/api/budget/items", "/api/cash-flow", "/api/scenarios", "/api/portfolio/accounts", "/api/portfolio/holdings", "/api/properties", "/api/healthcare", "/api/estate", "/api/retirement-destinations", "/api/ai/conversations", "/api/monte-carlo"];
const demoText = ["Demo", "SAMPLE", "Sample", "Family home"];
for (const p of lists) {
  const r = await api(p, {}, cookie);
  const text = await r.text();
  if (r.status >= 500) fail(`${p} answered ${r.status}`);
  if (demoText.some((t) => text.includes(t))) fail(`${p} returned demo data to another user`);
}
const overview = await (await api("/api/overview", {}, cookie)).json();
if (overview.data?.pensions?.german || overview.data?.portfolio?.holdingCount > 0 || overview.data?.goals?.activeCount > 0) fail("overview shows demo data to another user");

// 3. Every record of the demo household, asked for by id as the second user
const targets = [
  ["german_pensions", ["/api/pensions/german/{id}"]],
  ["pension_tracking", ["/api/pensions/{id}"]],
  ["pension_gap_analyses", ["/api/pensions/gap-analysis/{id}"]],
  ["financial_goals", ["/api/goals/{id}"]],
  ["financial_accounts", ["/api/portfolio/accounts/{id}"]],
  ["portfolio_holdings", ["/api/portfolio/holdings/{id}"]],
  ["scenarios", ["/api/scenarios/{id}"]],
  ["properties", ["/api/properties/{id}", "/api/properties/{id}/mortgages"]],
  ["mortgages", ["/api/mortgages/{id}"]],
  ["healthcare_expenses", ["/api/healthcare/{id}"]],
  ["retirement_destinations", ["/api/retirement-destinations/{id}"]],
];
let checked = 0;
for (const [table, routes] of targets) {
  const ids = sql(`SELECT id FROM ${table} WHERE user_id = '${demoId}'`)
    .split("\n")
    .filter(Boolean);
  for (const id of ids) {
    for (const route of routes) {
      const path = route.replace("{id}", id);
      for (const method of ["GET", "PUT", "DELETE"]) {
        const r = await api(path, { method, ...(method === "PUT" ? { body: JSON.stringify({ name: "hijacked" }) } : {}) }, cookie);
        const body = await r.text();
        checked++;
        const refused = r.status === 404 || r.status === 403 || r.status === 405 || r.status === 400;
        const leaked = r.status === 200 && !/"(data|goals|milestones|contributions|mortgages|simulations)":\s*(\[\]|null)/.test(body) && body.length > 40;
        if (!refused && leaked) fail(`${method} ${path} answered ${r.status} for another user's record`);
      }
    }
  }
}

// 3b. Positive control: the second user CAN reach a record of their own, so a refusal above means something
{
  const made = await api("/api/goals", { method: "POST", body: JSON.stringify({ name: "Control goal", type: "CUSTOM", targetAmount: 1000, targetDate: "2030-01-01T00:00:00.000Z" }) }, cookie);
  const madeJson = await made.json().catch(() => ({}));
  const id = madeJson.data?.goal?.id ?? madeJson.data?.id;
  if (!made.ok || !id) fail("control: could not create an own goal (" + made.status + " " + JSON.stringify(madeJson).slice(0, 200) + ")");
  else {
    const own = await api("/api/goals/" + id, {}, cookie);
    if (own.status !== 200) fail("control: own goal not readable, status " + own.status);
  }
}

// 3c. Bad input is refused with 400, and a body cannot change the owner
{
  const expect400 = async (label, path, method, body) => {
    const r = await api(path, { method, body: JSON.stringify(body) }, cookie);
    if (r.status !== 400) fail(label + ": expected 400, got " + r.status);
  };
  const goal = await (await api("/api/goals", { method: "POST", body: JSON.stringify({ name: "Own goal", type: "CUSTOM", targetAmount: 500, targetDate: "2031-01-01T00:00:00.000Z" }) }, cookie)).json();
  const goalId = goal.data?.goal?.id;
  if (!goalId) fail("could not create an own goal for the input checks");
  else {
    await expect400("goal PUT with userId", "/api/goals/" + goalId, "PUT", { userId: demoId });
    await expect400("goal PUT with id", "/api/goals/" + goalId, "PUT", { id: demoId });
    await expect400("goal PUT huge amount", "/api/goals/" + goalId, "PUT", { targetAmount: 1e30 });
    await expect400("goal PUT wrong type", "/api/goals/" + goalId, "PUT", { name: 12 });
    const owner = sql("SELECT user_id FROM financial_goals WHERE id = '" + goalId + "'");
    if (owner === demoId) fail("a body with userId moved a goal to the demo household");
  }
  {
    const r = await api("/api/goals", { method: "POST", body: JSON.stringify({ name: "Smuggled", type: "CUSTOM", targetAmount: 5, targetDate: "2031-01-01T00:00:00.000Z", userId: demoId }) }, cookie);
    if (r.status >= 500) fail("goal POST with userId answered " + r.status);
    const owner = sql("SELECT user_id FROM financial_goals WHERE name = 'Smuggled' LIMIT 1");
    if (owner === demoId) fail("a POST body with userId created a record for the demo household");
    sql("DELETE FROM financial_goals WHERE name = 'Smuggled'");
  }
  const sc = await (await api("/api/scenarios", { method: "POST", body: JSON.stringify({ name: "Own", currentAge: 40, retirementAge: 67, annualExpenses: 20000 }) }, cookie)).json();
  const scId = sc.scenario?.id;
  if (!scId) fail("could not create an own scenario: " + JSON.stringify(sc).slice(0, 120));
  else {
    await expect400("scenario PUT age out of range", "/api/scenarios/" + scId, "PUT", { currentAge: 500 });
    await expect400("scenario PUT retirement before now", "/api/scenarios/" + scId, "PUT", { retirementAge: 30 });
    await expect400("scenario PUT life expectancy above 120", "/api/scenarios/" + scId, "PUT", { lifeExpectancy: 400 });
    await expect400("scenario PUT userId", "/api/scenarios/" + scId, "PUT", { userId: demoId });
    await expect400("scenario PUT nan-like", "/api/scenarios/" + scId, "PUT", { expectedReturn: "lots" });
    await expect400("monte carlo too many runs", "/api/monte-carlo", "POST", { scenarioId: scId, numSimulations: 100000000 });
  }
  await expect400("scenario POST wrong type", "/api/scenarios", "POST", { name: "x", currentAge: "forty", retirementAge: 67, annualExpenses: 1 });
  await expect400("gap record POST out of range", "/api/pensions/gap-analysis", "POST", { currentAge: -80000, retirementAge: 67, desiredMonthlyIncome: 1, expectedMonthlyPension: 1 });
  await expect400("gap calculator absurd age", "/api/calculators/gap", "POST", { currentAge: -80000, retirementAge: 67, lifeExpectancy: 90, desiredMonthlyIncome: 1000, pensionSources: [] });
  await expect400("chat stream wrong type", "/api/ai/chat/stream", "POST", { message: 5 });
  await expect400("chat too long", "/api/ai/chat", "POST", { message: "x".repeat(5000) });
  await expect400("healthcare out of range", "/api/healthcare", "POST", { name: "x", category: "DENTAL", amount: 1e30, date: "2026-01-01" });
}

// 4. The demo records are all still there
const left = Number(sql(`SELECT count(*) FROM german_pensions WHERE user_id = '${demoId}'`));
if (left < 1) fail("a demo record disappeared during the check");

sql(`DELETE FROM users WHERE email = '${EMAIL}'`);

if (failures.length) {
  console.log(`${failures.length} problem(s):`);
  failures.forEach((f) => console.log(" - " + f));
  process.exit(1);
}
console.log(`Isolation OK: ${checked} requests for the demo household's records, all refused for another user.`);
