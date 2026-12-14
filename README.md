# Daybook

A private daily log for food, activity, sleep, self care, reading, cycle, medicines, body measurements and money.

- **backend/**: NestJS API with Prisma and PostgreSQL. Sign-in, each user's data and photos.
- **frontend/**: the new app, built with Next.js, TypeScript and Tailwind CSS.
- **legacy-frontend/**: the original screens as plain HTML, CSS and JavaScript. The backend serves them locally when `FRONTEND_DIR` is not set; the deployed image serves the new app instead.
- **docker-compose.yml**: the local PostgreSQL database and mail catcher.

## The new app

Every section is built in the new app: Today, Body and weight, Food, Activity, Sleep, Self care, Books, Cycle, Medicines, Screen time, Progress, and Plan and goals. Each one has its own database tables, typed API endpoints and React screens.

The original app is still served by the backend until the new app is deployed. It keeps each section as JSON records in the `Document` table. To copy an account from those records into the new tables, run this once per account:

```bash
cd backend
npm run data:migrate -- you@example.com
```

It can be run again safely. Day-by-day records are matched on their date, and lists such as routines, medicines and books are only filled while they are still empty. The original records are left untouched.

How a section is laid out in the new app, using weight as the example:

- `backend/src/weight/`: module, controller, service and DTOs.
- `backend/prisma/schema.prisma`: the `WeightEntry` model.
- `frontend/src/features/weight/`: the data hooks and the chart.
- `frontend/src/app/(app)/body/page.tsx`: the screen.

## Run it locally

You need Node 20 or newer and Docker Desktop.

```bash
# 1. Start the database (port 5433) and the mail catcher (http://localhost:8026)
docker compose up -d

# 2. Set up and start the backend (port 4000)
cd backend
cp .env.example .env        # then edit .env, see below
npm install
npx prisma migrate dev      # creates the tables
npm run start:dev

# 3. In a second terminal, start the new app (port 3000)
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

- New app: http://localhost:3000
- Original app: http://localhost:4000

The new app passes every `/api` request through to the backend (see `frontend/next.config.ts`), so the browser only talks to one address and the sign-in cookie works without extra setup.

## Settings (`backend/.env`)

| Setting | What it is |
|---|---|
| `APP_URL` | Where the backend runs. Google sends people back to `<APP_URL>/api/auth/google/callback`. |
| `FRONTEND_URL` | Where the screens are, when not on `APP_URL`. Locally this is the new app, `http://localhost:3000`, so Google sign-in and emailed links land there. Empty means `APP_URL`. |
| `JWT_SECRET` | A long random string (32+ characters) that signs the session cookie. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From Google Cloud, see below. |
| `ALLOWED_EMAILS` | Optional. Comma-separated email addresses that may sign in or create an account. Empty allows anyone. |
| `ALLOW_REGISTRATION` | `false` stops new email-and-password accounts. Existing accounts still sign in. |
| `TEST_USER_EMAIL`, `TEST_USER_PASSWORD`, `TEST_USER_NAME` | The local test account made by `npm run seed:test-user`. |

## Test account

For trying the app locally, create a test account from the values in `backend/.env`:

```bash
cd backend
npm run seed:test-user
```

Sign in with `TEST_USER_EMAIL` and `TEST_USER_PASSWORD`. Running the command again resets the password to the value in `.env`. Locally, every email the app sends is caught by Mailpit, so nothing reaches the real address. Do not use a public throwaway inbox for a deployed app: anyone can read its reset links.

## Signing in

There are two ways to sign in, and one account can use both.

- **Email and password.** "Create account" on the sign-in screen. Passwords are at least 8 characters and are stored as scrypt hashes, never as text.
- **Google.** Appears once the Google settings below are filled in.

How the two fit together:

- An account made with Google can add a password later, from "Set a password" in the side menu.
- Signing in with Google using the same email as a password account joins them into one account.
- A password account's email is not proven until Google confirms it. The first time Google does, any password set before that is removed, so nobody who registered your email first can keep a way in. Set a new one from the side menu.
- Changing a password signs out every other device.
- Sign-in routes allow 10 tries a minute per address.

**Forgot password.** "Forgot password?" on the sign-in screen emails a link that works once, for one hour. Choosing a new password signs you in and signs out every other device. The form gives the same answer whether or not the address has an account.

**Email confirmation.** Creating an account sends a "confirm your email" link, valid for 24 hours. The app works before you confirm; the side menu shows "Confirm my email" until you do.

The links carry their secret after the `#` in the address, so it is never sent to the server in a page address. Only a hash of each secret is stored.

## Email

In development, the Mailpit container catches every email. Read them at http://localhost:8026.

For real email, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` in `backend/.env` to your mail service (for example Gmail with an app password, Resend, Brevo or Amazon SES). Port 465 uses TLS from the start; other ports upgrade with STARTTLS. If `SMTP_HOST` is empty, emails are printed in the backend log in development and not sent in production.

## Set up Google sign-in

1. Go to https://console.cloud.google.com/apis/credentials and create a project.
2. Configure the OAuth consent screen (External, add your own email as a test user).
3. Create credentials, **OAuth client ID**, type **Web application**.
4. Add this authorised redirect URI: `http://localhost:4000/api/auth/google/callback`
5. Copy the client ID and client secret into `backend/.env`, then restart the backend.

## Deploy for free (Render and Neon)

The app runs as one Docker image (see `Dockerfile`). `render.yaml` describes the Render service.

The image builds the new app with `npm run build:static`, which makes plain files in `frontend/out`, and the backend serves them from the same address as the API (`FRONTEND_DIR`). Next.js puts a few small scripts inside each page; the build lists their hashes in `csp-hashes.json`, and the backend's Content-Security-Policy allows exactly those.

**After the first deploy of the new app**, copy each account's records from the original app into the new tables, once, from your machine:

```bash
cd backend
DATABASE_URL="<neon connection string>" npm run data:migrate -- you@example.com
```

Until then that account looks empty in the new app. Nothing is lost: the original records are left as they are.

1. **Database.** Create a project at https://neon.tech. Copy the connection string with connection pooling switched off.
2. **App.** At https://render.com choose New, Blueprint, and pick this repository. Render reads `render.yaml`.
3. **Settings.** Fill in the values Render asks for:

| Setting | Value |
|---|---|
| `DATABASE_URL` | The Neon connection string |
| `APP_URL` | The address Render gives the service, e.g. `https://daybook-xxxx.onrender.com` |
| `ALLOWED_EMAILS` | Your email, and any friends', comma separated |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From Google Cloud. Redirect URI: `<APP_URL>/api/auth/google/callback` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Your mail service. For Gmail: `smtp.gmail.com`, `465`, your address, an app password |

`JWT_SECRET` is generated by Render. Database migrations run on every deploy, and every push to `main` redeploys.

On the free plan the app sleeps after 15 minutes without visitors, so the first open afterwards takes up to a minute.

To load exported records into the hosted database, sign in on the live site once, then run the import from your machine with the Neon connection string:

```bash
cd backend
DATABASE_URL="<neon connection string>" npm run data:import -- you@example.com ../data-export
```

## How data is stored

- `User`: one row per Google account.
- `Profile`, `DayLog`, `WeightEntry`, `Measurement`, `DietSlot`, `Meal`, `PlanDay`, `ExerciseLog`, `ActivityLog`, `Routine`, `RoutineCheck`, `Medicine`, `DoseCheck`, `Book`, `BookNote`, `Photo`: one table per kind of record, used by the new app.
- `FinanceSettings`, `AccountType`, `Account`, `Category`, `Transaction`, `TransactionEvent`, `Budget`, `Debt`, `Bill`: the Money section. See below.
- `Document`: the original app's JSON records, one per user, collection and id.
- `StoredFile`: uploaded photos, stored in the database itself (up to 150 MB per account).

Every API route reads the signed-in user from the session cookie and only touches that user's rows.

## API

| Route | Purpose |
|---|---|
| `POST /api/auth/register` | Create an account with email and password |
| `POST /api/auth/login` | Sign in with email and password |
| `POST /api/auth/password` | Set or change the password (signed in) |
| `POST /api/auth/forgot` | Email a password reset link |
| `POST /api/auth/reset` | Choose a new password from an emailed link |
| `POST /api/auth/verify`, `POST /api/auth/verify/resend` | Confirm the email address, or send the link again |
| `GET /api/auth/google` | Start Google sign-in |
| `GET /api/auth/me` | The signed-in user |
| `POST /api/auth/logout` | Sign out |
| `GET, PATCH /api/profile` | Targets, goal and personal details |
| `GET /api/days, PATCH /api/days/:date` | The once-a-day log: water, steps, sleep, mood, cycle, screen time |
| `GET /api/weights, PUT, DELETE /api/weights/:date` | Weigh-ins |
| `/api/measure-types, /api/measurements` | Body parts and tape measurements |
| `/api/diet, /api/meals` | Diet plan and what was eaten |
| `/api/workout-plan, /api/exercise-logs, /api/activities` | Gym plan, exercises done, other activity |
| `/api/routines, /api/routine-checks` | Self-care routines and their daily ticks |
| `/api/medicines, /api/dose-checks` | Medicines and doses taken |
| `/api/books, /api/books/:id/notes` | Bookshelf and notes |
| `/api/photos` | Dated progress photos |
| `GET /api/finance/setup`, `PATCH /api/finance/settings` | Money: settings, account types, accounts with balances, categories and budgets |
| `/api/finance/account-types, /api/finance/accounts, /api/finance/categories` | Set them up; removing one that is in use archives it |
| `PUT, DELETE /api/finance/budgets/:categoryId` | A monthly limit for a category, or `overall` |
| `/api/finance/transactions` | List (with filters and search), add, change, delete, `/:id/restore`, `/:id/history` |
| `GET /api/finance/summary?from&to` | Income and spending by category and by day |
| `/api/finance/debts` | Loans, EMIs and money lent: list, add, change, delete (only with nothing recorded), `PUT /:id/closed` |
| `GET, POST /api/finance/debts/:id/entries` | Money moved against a debt: a repayment (principal plus interest) or more borrowed or lent |
| `/api/finance/bills?from&to` | Bills and EMIs every month: list (with whether each was paid in those dates), add, change, `DELETE` (stops one that was paid), `POST /:id/pay` |
| `POST /api/finance/accounts/:id/check` | Balance check: records the difference from what the account really holds as an adjustment |
| `GET /api/finance/payees` | Payees used most, with the category, account and amounts used last |
| `POST /api/finance/import/read`, `POST /api/finance/import` | Read an Excel or CSV file (up to 5 MB) into rows; add the checked rows, skipping ones already there |
| `GET /api/finance/export?from&to&kind&accountId&categoryId&tag&q` | An Excel workbook for those dates and filters: summary, transactions, months, categories, accounts and debts |
| `GET /api/docs/:collection` | Original app: list a collection's records |
| `PUT /api/docs/:collection/:id` | Create or replace a record |
| `DELETE /api/docs/:collection/:id` | Delete a record |
| `POST /api/files` | Upload a photo (JPG, PNG or WebP, up to 8 MB) |
| `GET /api/files/:id`, `DELETE /api/files/:id` | Read or delete a photo |
| `GET /api/health` | Health check |

## Money

Everything is set up by the person, from **Money, Accounts, categories, budgets and currency**:

- **Account types** such as Bank, Cash, Wallet or Savings. A type can be kept out of "available" money, for a reserve or savings pot. A type can be a **credit card**: card purchases are spending from the card, paying the card bill is a transfer from the bank, and a card balance below zero is shown as owed on cards, never as available.
- **Accounts**, each with an opening balance. Balances come from the opening balance and every transaction. An account can have a **savings goal** (an amount, what it is for, and a date); the overview shows the progress and about how much a month reaches it in time.
- **Balance check**, on an account's form: enter what the bank really shows and any difference is recorded as an `adjustment` transaction. It moves the balance but is never income or spending, and deleting it undoes the correction.
- **Categories and subcategories** for spending and income, each with a picture and colour. A new account starts with a suggested set, which can be changed or removed.
- **Monthly budgets**, for all spending or for one category with its subcategories.
- **Currency, number style** (such as 1,50,000) **and the day a month starts**: the 1st, a fixed day such as the 25th, or salary day, the last working day of the month (the Friday before when the month ends on a weekend). With salary day, each month runs from one payday to the day before the next and is named after the month the salary is for. It is stored as `monthStartDay` 0.

Only the kinds of transaction are fixed: spent, received, transfer, debt and adjustment. A transfer moves money between two accounts and never counts as spending.

Adding a transaction is quicker with:

- **Often**: the payees used most, which fill in the category, account and usual amount. Typing a known payee fills in the rest too. Rows made by bills and debts are left out.
- **Paste a bank or UPI message**: the amount, whether it is money in or out, the date and the payee are read from the text (`features/finance/readers.ts`), and a known payee such as "rapido rides" from a UPI handle becomes "Rapido".
- **Part was for someone else**: only your share counts as spending, and their share is added to what they owe you under Debts (a debt with that name is used, or one is started).
- **Is someone paying you back?**: money received from someone who owes you repays that debt instead of counting as income.

### Bills and safe to spend

**Money, Bills and EMIs** lists what comes regularly: every month on a due day (29 to 31 fall on the last day of shorter months), or every so many days from a first day, such as every Monday. A bill can be paid in parts: what is left this month stays set aside until it is all paid. A bill can be a loan's EMI: paying it repays the debt, split into principal and interest. Paying a bill adds the transaction and ticks the bill off for the month.

**Safe to spend**, on the overview, the bills screen and the home page (with the bills due in the next week), is the money available now less the bills not yet paid this month, with about how much a day that leaves until the month ends (payday, with a salary-day month).

### Import

**Money, Import from Excel or CSV** reads a workbook or a bank statement, guesses which column is the date, amount (or money out and money in), type, payee, category, account and note, and shows every row before adding it. Dates such as 14/12/2026, 14-Dec-26 and Excel day numbers are read with the day first. Transfers, totals and empty rows are skipped; categories and accounts are matched by name and added when missing. A row matching one already there (same day, kind, amount, account and payee) is skipped, so importing a file twice adds nothing.

### Debts and EMIs

**Money, Debts** keeps loans, EMIs and money lent apart from available money:

- A debt is either owed by the person (a loan, an EMI, money borrowed) or owed to them (money lent). It can start with an amount already owed, or with money paid into or out of an account now.
- Interest rate, instalment, due day and number of months are optional. The form can work out the usual instalment from the amount, rate and months.
- A repayment is split into principal and interest. The principal is a `debt` transaction: it moves money in the account but is never income or spending. The interest is an ordinary spending row (income, for money lent) in a category the person picks. For a loan with an instalment, the split is suggested from a month's interest on what is left.
- What is left = the amount at the start + more borrowed or lent − repaid. The screen shows the next due date and about how many instalments are left.
- Debt transactions appear in the transaction lists. They are deleted and restored like any other, but changed only from Debts. A debt with money recorded against it is closed rather than deleted.
- The overview shows "You owe" and "Owed to you" next to available money, and what is left after both.

### Dates, summaries and downloads

The overview, Transactions and Charts screens each pick their dates: **Month**, **Year**, **All time** or chosen **Dates**. Months and years follow the month start setting, so with salary day the year 2026 is the months named January to December 2026. For more than a month, a line gives the average spent and received a month (counted from the first month with anything in it) and the share of income kept.

Each screen downloads what it shows. On Transactions the download also keeps the search and the kind, account and category filters. The workbook starts with a Summary sheet (dates, filters, totals, averages, the biggest category, and today's available money and debts), and its Months and By category sheets are worked out from the same filtered transactions.

### Charts and Excel

**Money, Charts and Excel download** shows received against spent for the last 6 or 12 months, spending added up through a month against the overall budget, and where the month's money went. Each chart has a table view. The same screen downloads an Excel workbook for any dates, built by `exceljs` on the server.

Money is never lost by accident:

- Amounts are stored as exact decimals, never floating point.
- Deleting a transaction only marks it deleted; it can be restored from the Transactions screen.
- Every add, change, delete and restore is kept in `TransactionEvent`, with the values before and after and where the change came from (`app`, and later `assistant`). "Show every change" on a transaction lists them.
- Removing an account or category that transactions use archives it, so past months stay correct.

## Not included yet

The Claude features (diary mood, reading food or screenshots, summaries, suggestions) are left out of this version. Their buttons hide themselves when the feature is unavailable.
