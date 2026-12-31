# SchoolOS

A multi-tenant school management app built with **Next.js 15, TypeScript and Tailwind CSS**. Browser development and hosted deployments use MySQL 8 (`mysql2`). The standalone Android app runs SQLite on the device for offline school management. Android data does not automatically sync with MySQL or other devices. The interface uses a purple-led palette, pastel illustrated surfaces, EB Garamond headings and Figtree UI text. Original school illustrations are drawn in `src/components/SchoolIllustration.tsx`.

- **Local database & auth:** Browser development and hosted deployments store users, password hashes (`scrypt`), sessions, roles, permissions and school records in MySQL. The Android app stores them in a private on-device SQLite database. Zero Supabase or third-party auth platforms.
- **No Razorpay / no online payment gateway:** Accountants record offline fee receipts at the office counter inside atomic MySQL transactions with sequential receipt numbers, partial payments, refunds/reversals with mandatory reasons, printable receipts, and daily closing CSV exports.
- **Strict multi-tenant isolation:** Every query scopes by `school_id`, and server-side RBAC checks permissions on every `/api/v1/*` route.

## Quick Start (Windows)

1. **Start MySQL 8** (via MySQL Installer, XAMPP, Laragon, or `winget install Oracle.MySQL`).
2. **Create `.env`:**
   ```powershell
   Copy-Item .env.example .env
   ```
   Edit `DB_USER` and `DB_PASSWORD` to match your MySQL server.
3. **Create schema & seed demo data:**
   ```powershell
   npm run db:init
   ```
4. **Start the app:**
   ```powershell
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

### Local Windows MySQL instance

For a user-owned MySQL 8.4 instance installed in the default Oracle location, run
`node scripts/mysql-local.mjs start` from the project directory. On first run
this initializes the instance and configures `.env` with a dedicated account.
The server listens on `127.0.0.1:3306`. Its data and administrative credentials
are stored under `%LOCALAPPDATA%\SchoolOS\mysql-8.4`. Run
`node scripts/mysql-local.mjs status` to check it or
`node scripts/mysql-local.mjs stop` to stop it. Start it again after a Windows
restart. Set `MYSQL_BASEDIR` if MySQL is installed elsewhere.

## Demo Logins (seeded by `npm run db:init`)

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | `admin@schoolos.local` | `Admin@12345` |
| School Owner | `owner@svm.demo` | `Demo@12345` |
| Principal | `principal@svm.demo` | `Demo@12345` |
| Accountant | `accountant@svm.demo` | `Demo@12345` |
| Teacher | `teacher@svm.demo` | `Demo@12345` |
| Parent (2 linked children) | `parent@svm.demo` | `Demo@12345` |
| Student | `student@svm.demo` | `Demo@12345` |
| School 2 Owner (isolated tenant) | `owner@nalanda.demo` | `Demo@12345` |

## Useful Commands

- `npm run db:init` — Applies `database/schema.sql` and seeds demo schools idempotently.
- `npm run db:reset` — Drops and rebuilds the database from scratch.
- `npm run typecheck` — Checks TypeScript types.
- `npm run build` — Production build.
- `npm run test:api` — Runs live API smoke tests against a running server + MySQL.
- `npm run test:workflows` — Runs browser workflows against an isolated QA database.

## Android and production

The Android project, signed offline APK, and release instructions are in [android/README.md](android/README.md). Android registration and school workflows run locally without a hosted server. Data stays on that device and is not automatically backed up or synced.

For production, set `NODE_ENV=production` when initializing the database and use HTTPS. Production disables the publicly known demo accounts and requires secure session cookies. The production initializer creates the schema, plans and permissions without seeding demo schools. Register a school through the website to create its owner account. Existing demo data is not removed automatically.

### Browser workflow tests

These tests create and modify records. Use a separate MySQL database named
`schoolosqa` followed by 16 lowercase hexadecimal characters. Create it and grant
the application account access, then seed it with `npm run db:init` while
`DB_NAME` points to that database. Start a separate Next.js instance using the
same `DB_NAME` and `NEXT_DIST_DIR=.next-qa` on port 3001. In PowerShell, for
example, after creating and granting access to the QA database

```powershell
$env:DB_NAME = "schoolosqa0123456789abcdef"
npm run db:init
$env:NEXT_DIST_DIR = ".next-qa"
npx next dev -p 3001
```

In a second terminal, run the tests with `ALLOW_QA_MUTATIONS=1`. Windows uses
Microsoft Edge by default. On other platforms install Playwright Chromium with
`npx playwright install chromium`, or set `PLAYWRIGHT_CHANNEL` to an installed
browser channel. Set `QA_BASE_URL` to change the default loopback URL.

```powershell
$env:ALLOW_QA_MUTATIONS = "1"
npm run test:workflows
```

The test runner checks the database name and loopback host before making changes.
Stop the QA server and remove the QA database when finished.

## Direct SQL Editing

You can open `database/schema.sql` directly in **MySQL Workbench**, **phpMyAdmin**, or **DBeaver** to inspect tables, run fixes, or back up data. Money values are stored as integer **paise** (`BIGINT`), so `₹1,500.00` is stored as `150000`.
