# Pension planner

[![Tests](https://github.com/theideaengine/pension/actions/workflows/ci.yml/badge.svg)](https://github.com/theideaengine/pension/actions/workflows/ci.yml)

by The Idea Engine. A pension planner that runs on your own computer, for one household.

![The overview page with demo data: German and UK pension estimates, the gap to the income you want, savings, goals and budget](docs/screenshot.webp)

It estimates your German statutory pension and your UK State Pension from the official rules, shows the gap between the pension income you can expect and the income you want, and runs a Monte Carlo projection of your savings. It also keeps simple lists of your other pensions, investments, goals and budget.

**Estimates, not financial advice.** The calculators use the official figures of the day they were checked (shown on screen as "figures as of"). Your own situation has details that no calculator knows.

Your data stays in a database on your computer. Nothing is sent anywhere unless you switch on an optional feature below.

## What you need

- A computer with [Docker](https://docs.docker.com/get-docker/) (Docker Desktop on Windows or Mac).
- About 3 GB of free disk space, an internet connection for the first build, and a few minutes for the first start.

## Start

Docker has to be running. Open a terminal and run:

```bash
git clone https://github.com/theideaengine/pension.git
cd pension
docker compose up -d
```

No git? On the GitHub page choose **Code**, then **Download ZIP**, unpack it, open a terminal in that folder and run only the last line.

Open <http://localhost:3174>. The first start builds the app and takes a few minutes; later starts take seconds. There is nothing to fill in: passwords and keys are made for you and stay on your computer.

The first page offers two ways:

- **Look around with demo data**: an invented household, so every page shows something.
- **Start with my own numbers**: you choose an e-mail address (only a name for signing in, nothing is ever sent to it) and a password of at least 12 characters. The demo data is deleted. There is no password reset: write the password down.

The app can only be reached from your own computer. If you change the address it listens on, anyone who can reach the port can create the first login until one exists, so do that only after setting up your login.

If the start fails, run `docker compose logs migrate` (database step) or `docker compose logs app`.

## Pages

| Page | What it does |
|---|---|
| Overview | Your pension, savings and gap on one page |
| My pensions | Saved German and UK state pension calculations, and workplace or private pensions you add |
| Calculators | German state pension, UK State Pension, retirement gap (save it to show on the Overview). Other countries: enter the pension by hand in the gap calculator |
| Projection | Monte Carlo simulation of a retirement scenario |
| Scenarios | The retirement assumptions the projection runs on |
| Portfolio | Accounts, and a page with all holdings |
| Cash flow | Money in and out by month |
| Goals | Savings goals |
| Budget | Planned and actual monthly budget |
| Property, Healthcare, Estate | Homes and mortgages, health costs and their projection, documents and beneficiaries |
| Places to retire | Compare the monthly costs of places you add yourself, in your display currency |
| AI adviser | Questions about your numbers. Off unless a model or key is set |
| Settings | Password, export and delete your data, optional features, broker sync |

Every page is in the menu on the left. On a phone one Menu button opens it. Lists (goals, holdings, accounts, budget, cash flow, pensions, scenarios, places, property, healthcare, estate) let you add, edit and delete each row; a delete asks once more before it removes anything.

**Currency.** You pick one display currency when you create your login (euro unless you change it) and can change it in Settings. Entries you add start in it, and totals add up only entries in that currency. An entry in another currency is shown in its own currency and listed next to the total, never added to it. Nothing is converted, because the app has no exchange rates; figures without a currency of their own (scenarios, places to retire) are read in the display currency, so changing the setting changes their label, not their value.

## Stop, update, back up, delete

| | |
|---|---|
| Stop | `docker compose down` (your data stays) |
| Start again | `docker compose up -d` |
| Update | `git pull` (or download the ZIP again), then `docker compose up -d --build` (the database is updated by itself) |
| Back up, restore | See "Back up and restore" below |
| Secure cookie | behind your own https proxy set `COOKIE_SECURE=1` (and `TRUST_PROXY=1` if the proxy sets X-Forwarded-For) in `.env` |
| Another port | put `PORT=8080` into a file named `.env` next to `docker-compose.yml`, then `docker compose up -d`. In Git Bash, macOS and Linux `PORT=8080 docker compose up -d` works too |
| Export your data | Settings, "Export my data" (one JSON file) |
| Delete your data in the app | Settings, "Delete my data" |
| Delete everything | `docker compose down -v` (removes the database and the keys; cannot be undone) |

### Back up and restore

These commands work the same in PowerShell, Command Prompt, Git Bash, macOS and Linux. The database file is written inside the database container and then copied out, so no shell can change its encoding, and the database commands run through `sh -c` so Git Bash on Windows cannot rewrite the `/tmp` path.

A backup has two parts: `backup.sql` (all your data) and the folder `keys` (the passwords and keys this installation made for itself). Keep both somewhere safe, and keep them private: the keys open the database. Back up while the app runs:

```bash
docker compose exec -T db sh -c "pg_dump -U postgres --clean --if-exists -f /tmp/backup.sql pension"
docker compose cp db:/tmp/backup.sql backup.sql
docker compose cp db:/run/pension keys
```

If `keys` already exists from an earlier backup, move it away first, or the new copy lands inside it.

Restore on the same installation (this replaces what the app holds now; the keys have not changed):

```bash
docker compose stop app
docker compose cp backup.sql db:/tmp/backup.sql
docker compose exec -T db sh -c "psql -U postgres -d pension -v ON_ERROR_STOP=1 -q -f /tmp/backup.sql"
docker compose up -d
```

Restore on a new computer, or after `docker compose down -v`: put `backup.sql` and the `keys` folder into this folder, then put the keys in place **before the first start**, because the database takes its passwords from them when it is created:

```bash
docker compose create
docker compose cp keys/. secrets:/run/pension/
docker compose up -d
```

Wait until <http://localhost:3174> answers, then run the four restore commands above. You sign in with the password from the backup. Without the keys the backup still restores on a new installation's own keys, but a stored broker key cannot be read any more (enter it again) and everyone is signed out.

## Optional features

The AI adviser uses Ollama as soon as it finds it running with a model installed; everything else is off until you set it. When one is off, the app says so and everything else keeps working. Put the settings in a file named `.env` next to `docker-compose.yml` (see `.env.example`).

| Feature | Setting | What leaves your computer |
|---|---|---|
| AI adviser with a local model | [Ollama](https://ollama.com) running on this computer; `OLLAMA_MODEL` optional | nothing |
| AI adviser with Anthropic or OpenAI | `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` | the chat text and a summary of your numbers go to that company |
| Share price updates | `FINNHUB_API_KEY` | the ticker symbols you hold go to finnhub.io |
| Trading 212 sync | a read-only API key and its secret, entered under Settings | requests to Trading 212; both are stored encrypted |
| Interactive Brokers sync | `IBKR_GATEWAY_URL` of a Client Portal Gateway you run yourself | requests to that gateway |

The Finnhub key is sent in the address of each request, as Finnhub requires. The app does not log it. Exchange rates are never fetched: where a second currency appears you type the rate yourself.

On Linux, Ollama listens on 127.0.0.1 only, which the container cannot reach. Start it so that it also listens on the address of the Docker bridge (for example `OLLAMA_HOST=172.17.0.1`). The app reaches it through `host.docker.internal` (set in `docker-compose.yml`); on rootless Docker or very old versions that name may not resolve, then set `OLLAMA_URL` to an address that does. Not tested on Linux.

Broker access is read-only: the app reads positions, balances and dividends. It never places orders.

## How the pension maths works

All figures live in one file, `src/lib/calculators/constants.ts`, each with its source address, the date it is valid from and a status (`confirmed`, `provisional`, `not-confirmed`). To update a year, change the value, the date and the source together.

- **German statutory pension**: monthly pension = Entgeltpunkte x Zugangsfaktor x Rentenartfaktor x aktueller Rentenwert. Results are at today's pension value, so they are comparable with today's prices. Not modelled: Grundrente, disability and survivors' pensions, child-raising credits, years in the former East before 2025, income tax.
- **UK State Pension**: the full new State Pension times qualifying years divided by 35, at least 10 years. The 35 hold for records that started after April 2016; an older, contracted-out record usually needs more. Not modelled: contracted-out deductions, living abroad.
- **Retirement gap and projection**: everything is in today's money. Inflation is taken out of investment returns, a pension that rises with inflation stays flat in the results, a fixed pension loses value, fees reduce the return, and different currencies are never added together (you give the exchange rate yourself).
- **Monte Carlo**: yearly returns are log-normal, the random numbers come from a seed, and the same seed and inputs give the same result. Saving and spending are taken at the end of each year, so the success rate is a little optimistic. A path that runs out of money stays at zero; success means money is left at the end of the plan.

## What was tested, and what was not

Automated, in `npm test` (every run, also on GitHub through `.github/workflows/ci.yml`):

- Pension maths against official worked examples, State Pension age dates, the best retirement age, gap analysis, Monte Carlo including the withdrawal-rate figure.
- Input validation of the API bodies, password hashing, tokens, stored session hashes, encryption of broker keys, rate limit address, login lockout (kept in the database).
- Every API route (except sign-in, sign-out, setup, health and the maths routes) answers 401 without a session and touches no data, and an id from another user is looked up with the caller's id or refused (`tests/unit/api-routes.test.ts`, with a mocked database).
- Edit and delete of goals, holdings, accounts, budget entries and categories and cash-flow entries: an edit follows the same rules as the create form, another user's row answers 404 and stays unchanged, a delete only removes your own row. The display currency: saved per user, only listed currencies accepted, totals add up one currency.
- No page or component only writes a failed call to the console, and every call goes through one helper that turns a failure into a plain message.
- The request proxy: host check, CSRF origin check (also for API paths that look like files), sign-in redirect, security headers with a per-request script nonce.
- No colour is written outside the theme file, no cream or terracotta values, one font, and the broker code never places orders.

By hand, with scripts that need a running stack:

- A start from an empty Docker volume with a plain `docker compose up -d`: migration, generated secrets, demo household or own login.
- `node scripts/check-pages.mjs`: every page opens without console errors, failed requests or sideways scrolling at 1280, 768 and 390 pixels wide, the menu shows all pages, and each calculator answers.
- `node scripts/check-isolation.mjs`: against the real database one user cannot read, change or delete another user's records, and bad input is refused with 400.
- Back up and restore with the commands in "Back up and restore", in Windows PowerShell 5.1, PowerShell 7, Command Prompt and Git Bash: on the same installation, and on a fresh installation with and without the `keys` folder (sign-in and data came back each time).

Not tested: other operating systems, a real Trading 212 or Interactive Brokers account, the Anthropic, OpenAI and Finnhub options, upgrading from an earlier database, and any screen of Property, Healthcare, Estate and Places to retire beyond the page check (about 4,000 lines of components have no unit tests). The German pension value for July 2027 is not yet announced officially. For April 2027 GOV.UK published [proposed UK rates](https://www.gov.uk/government/publications/benefit-and-pension-rates-2027-to-2028/proposed-benefit-and-pension-rates-2027-to-2028) on 11 November 2026 (full new State Pension 250.70 a week); they are not final. Neither is in the figures.

## Develop

```bash
npm ci --include=dev
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db migrate
docker compose exec db sh -c "cat /run/pension/postgres_password"   # then fill .env from .env.example
npx prisma generate
npm run dev                  # http://localhost:3174
npm run typecheck
npm run lint
npm test                     # unit tests
node scripts/check-pages.mjs      # opens every page in a headless browser (needs a running stack)
node scripts/check-isolation.mjs  # one user cannot read another's records
```

## Layout

| Path | Contents |
|---|---|
| `src/theme/tokens.ts` | The one file with all colours, radii, spacing and the font. Restyle here. |
| `src/lib/calculators/` | The maths: pure functions, no database, no screens |
| `src/lib/overview.ts`, `overview-types.ts` | The data the Overview page shows |
| `src/components/overview/OverviewView.tsx` | The Overview page's look |
| `src/app/` | Pages and API routes |
| `prisma/` | Database schema and its migrations |
| `docker/`, `database/` | Start scripts of the containers |
| `tests/unit/` | Automated tests |
| `scripts/` | Page check and isolation check |

## Licence

MIT, copyright 2026 The Idea Engine. Fonts and libraries keep their own licences: see `THIRD_PARTY_LICENSES.md`.

## Help and more apps

Faults, questions and ideas: [open an issue](https://github.com/theideaengine/theideaengine/issues/new/choose). Issues are public, so leave out private data. Security problems: see [`SECURITY.md`](SECURITY.md).

More from The Idea Engine, all free and running on your own PC:

- [Spending tracker](https://github.com/theideaengine/spendtrack): bank statements in, a clear month out
- [Trading desk](https://github.com/theideaengine/trading): stock research, a portfolio and a trade journal
- [Picture Studio](https://github.com/theideaengine/picture-studio): pictures and video on your own graphics card, on top of ComfyUI

How the apps were built: [theideaengine.net/blog](https://theideaengine.net/blog/)
