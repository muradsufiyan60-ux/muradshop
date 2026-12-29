# Murad Shop — Grocery Inventory & Business Management System

**Murad Shop** is a full-stack grocery inventory, procurement, POS sales, batch/FEFO expiration, expense, and financial reporting platform built for grocery businesses selling vegetables, grains, rice, pasta, beverages, biscuits, and cooking essentials.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix primitives), Lucide React, TanStack Query, React Hook Form, Zod, Recharts, jsPDF + jspdf-autotable, SheetJS (`xlsx`)
- **Backend:** Node.js, Express.js, TypeScript, Drizzle ORM, Zod, JWT + HTTP-only cookies, `bcryptjs`, Helmet, CORS, Rate Limiting
- **Database:** PostgreSQL 16 (configured for local Docker Compose or local PostgreSQL installation)

## Project Structure

```text
muradshop/
├── .github/workflows/       # GitHub Pages automated deployment workflow
├── client/                  # React + Vite frontend
│   ├── public/              # Shop SVG favicon and static assets
│   └── src/
│       ├── components/      # shadcn/ui primitives, ChartTooltip, DataTable, StatCard, ConfirmDialog
│       ├── hooks/           # useAuth, useTheme, useSettings, useFormatters, useDebounce
│       ├── layouts/         # Responsive collapsible sidebar & header shell
│       ├── lib/             # API client, GitHub Pages demo adapter, formatters, unit conversion
│       ├── pages/           # Dashboard, Products, Categories, Inventory, Batches, Sales, Purchases, Suppliers, Customers, Expenses, Reports, Analytics, Users, Notifications, Activity Logs, Settings
│       ├── services/        # Typed REST API service modules
│       └── types/
├── server/                  # Express + Drizzle ORM backend
│   ├── src/
│   │   ├── config/          # Zod-validated env config & permission constants
│   │   ├── db/
│   │   │   ├── schema/      # 24 normalized PostgreSQL tables + relations
│   │   │   ├── migrations/  # Drizzle Kit SQL migrations
│   │   │   └── seed/        # Idempotent reference data, env-driven admin seed, and demo grocery seed
│   │   ├── middleware/      # JWT auth, RBAC authorize, Zod validate, rate limiters, safe error handler
│   │   ├── modules/         # Domain modules (auth, categories, units, products, inventory, batches, dashboard, suppliers, purchases, customers, sales, expenses, reports, users, notifications, activity-logs, settings)
│   │   └── utils/           # Decimal-safe money/qty math, unit conversions, password hashing, JWT, audit logger
│   └── tests/               # Vitest + Supertest integration test suites against isolated PostgreSQL test DB
├── docker-compose.yml
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## GitHub Pages Live Preview

This repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) to automatically build and publish the React UI to GitHub Pages with an interactive browser demo dataset.

To enable it on GitHub:
1. Open your repository **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Push to `main` (or run the workflow manually under **Actions**) and open `https://<username>.github.io/muradshop/`.

## Prerequisites

- Node.js >= 20
- npm >= 10
- Docker and Docker Compose (for containerized PostgreSQL) **or** a local PostgreSQL 16 installation

## Local Setup & Installation

1. **Create `.env` from `.env.example`**

   Copy `.env.example` to `.env` in the repository root and replace all `<...>` placeholders with real local values (never commit `.env`):

   ```bash
   cp .env.example .env
   ```

   Required variables for running and seeding:
   - `DATABASE_URL`
   - `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT`
   - `JWT_SECRET` (minimum 16 characters)
   - `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (minimum 8 characters; required when running `npm run db:seed`)

2. **Start / Prepare PostgreSQL**

   **Option A — Docker Compose (recommended when Docker is installed):**

   ```bash
   docker compose up -d
   docker compose ps
   ```

   **Option B — Local PostgreSQL 16 (e.g., Windows PostgreSQL on `localhost:5432`):**

   Create the `Muradshop` database if it does not exist yet (using `psql` or pgAdmin):

   ```powershell
   & "C:\Program Files\PostgreSQL\16\bin\createdb.exe" -h localhost -p 5432 -U postgres Muradshop
   ```

   Set `DATABASE_URL` in `.env` to match your local PostgreSQL username, password, port (`5432`), and `Muradshop` database name.

3. **Install Dependencies**

   ```bash
   npm install
   ```

4. **Run Database Migrations**

   To generate new migrations after schema edits:

   ```bash
   npm run db:generate
   ```

   To apply migrations to PostgreSQL:

   ```bash
   npm run db:migrate
   ```

5. **Seed Reference Data & Initial Administrator**

   Seeds the 4 RBAC roles (`Administrator`, `Manager`, `Cashier`, `Storekeeper`), permissions, 7 grocery parent categories + subcategories, product units + global metric conversions, 6 expense categories, default `ETB` / `Africa/Addis_Ababa` business settings, default `Walk-in Customer`, and the first Administrator using `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from `.env`:

   ```bash
   npm run db:seed
   ```

   *(Optional)* To populate realistic sample grocery products, FEFO batches, purchases, sales, and operating expenses for dashboard charts and exploration:

   ```bash
   npm run db:seed:demo
   ```

6. **Run in Development**

   ```bash
   npm run dev
   ```

   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000/api`
   - Health check: `GET http://localhost:5000/api/health`

## Verification & Testing

- **Typecheck all workspaces:** `npm run typecheck`
- **Production build:** `npm run build`
- **Run automated tests:** `npm run test`
  - Server tests (`Vitest` + `Supertest`) test live PostgreSQL migrations against an isolated test database, auth/JWT session invalidation, RBAC enforcement, category reassignment constraints, packaging unit conversions, partial purchase deliveries, FEFO batch deductions, oversell prevention, returns, sale cancellation, P&L financial reporting, notifications, and audit logs.
  - Client tests (`Vitest`) verify currency, quantity, and timezone date formatters.
