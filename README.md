# Dwello

[Open the live demo](https://dwello-property-manager.vercel.app/) and choose **Tenant**, **Owner**, or **Broker** under **Test login**. No credentials are needed.

Dwello is a property management app for independent landlords and small property managers. It connects a portfolio of properties and units to tenant records, leases, monthly rent, and maintenance. The dashboard shows which units are occupied, how much rent is outstanding, and what needs attention.

The frontend is built with React, TypeScript, and Vite. Convex provides authentication, persistent storage, and real-time updates.

## What you can do

| Area                     | What it supports                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Overview**             | See occupancy, current-month rent, open maintenance, upcoming lease expirations, and recent activity. Select a month on the rent chart to open its ledger.                                             |
| **Properties and units** | Add and edit properties, manage rentable units, set market rent, mark units unavailable, and archive or restore properties. Browse in grid or list view.                                               |
| **Tenants**              | Keep contact information, emergency contacts, notes, and lease history. Search records, archive former tenants, and export the visible list to CSV.                                                    |
| **Leases**               | Link a tenant to a unit, set terms and deposits, and monitor upcoming or expiring leases. Renew a lease as a new term, end it on the last occupied day, or cancel an upcoming term.                    |
| **Rent ledger**          | Generate monthly invoices, record partial or full payments, review outstanding balances, reverse a payment, and export all matching records to CSV. Results are paginated and sorted by billing month. |
| **Maintenance**          | Create requests against a property or unit, assign a contractor, and track priority, target date, cost, and resolution.                                                                                |
| **Workspace**            | Search properties, tenants, and requests with `Ctrl+K` or `Cmd+K`. Review in-app notices and manage workspace preferences.                                                                             |

## Run locally

You'll need **Node.js 24 or later**, npm, and an internet connection for dependency installation and Convex setup. From the repository root, install the dependencies and start Convex:

```sh
npm ci
npm run dev:backend
```

Follow the Convex CLI prompts to select or create a development deployment. The CLI generates typed bindings in `convex/_generated/` and writes the deployment details to `.env.local`. Leave it running while developing backend changes.

In a second terminal, start Vite:

```sh
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). If Vite picks a different port, use the URL it prints.

| Variable            | Use                                                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_CONVEX_URL`   | Convex client endpoint. Set by the CLI for local development and provided at build time for hosting. This URL is safe to expose to the browser. |
| `CONVEX_DEPLOYMENT` | Selects the deployment for local CLI commands. Convex writes it when configuring the project.                                                   |
| `CONVEX_DEPLOY_KEY` | Optional for a CI deployment. Store it as a private CI secret.                                                                                  |

The tracked `.env.example` documents the local settings. Keep `.env.local` out of Git. If the app shows **Connect your workspace**, confirm that Vite can read `VITE_CONVEX_URL` and restart it after editing the environment file.

## Reviewer walkthrough

Each test login opens an isolated sample workspace.

- **Tenant** shows the home, its lease, and recent rent statements. Choose **Report an issue** to file a maintenance request for the unit and see its status in the request list.
- **Owner** opens the full management workspace for properties, tenants, leases, rent, and repairs.
- **Broker** can open an available rental card to see its photo, address, unit details, and advertised rent. Save a rental to the **Shortlist**, then open the shortlist to see or remove saved rentals.

To switch roles, sign out. Use **Settings** to sign out from the Owner workspace. Create an account to start with an empty management workspace.

### Owner walkthrough

1. **Review the portfolio.** Start on **Overview** and select **Overdue rent**, **Leases expiring**, or a bar in the rent chart to open the corresponding records.
2. **Set up a rental.** Add a property and a unit, then add a tenant. Open **Leases** and create a lease for that unit. The form checks for overlapping terms and the dashboard updates when occupancy changes.
3. **Generate rent.** Select the month that contains the lease in **Rent ledger**, then choose **Generate invoices**. A lease that covers only part of the month is prorated. Run generation again to verify it leaves the existing invoice intact.
4. **Record a payment.** Open the invoice and enter a payment smaller than the outstanding balance. Confirm the remaining balance, then reverse the payment from the invoice's history to restore it.
5. **Resolve a repair.** Create a request in **Maintenance**, assign it to a contractor, and move it from **Open** to **In progress** to **Resolved**. Reload the page to see the saved status.

Demo changes belong to the session's workspace. Every test login creates a fresh sample workspace.

## Architecture

```mermaid
flowchart LR
    UI["React pages and forms"] -->|"Authenticated queries and mutations"| API["Convex domain functions"]
    Auth["Convex Auth"] -->|"Session identity"| API
    API -->|"Indexed reads and transactional writes"| DB[("Convex database")]
    DB -->|"Data changes"| API
    API -->|"Updated query results"| UI
```

The app keeps routes and presentation separate from data validation and business rules. The frontend subscribes to the signed-in manager's workspace snapshot, so successful writes update related views without a page reload.

| Location                                                        | Responsibility                                                     |
| --------------------------------------------------------------- | ------------------------------------------------------------------ |
| `src/App.tsx`, `src/Workspace.tsx`                              | Authentication gate and workspace navigation, loaded after sign-in |
| `src/pages/`                                                    | Dashboard, sign-in, and individual management screens              |
| `src/components/`                                               | Shared accessible controls, dialogs, tables, and forms             |
| `src/lib/`                                                      | Workspace subscription, display formatting, and CSV exports        |
| `src/styles/`                                                   | Shared styles, screen styles, and responsive layouts               |
| `convex/schema.ts`                                              | Record definitions, relationships, and indexes                     |
| `convex/auth.ts`, `convex/users.ts`                             | Sign-in and account settings                                       |
| `convex/properties.ts`, `convex/tenants.ts`, `convex/leases.ts` | Portfolio and occupancy workflows                                  |
| `convex/ledger.ts`, `convex/maintenance.ts`                     | Rent records and work requests                                     |
| `convex/workspace.ts`, `convex/seed.ts`                         | Reactive workspace query and demo setup                            |
| `convex/lib/`                                                   | Access checks, input validation, and shared rent and date rules    |
| `tests/`, `.github/workflows/`                                  | Convex integration tests and GitHub Actions checks                 |

## Database design

This entity–relationship diagram (ERD) shows Dwello's application tables, their key fields, and how records reference one another. See [the Convex schema](convex/schema.ts) for the full field definitions and indexes.

```mermaid
erDiagram
    USERS ||..o{ PROPERTIES : owns
    USERS ||..o{ TENANTS : manages
    USERS ||..o{ ACTIVITY : has
    USERS ||..o{ WORKSPACE_USAGE : tracks
    PROPERTIES ||..o{ UNITS : contains
    PROPERTIES ||..o{ TICKETS : receives
    UNITS |o..o{ TICKETS : locates
    UNITS ||..o{ LEASES : has
    TENANTS ||..o{ LEASES : signs
    LEASES ||..o{ INVOICES : generates
    INVOICES ||..o{ PAYMENTS : receives

    USERS {
        Id _id PK
        string name
        string company
        string currency
        boolean isDemo
        string demoRole "Optional sample workspace role"
        Id demoTenantId "Optional sample tenant"
    }
    PROPERTIES {
        Id _id PK
        Id ownerId FK
        string name
        string address
        string type
        boolean archived
    }
    UNITS {
        Id _id PK
        Id ownerId FK
        Id propertyId FK
        string name
        number rent
        boolean unavailable
    }
    TENANTS {
        Id _id PK
        Id ownerId FK
        string name
        string email
        boolean archived
    }
    LEASES {
        Id _id PK
        Id ownerId FK
        Id unitId FK
        Id tenantId FK
        string startDate
        string endDate
        number rent
        number deposit
        number dueDay
        boolean ended
        string endedOn "Optional last occupied day"
    }
    INVOICES {
        Id _id PK
        Id ownerId FK
        Id leaseId FK
        string period "YYYY-MM"
        string dueDate
        number amount
        number paid
    }
    PAYMENTS {
        Id _id PK
        Id ownerId FK
        Id invoiceId FK
        number amount
        string date
        string requestId
        boolean voided
    }
    TICKETS {
        Id _id PK
        Id ownerId FK
        Id propertyId FK
        Id unitId FK "Optional"
        string title
        string priority
        string status
        string assignee
    }
    WORKSPACE_USAGE {
        Id _id PK
        Id ownerId FK
        string table
        number count
    }
    ACTIVITY {
        Id _id PK
        Id ownerId FK
        string text
        string type
        number createdAt
    }
```

`PK` marks the Convex document ID, and `FK` marks a reference to another document. Every `ownerId` references `users`; some ownership lines are omitted to keep the diagram readable. A maintenance ticket always belongs to a property and can also point to a specific unit. The `WORKSPACE_USAGE` box represents the internal `workspaceUsage` table. Convex Auth and the rate-limiter component manage their internal records separately.

### Data and business rules

- **Workspace boundaries.** The backend resolves identity and demo role from the authenticated account. Owner queries are scoped by owner, and writes check ownership of the target and related records. Tenant demo requests are restricted to the signed-in tenant's unit. Broker shortlists are private to each demo workspace.
- **Occupancy.** Properties contain units, and leases associate a tenant with a unit for a date range. The backend prevents overlapping lease terms on the same unit. Renewals create a separate term so the old lease stays in the record. When a lease ends early, the backend preserves its scheduled end date and uses the last occupied day for occupancy and overlap checks.
- **Invoicing.** The ledger generates at most one invoice per lease and month. Partial months are charged proportionally by calendar day. Ending a lease preserves unbilled rent through the last occupied day. Existing invoices keep their issued amounts. Currency amounts are stored as integers in minor units, such as cents.
- **Payments.** The payment and invoice balance update in the same transaction. A request ID prevents duplicate writes on retry. Reversing a payment restores the balance and preserves the original payment record.
- **Maintenance.** Requests retain their property, optional unit, contractor, and status. Archiving checks for active leases and unresolved repairs before hiding a property from the active portfolio.

Dwello is scoped to one manager per workspace and small portfolios. [Security and production operations](SECURITY.md) explains the validation rules, rate limits, storage limits, and deployment checks. The app records rent received outside the app, so it does not process bank or card transactions. Notices are displayed inside the app.

## Tests and build

```sh
npm run verify
```

The verification command runs formatting, tests, and the production build, including TypeScript checks. Tests run against an in-memory Convex backend and do not need deployment credentials. They cover unauthenticated access, workspace isolation, input validation, sign-in and write throttling, workspace capacity, repeat demo setup, lease overlap, early termination, cancellation, proration, duplicate invoices, payment retries and reversals, security headers, and CSV escaping. GitHub Actions checks dependency advisories, formatting, tests, and the production build on pushes and pull requests.

## Deploy

1. Set up a production deployment in the Convex project and publish the backend with `npm run deploy:backend`.
2. Set `VITE_CONVEX_URL` to the **production** Convex client URL in the frontend host's build environment.
3. On Vercel, import the repository as a Vite project or deploy from the CLI with `npx vercel deploy --prod`. The tracked [Vercel configuration](vercel.ts) serves the app on direct links such as `/rent` and sets the production HTTP security headers. Other hosts can run `npm ci` and `npm run build`, then publish `dist/` with the generated `_redirects` and `_headers` files or equivalent settings.
4. Verify the deployed URL in a signed-out browser. Try all three **Test login** options. In the Owner demo, check that saved changes persist and a direct link still works after refreshing.

If the build and backend deployment run together in CI, use the production deploy key and let the Convex CLI supply the frontend URL:

```sh
npm run deploy:backend -- --cmd "npm run build" --cmd-url-env-var-name VITE_CONVEX_URL
```

## Credits

Property photographs are from [Unsplash](https://unsplash.com/). Inter and Manrope are served locally via [Fontsource](https://fontsource.org/). Icons are from [Lucide](https://lucide.dev/).
