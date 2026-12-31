# GlobeTrotter

GlobeTrotter is a web app for planning a trip through several cities: choose the cities and nights, put activities on days, keep an eye on the cost and share the finished plan.

## What it does

- **Trips:** cities in order, each with a number of nights. Dates follow the order and the nights. Stops can be reordered by dragging or with buttons.
- **Travel between cities:** distance and a rough estimate of the time by car, train or flight. Your own times and cost can be entered.
- **Day by day:** activities on a day, with or without a time, in timeline, list and calendar views.
- **Places:** sights, museums, restaurants and parks around any town, with opening hours where known, from Geoapify. They are looked up when someone who is logged in and has confirmed their email opens a city for the first time, then saved for 90 days. Free pictures come from Wikimedia, with their author and licence.
- **Catalogue:** about 65,000 towns from all over the world to plan with, 39 of them with a description, a small list of activities (you can add your own) and 12 ready-made trips that can be copied into a private trip. Cities and ready-made trips can be saved.
- **Budget:** rough estimates for rooms and food, your own expenses, an optional target and charts. Trips can use other currencies, with exchange rates from the European Central Bank.
- **Map:** the route and the planned places on an OpenStreetMap map.
- **Check:** what may go wrong on a trip, worst first: days that are too full, plans that overlap or are outside opening hours, public holidays, travel that does not fit, days without plans, the budget and the 90 days in the Schengen area. Findings can be dismissed. Visas and entry rules are not checked, only linked to.
- **Planning together:** invite up to 19 others by a link or email that works for 7 days, to change the plan or only view it. Everyone can suggest ideas and vote, and keep a private budget that nobody else on the trip can see. Changes by others appear within half a minute.
- **Trip assistant (optional):** answers questions about a trip and suggests changes, which happen only when someone who can edit applies them. It uses a language model of a provider that you choose, and may be wrong.
- **Sharing:** publish a trip to get a link. Visitors see the plan without expenses, target budget, activity notes, times and costs of travel or email addresses, and can copy it with a free account.
- **Languages:** English, Spanish, French and Hindi. The browser's language is used until another is chosen, which a cookie keeps, and for emails the account. **The translations are machine-made and need checking by someone who speaks the language.** Privacy policy and terms are only in English, the language they were written in. Town names, the catalogue's texts and what people type are not translated.
- **Accounts:** email confirmation, password reset, profile settings and account deletion.
- **Admin:** an overview, users, cities and ready-made trips.

City costs (one value per country for most towns), activity prices and guide prices are rough estimates. Places from Geoapify have no price: the app says that it is unknown until someone enters one. Nothing is booked or sold.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL 17 with Drizzle, Better Auth, Zod, TanStack Query, dnd-kit, next-intl, Nodemailer, Leaflet, Recharts, Three.js, Vitest and Playwright.

## Run it on your computer

You need Node.js 22 (22.22.2 or newer) and Docker.

```bash
npm install
cp .env.example .env.local
npm run db:up        # PostgreSQL in Docker, on port 5433
npm run db:migrate   # create the tables
npm run db:seed      # catalogue and example data, about 10 seconds
npm run dev
```

Places to visit need a free key from Geoapify in `GEOAPIFY_API_KEY` (step 4 of the deployment). Without it everything else works. The same goes for the trip assistant and the `ASSISTANT_` settings (step 5).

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

GitHub Actions runs the type check, lint, tests, build, `npm audit` and browser tests on every push. The browser tests run with the security headers on and fail if the content security policy blocks anything.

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
| `npm run catalogue:load` | Add or update the cities, towns, activities, ready-made trips and example trip; safe to repeat |
| `npm run release:prepare` | Update the database for a release; only Vercel's build runs it |
| `npm run make-admin -- <email>` | Make an existing account an admin |

## Texts and languages

Every text of the interface and of emails is in `messages/`, one set of files for each language (`en.trip.json`, `fr.trip.json`, …). English is the source. A test fails if a language misses or adds a key or changes a placeholder. `en.legal.json`, the body of the legal pages, is only in English. A new language needs its files, an entry in `lib/domain/locale.ts`, a format tag in `lib/client/format.ts`, its name for the assistant in `lib/server/assistant/service.ts`, a database migration for the accounts' check and, for the assistant's guard, words in `lib/server/assistant/official.ts`.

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
| `messages/` | Interface text. `en.json` goes to every page; each other file only to the pages or tabs that show it, which add it with `components/texts`. `en.server.json` (legal pages and emails) is never sent |

## Deployment

The site runs on Vercel, with Supabase as a plain PostgreSQL database and Gmail for sending email. The free plans are enough: Vercel's is for non-commercial use only, and Supabase's holds 500 MB and pauses a database after about a week without use, which the daily exchange rates prevent. Names of menus on other sites may have changed a little since this was written.

Keep every password and key from these steps in a password manager. Never put one in this repository, which is public.

### 1. Database (Supabase)

1. Sign up at <https://supabase.com> and create a project. Choose the region **South Asia (Mumbai)**, because the website's server is there too, and PostgreSQL 17. Use a long database password of only letters and digits, because it becomes part of an address.
2. In the project settings, turn the **Data API** off. The app does not use it.
3. Select **Connect** and copy two addresses, putting your password in place of `[YOUR-PASSWORD]`:
   - **Transaction pooler** (port 6543): this is `DATABASE_URL`.
   - **Session pooler** (port 5432): this is `DIRECT_URL`.
4. In the database settings, under **SSL configuration**, download the certificate. Open the file in a text editor. All of its text, with the lines `BEGIN CERTIFICATE` and `END CERTIFICATE`, is `DATABASE_CA`.

### 2. Email (Gmail)

1. Create a Google account only for the site and turn on 2-Step Verification.
2. Create an app password at <https://myaccount.google.com/apppasswords>. It has 16 letters; leave out the spaces.

Gmail limits how many emails an account may send a day (about 500), so the app stops at 400, of which invitations may take 100. Any other provider with SMTP works too.

### 3. Error reports (Sentry, optional)

Create an account at <https://sentry.io> with its data in the European Union, and a project of the type Next.js. Skip the installation steps and copy only the **DSN**. In the project's security settings, turn on **Prevent Storing of IP Addresses**. Sentry emails you when something breaks. Without Sentry, also take it out of the privacy page (in `messages/en.server.json`).

### 4. Places to visit (Geoapify, optional)

1. Sign up at <https://www.geoapify.com>. The free plan needs no payment card and has 3,000 credits a day. Looking up a new city costs 5, and the app stops at 2,500 a day, and at 20 new cities a day for each person and 60 for each network address. It keeps at most 150,000 places (about 100 MB); after that, those that were looked up first and that no trip uses make room for new ones.
2. Create a project. Its API key is `GEOAPIFY_API_KEY`. If the key can be limited to certain websites, leave that off: the site's server uses it, not browsers.
3. Before you make the site known, ask Geoapify's support by email two things: whether the free plan allows a public website like yours, also if it ever earns money, and whether places may be stored for 90 days and longer in trips. Their pages allow both, storing with credit and commercial use "with some limitations", without saying which.

Without a key, cities have no suggestions beyond the few in the catalogue. Pictures come from Wikimedia, which needs no key. It asks programs to name a contact address in their requests. `HEADERS` in `lib/server/places/photos.ts` has only a general name; add the address of your site there if Wikimedia refuses requests.

### 5. Trip assistant (optional)

Without a key, the assistant is not shown anywhere.

1. Choose a provider whose API has the widely used `/chat/completions` address with a bearer key, JSON answers (`response_format`) and a free plan without a payment card. Several exist, and their free plans change often, so compare what they offer now.
2. **Read its terms before you use it**, above all what it does with questions sent on the free plan. Many providers use those to train their models or let people read them, and some do not allow free use for a public website or for visitors from Europe. Questions of your visitors and their plans go there. If you do not agree with that, leave the assistant off.
3. Create a key. Set `ASSISTANT_API_KEY`, `ASSISTANT_MODEL` (the name of a model, as the provider writes it) and `ASSISTANT_BASE_URL` (the address up to, but without, `/chat/completions`; it often ends in `/v1`). A small, quick model is enough: each provider gets 20 seconds.
4. A second provider can take over when the first one fails, is too slow or has had enough for the day. Set the same three with `ASSISTANT_FALLBACK_` in front. The same terms apply to it.
5. Each person can ask 20 questions a day (5 while their account is less than a day old), each network address 60 and everyone together 500 a day and 10 a minute. An IPv6 network of the size /48 counts as one address. Set `ASSISTANT_DAILY_LIMIT` and `ASSISTANT_MINUTE_LIMIT` to what your provider's free plan allows. One question is one request, or one to each provider if the first fails, and up to about 8,000 tokens for a large trip.
6. Name the providers on the privacy page (`legal.privacy.sections.assistant` in `messages/en.server.json`).

The site sends the question, the last three with their answers, and the plan without names of people, email addresses, notes, times, opening hours and money. It checks every suggestion, and only a person can apply it. **Whether a question is off topic is mostly up to the model**, which is told to refuse such questions: the site itself only stops answers that look like programs or web pages. Someone who tries can get other answers, and the limits above are what keeps that small. For visas and health the site also looks for words in the main European and Asian languages, and for safety in those of the site, but no such list is complete. Web addresses in answers are masked. If the assistant says that it cannot answer, look for `assistant_failed` in the logs: 401 or 403 means a wrong key, 404 often a wrong address or model, 429 that the plan is used up.

### Booking links (optional)

The links of a trip to Booking.com, GetYourGuide, Google Flights, Google Maps and Rome2rio need no setting. To earn from the first two, open an affiliate account there yourself and put its id into `BOOKING_AFFILIATE_ID` or `GETYOURGUIDE_PARTNER_ID`. The site then says that it may earn a commission. Read each programme's terms first. **Earning money is commercial use, which Vercel's free Hobby plan does not allow**: move to a paid plan or another host before you set an id.

Press each kind of link once on the live site: the sites can change the form of their search addresses (`lib/domain/booking.ts`), which the tests cannot see.

### 6. Protect the live version (GitHub)

Vercel puts whatever is on `master` live at once, also when a test fails. This rule keeps changes away from `master` until the tests have passed. Set it up before the first deployment.

1. The tests must have run once, or GitHub does not know their names: push any branch and wait until **Actions** shows a finished run of **CI**.
2. On GitHub, open **Settings** of this repository, then **Rules**, **Rulesets**. Select **New ruleset**, **New branch ruleset**.
3. Name it `Protect master` and set **Enforcement status** to **Active**. Leave the **Bypass list** empty, so that the rule counts for you too.
4. Under **Target branches**, select **Add target**, **Include default branch**. It must show `master`.
5. Leave **Restrict deletions** and **Block force pushes** ticked, and also tick:
   - **Require a pull request before merging**. Keep **Required approvals** at **0**, because you cannot approve your own pull request, and leave the options below it unticked.
   - **Require status checks to pass**. Tick **Require branches to be up to date before merging**. Then select **Add checks**, type `checks` and choose it, and do the same with `browser`. If GitHub shows where they come from, it is **GitHub Actions**.
6. Select **Create**.

From now on, push changes to another branch and open a pull request. It lists the two as **CI / checks (push)** and **CI / browser (push)**, and the merge button works once both are green. If one stays at "Waiting for status to be reported", its name in the rule is wrong: it must be exactly `checks` or `browser`, the names of the jobs in `.github/workflows/ci.yml`.

### 7. Website (Vercel)

1. Sign up at <https://vercel.com> with your GitHub account, choose the Hobby plan and import this repository. Vercel puts the default branch, `master`, live. Leave the build settings alone; they are in `vercel.json`.
2. Before the first deployment, add these environment variables. Tick **Production** only, for every one of them.

   | Name | Value |
   | --- | --- |
   | `APP_URL` | `https://<project name>.vercel.app`, without a `/` at the end |
   | `DATABASE_URL`, `DIRECT_URL`, `DATABASE_CA` | From step 1 |
   | `AUTH_SECRET` | A random text, for example from `openssl rand -hex 32` |
   | `CRON_SECRET` | Another random text, made the same way |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `465` |
   | `SMTP_USER` | The whole Gmail address |
   | `SMTP_PASS` | The app password from step 2 |
   | `MAIL_FROM` | `GlobeTrotter <the Gmail address>` |
   | `CONTACT_EMAIL` | An address you read. Everyone can see it, on the privacy and terms pages and in emails |
   | `SENTRY_DSN` | From step 3, or leave it out |
   | `GEOAPIFY_API_KEY` | From step 4, or leave it out |
   | `ASSISTANT_BASE_URL`, `ASSISTANT_API_KEY`, `ASSISTANT_MODEL` | From step 5, or leave them out |
   | `ASSISTANT_FALLBACK_BASE_URL`, `ASSISTANT_FALLBACK_API_KEY`, `ASSISTANT_FALLBACK_MODEL`, `ASSISTANT_DAILY_LIMIT`, `ASSISTANT_MINUTE_LIMIT` | From step 5, or leave them out |

3. Select **Deploy**. Every release first updates the tables and the catalogue, then builds the site. If anything fails, nothing goes live and the old version stays; the build log says why. Release stage 2 (places and unknown prices) at a quiet time and reload any tabs you have open afterwards, because the old version saves unknown prices as 0.
4. If Vercel gave the site another address, correct `APP_URL` and deploy again. Every changed variable needs a new deployment.

### 8. Check it

1. `https://<address>/api/v1/health` answers `{"ok":true}`. A free uptime service can check that address and email you when it fails.
2. Sign up on the site. The confirmation email arrives. Ask for a password reset too.
3. In Vercel, under **Observability** and **Schedules**, run `exchange-rates` once. It must succeed. After that it runs daily between 16:30 and 16:45 UTC. This is a beta feature of Vercel; if it is not there, any scheduler can send `GET /api/v1/jobs/exchange-rates` with the header `Authorization: Bearer <CRON_SECRET>`.
4. Log in, open **Explore destinations**, search a town that is not famous and select **Activities**. The tests only use made-up answers, so check this with real ones:
   - Places with a name appear within a few seconds, of several types and not only restaurants, with "Powered by Geoapify" below them. Opened again, they are there at once.
   - Geoapify's own statistics show 5 credits for it, not more.
   - A town without a picture gets one, or stays without. Opened again after a minute, some places have pictures too. Each has a credit that leads to its page at Wikimedia Commons.
   - If the app says that places cannot be looked up, look for `places_failed`, `places_full` or `photos_failed` in Vercel's logs.
5. With the trip assistant switched on, open **Assistant** on a trip, ask which days are full and ask for a city to be added. The tests only use made-up answers, so check that real ones make sense, that nothing changes before you select **Apply**, and that a question about something else is refused.
6. Read the privacy and terms pages. They are drafts and you are responsible for them. Once you agree with them, remove the text `legal.draft` from `messages/en.server.json` and the line that shows it from `components/legal/LegalPage.tsx`.

### 9. Make yourself an admin

Sign up on the site and confirm your email address. Then open the **SQL Editor** in Supabase and run this with your address, in small letters:

```sql
update app.users set role = 'admin' where email = 'you@example.com' and email_verified returning email, role;
```

It must show one line. `npm run make-admin -- <email>` does the same from a computer with `DIRECT_URL` and `DATABASE_CA` in `.env.local`.

### 10. Backups

Supabase's free plan makes none, so `.github/workflows/backup.yml` makes one every night and keeps it for 14 days. Anyone can download it from this public repository, so it is encrypted, and only the passphrase protects it.

1. Make a passphrase with `openssl rand -hex 32` and keep it in your password manager. **Without it the backups are useless**, and nobody can recover it.
2. On GitHub, under **Settings**, **Secrets and variables**, **Actions**, add the repository secrets `DIRECT_URL`, `DATABASE_CA` and `BACKUP_PASSPHRASE`.
3. Under **Actions**, **Backup**, select **Run workflow**. It must succeed and show a file under **Artifacts**. The workflow is there once it is on the default branch.

GitHub emails you when a backup fails. It also switches the nightly run off after 60 days without any change to the repository; turn it on again under **Actions**, **Backup**.

### 11. Restore a backup

You need Docker and a copy of this repository. Try it once before you rely on it.

1. On GitHub, open a run of **Backup**, download the artifact and unzip it. Put `globetrotter.dump.gpg` into the folder of this repository, and do not commit it.
2. Supabase's free plan allows two active projects. If you have a second one for previews, pause it first (in its settings, under **General**), or delete it if you do not need it any more. Never pause or delete the live one to make room.
3. Create a **new** Supabase project as in step 1. The restore refuses a database that holds the app already.
4. In a terminal in that folder (on Windows, WSL), with the values of the new project:

   ```bash
   export DIRECT_URL='<session pooler address of the new project>'
   export DATABASE_CA="$(cat <downloaded certificate file>)"
   read -rs BACKUP_PASSPHRASE && export BACKUP_PASSPHRASE   # type or paste it, then press Enter
   docker run --rm -v "$PWD:/work" -w /work -e DIRECT_URL -e DATABASE_CA -e BACKUP_PASSPHRASE \
     postgres:17 bash scripts/restore.sh globetrotter.dump.gpg
   ```

   It says how many accounts, trips and cities it restored, and that search works.
5. Put the new addresses into Vercel and into the GitHub secrets, and deploy again.
6. Accounts deleted after the backup was made are back. Delete them again; the privacy policy promises it.

### Previews of other branches (optional)

Vercel also builds every other branch. With all variables ticked for Production only, as above, a preview gets no database: it is built, but its server does not start and it cannot be used.

For previews that work, create a second Supabase project and add all variables again with its values, ticked for **Preview** only. A preview cannot change production by mistake: each production release puts a mark on its database, and the build of a preview stops before it changes anything if either of its addresses leads to a database with that mark. Make the first production release before you set up previews.

### Going back

In Vercel, open an earlier deployment and choose **Instant Rollback**. The database is not rolled back, so a migration must always work with the version before it too.

## Credits

- Map data and tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Towns: [GeoNames](https://www.geonames.org), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Shortened, with costs added. `scripts/buildTowns.ts` makes the file.
- Price levels: [World Bank, International Comparison Program](https://www.worldbank.org/en/programs/icp), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Country costs are scaled from them, against our own estimate for India. `scripts/buildPriceLevels.ts` makes `lib/data/priceLevels.ts`.
- Indian bus fares: [Uttarakhand Transport Corporation](https://utconline.uk.gov.in/Fare.aspx).
- Places to visit: Powered by [Geoapify](https://www.geoapify.com/), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Public holidays: [date-holidays](https://github.com/commenthol/date-holidays), data under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Update the package now and then, because holidays change, and look again at the countries that `lib/server/check/holidays.ts` calls incomplete. The countries of the Schengen area are listed in `lib/domain/check.ts`.
- Exchange rates: [European Central Bank](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html).
- Pictures: [Unsplash](https://unsplash.com), and [Wikimedia Commons](https://commons.wikimedia.org) with the author and licence beside each.
- Fonts: Urbanist, Gilda Display, Noto Sans Devanagari and Noto Serif Devanagari, under the [SIL Open Font License](https://openfontlicense.org), served by the site itself from their [Fontsource](https://fontsource.org) packages.
- The drawings of places and the globe's outlines of the land were made for this site. They decorate and are not maps.

## Your own photos

The site paints its own pictures of cities. To show photographs instead, add files named after the city (`webp`, `avif`, `jpg` or `png`) and build again. Use only pictures you have the right to use.

| File | Shown |
| --- | --- |
| `public/hero/rome.webp`, `tokyo.webp`, `paris.webp` | The first screen of the landing page, about 2400×1600 |
| `public/cities/<city-key>.webp` | City cards and city pages, about 1200×1500 |
