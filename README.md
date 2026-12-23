# GlobeTrotter

GlobeTrotter is a web app for planning a trip through several cities: choose the cities and nights, put activities on days, keep an eye on the cost and share the finished plan.

## What it does

- **Trips:** cities in order, each with a number of nights. Dates follow the order and the nights. Stops can be reordered by dragging or with buttons.
- **Day by day:** activities on a day, with or without a time, in timeline, list and calendar views.
- **Catalogue:** 39 cities, a small list of activities (you can add your own) and 12 ready-made trips that can be copied into a private trip. Cities and ready-made trips can be saved.
- **Budget:** rough estimates for rooms and food, your own expenses, an optional target and charts. Trips can use other currencies, with exchange rates from the European Central Bank.
- **Map:** the route on an OpenStreetMap map.
- **Sharing:** publish a trip to get a link. Visitors see the plan without expenses, target budget, activity notes or email addresses, and can copy it with a free account.
- **Accounts:** email confirmation, password reset, profile settings and account deletion.
- **Admin:** an overview, users, cities and ready-made trips.

City costs, activity prices and guide prices are rough estimates. Nothing is booked or sold.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL 17 with Drizzle, Better Auth, Zod, TanStack Query, dnd-kit, next-intl, Nodemailer, Leaflet, Recharts, Three.js, Vitest and Playwright.

## Run it on your computer

You need Node.js 22 (22.22.2 or newer) and Docker.

```bash
npm install
cp .env.example .env.local
npm run db:up        # PostgreSQL in Docker, on port 5433
npm run db:migrate   # create the tables
npm run db:seed      # catalogue and example data
npm run dev
```

Open <http://localhost:3000>. Without SMTP settings, emails are printed in the terminal, including confirmation and password reset links.

`db:seed` creates two made-up accounts, only in a database on your own computer:

| Email | Password | Role |
| --- | --- | --- |
| `traveller@example.test` | `local-only-password` | traveller |
| `admin@example.test` | `local-only-password` | admin |

## Tests

```bash
npm run db:up
npm test
```

The tests empty the database they use. That is `TEST_DATABASE_URL`, by default `globetrotter_test` in the Docker database. Never point it at data you want to keep.

Browser tests go through the whole app at desktop and phone size, check accessibility and how much script pages load. They start the production build with a mail server of their own, and empty the database `globetrotter_e2e`:

```bash
npx playwright install chromium   # once
npm run build
npm run e2e
```

`E2E_DATABASE_URL` uses another database, whose name must end in `_e2e`. `E2E_CHROMIUM_PATH` uses a Chromium that is installed already.

GitHub Actions runs the type check, lint, tests, build, `npm audit` and browser tests on every push.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build and server (the server needs the SMTP settings and `CRON_SECRET`) |
| `npm run typecheck` | Type check |
| `npm run lint` | Lint; any warning fails |
| `npm test` | Tests |
| `npm run e2e` | Browser tests of the last build |
| `npm run db:up` | Start the local database |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:generate` | Write a migration after changing the schema |
| `npm run db:seed` | Load example data, local database only |
| `npm run catalogue:load` | Add or update the cities, activities, ready-made trips and example trip; safe to repeat |
| `npm run make-admin -- <email>` | Make an existing account an admin |

## Layout

| Folder | Contents |
| --- | --- |
| `app/` | Pages, and API routes under `app/api` |
| `components/` | Screens and interface parts |
| `e2e/` | Browser tests |
| `lib/domain/` | Date, itinerary, money and budget rules |
| `lib/server/` | Database, permissions and server rules |
| `lib/client/` | Loading and saving in the browser |
| `lib/data/` | Catalogue data |
| `messages/en.json` | Interface text |

## Deployment

The app is meant to run on Vercel, with Supabase used as plain PostgreSQL.

1. Create a Supabase project. The app keeps its tables in the `app` schema and does not use Supabase's data API, so switch that API off.
2. Set the variables listed in [`.env.example`](.env.example) in the Vercel project. `DATABASE_URL` is the connection the app uses and `DIRECT_URL` the direct one for migrations. In production the SMTP settings and `CRON_SECRET` are required too.
3. With `DIRECT_URL` pointing at that database, run `npm run db:migrate` and then `npm run catalogue:load`.
4. Have a scheduler call `GET /api/v1/jobs/exchange-rates` once a day with the header `Authorization: Bearer <CRON_SECRET>`. Until then, the rates shipped with the app are used.

## Credits

- Map data and tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Exchange rates: [European Central Bank](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html).
- Pictures: [Unsplash](https://unsplash.com).
