# Cloudflare Workers OpenAPI 3.1

This is a Cloudflare Worker with OpenAPI 3.1 using [chanfana](https://github.com/cloudflare/chanfana) and [Hono](https://github.com/honojs/hono).

This is an example project made to be used as a quick start into building OpenAPI compliant Workers that generates the
`openapi.json` schema automatically from code and validates the incoming request to the defined parameters or request body.

## Get started

1. Sign up for [Cloudflare Workers](https://workers.dev). Check the [CPU budget](https://developers.cloudflare.com/workers/platform/limits/) for password verification before deployment.
2. Clone this project and install dependencies with `npm install`
3. Run `wrangler login` to login to your Cloudflare account in wrangler
4. Follow the [login rollout](#login-and-account-management) to provision users and publish the API. See [Infrastructure](infra/README.md) for Terraform configuration and access to remote state.

## Infrastructure

[infra/](infra/README.md) contains Terraform for the `api` Worker, its observability
and workers.dev settings, the `invoicer` D1 database, a private R2 state bucket,
and the custom domain `https://invoices.asankov.dev/`.
Production Terraform state is stored in R2 with locking. Wrangler continues to deploy application versions,
static assets and bindings, and to apply SQL migrations. Every push to `main`
generates a Terraform plan automatically; infrastructure changes require manual
approval before applying the saved plan and deploying the application.

## Project structure

1. Your main router is defined in `src/index.ts`.
2. Each endpoint has its own file in `src/endpoints/`.
3. For more information read the [chanfana documentation](https://chanfana.pages.dev/) and [Hono documentation](https://hono.dev/docs).

## Development

1. Run `npm run db:migrate:local` in this checkout, create an account with `node scripts/create-user.mjs --local you@example.com`, then run `npm start` to start the local API and UI. Each worktree has its own local database.
2. Open `http://localhost:8787/` for the Ledger invoice UI. Swagger is available at `http://localhost:8787/docs`.
3. Changes to the Worker or the Astro UI in `frontend/` are picked up by Wrangler; refresh your browser to see them.

The UI lists invoices with search and status filters, shows invoice details, and
provides forms for creating draft invoices and adding customers. Invoice totals
are calculated from line items. Names and item descriptions support English and
Bulgarian, with an EN/BG flag switch showing one language at a time and preserving
entries between switches. English names and descriptions are required; all Bulgarian translations
and customer addresses are optional.

API writes persist to D1 and return stable UUIDs. When company settings are missing,
the UI still loads invoices and customers and offers **Set up company**. Open
**Settings** to enter company names in English and Bulgarian, optional addresses
and registration number, a three-letter currency code, and the next invoice number. The form saves through
`PUT /api/settings`; company setup is required before creating invoices. You can
return to Settings to edit these details later.

The frontend currently covers customer creation, custom-line draft invoices, invoice
viewing, and company settings. Product catalog management, invoice issuing, payment
entry, and editing records remain API-only. Search and customer selection load all
API pages. Invoice amounts use their stored currency and customer snapshots;
summary totals exclude drafts and account for partial payments by currency.

The frontend uses Astro with a React dashboard island. `frontend/pages/index.astro`
defines the page; `frontend/components/` contains the dashboard, records, settings,
and editor components. Typed API calls and display calculations live in
`frontend/lib/`; API record types are derived from the backend schemas. The
existing styles live in `frontend/styles/global.css`.

Wrangler's custom build runs `astro build` and embeds its generated HTML, CSS,
and browser bundles through `scripts/worker-bundle.mjs`. The output is stored in
`.wrangler/frontend/`, and the executable Worker in `.wrangler/build/worker.js`.
Development watches the frontend, Worker, configuration, and build scripts.
Every generated asset is served by the Worker behind the same session check as the API.

`npm run check:ui` checks Astro and frontend TypeScript. `npm run test:ui` runs
Vitest and React Testing Library against the rendered dashboard, including forms
connected to an isolated local D1 Worker. Access tests verify that the generated
HTML and every JavaScript/CSS bundle require authentication. The runtime tests
build the same Worker bundle used for deployment. Local development requires
Node.js 26 or newer. CI and deployment use Node.js 26.

## GitHub Actions

`.github/workflows/ci.yml` runs lint, a type-checked Worker build, schema and endpoint tests,
and local D1 migrations on pull requests that change the app source,
frontend, migrations, tests, build configuration, dependencies, or app workflows.
Documentation-only and Terraform-only changes skip standalone app CI. The
production deployment still calls the reusable app CI workflow before Terraform.
Run the same checks locally
with `npm run lint`, `npm run build`, `npm test`, and `npm run db:migrate:local`.
Lint includes ESLint and Prettier formatting checks. Run `npm run lint:fix` to fix
lint violations and format the source, frontend, build scripts, and JavaScript tests; `npm run format`
only applies formatting. ESLint requires braces and separate variable declarations.
The checks use Node.js 26 and Python 3.14. The Python tests have no pip dependencies.

On pull requests, `.github/workflows/terraform.yml` runs when files matching
`infra/**` change. Pull requests from this repository also run Terraform plan
against production state and publish a PR comment with change counts, a resource
table, and a colored diff. The same report appears on the workflow run's Summary
page. Fork PRs run validation only. PRs never apply changes. App CI and Terraform
are separate reusable workflows. On pushes to `main`, only Deploy starts and
calls each workflow once.

`.github/workflows/deploy.yml` runs on pushes to `main`. After app CI passes, it
calls the reusable Terraform workflow on every push. Terraform saves a plan
in the workflow summary and on the merged PR when one is associated with the
commit. If infrastructure changes are needed, the `terraform-production` environment waits for manual
approval, then applies that exact saved plan. A plan with no changes skips the
approval and apply jobs. The workflow then applies production D1 migrations and
deploys the Worker using `needs: terraform`. Failed planning, rejected approval,
failed apply, or a failed migration stops deployment. Production runs are serialized without cancelling
an active migration or deployment. Use migrations compatible with the currently
running Worker, since it continues serving requests while migrations are applied.
If deployment fails after a migration succeeds, that migration remains applied.

Configure these repository secrets under **Settings → Secrets and variables →
Actions**:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare token with **Account / Workers Scripts /
  Edit** and **Account / D1 / Edit**, scoped to the deployment account. Add
  **Zone / Workers Routes / Edit** if custom zone routes are configured later.
- `CLOUDFLARE_ACCOUNT_ID`: the account containing the Worker and D1 database.
- `CLOUDFLARE_ZONE_ID`: the zone ID for `asankov.dev`, used by Terraform to
  attach `invoices.asankov.dev` to the Worker.
- `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: R2 credentials with **Object Read
  & Write** scoped to `invoice-api-terraform-state` for the Terraform backend.

The Cloudflare token also needs **Account / Workers R2 Storage / Edit** for
Terraform to manage the state bucket. The `terraform-production` environment
must have a required reviewer configured. See [Terraform automation](infra/README.md#github-actions)
for approval and plan behavior.

Wrangler uses the Worker name and D1 database configured in `wrangler.jsonc`.
Both workflows install the exact dependencies from `package-lock.json` with `npm ci`.

## Database

The D1 schema is defined by versioned SQL files in `migrations/`. TypeScript row
models are in `src/db/models.ts`; D1 queries live in `src/db/storage.ts` and
`src/db/products.ts`.
All endpoints use the configured `invoicer` binding, except PDF rendering, which
is deferred and returns HTTP 501.

The initial schema contains `customers`, `invoices`, `invoice_items`, `payments`,
and a singleton `settings` table (`id = 1`). Migration `0002` adds an invoice-number
sequence, invoice revisions, and line-item tax rates. Migration `0003` adds the
product catalog and currency/source-ID fields on invoice snapshots. The dashboard aggregates
these tables rather than storing a separate copy of its totals. This assumes one company
per database. Settings are created during company setup; no example data is seeded.

```bash
# Apply migrations to local development storage
npm run db:migrate:local

# Create the next migration, then edit its SQL
npm run db:migration:create -- add_customer_email

# Apply reviewed migrations to the configured production database
npm run db:migrate:remote
```

Commit migration files and add a new migration for subsequent schema changes.
Do not edit migrations already applied to a shared database. Wrangler tracks
applied migrations in `d1_migrations`.

Storage conventions:

- Customer and company names require `_en`; `_bg` and both address columns are nullable. Product/service
  names are stored in the `products` catalog and copied into
  `invoice_items.description_bg` and `description_en` as denormalized snapshots.
  Numbers, quantities, and prices are shared between languages.
- API text fields use `{ "bg": "…", "en": "…" }`. Customer creation requires English for `name`; Bulgarian can be omitted or set to `null`. The `address` object and each translation are optional;
  send `null` for an address translation to clear it. Customer PATCH accepts individual translations,
  such as `{ "name": { "en": "New name" } }`. Invoice input includes a nonempty
  `products` array of catalog selections, new products, or freeform lines.
  Blank English names and descriptions are rejected. Blank Bulgarian translations are normalized to `null`; PATCH can clear Bulgarian with a blank string or `null`.
- Migration `0004_optional_bulgarian.sql` makes Bulgarian translations nullable while preserving existing records. Issued/paid invoices require English customer
  and company name snapshots; Bulgarian and address snapshots are optional.
- Settings use bilingual `companyName` and optional `companyAddress` with the same
  translation format as customers. Each company address translation can be omitted
  or set to `null`; `companyNumber` is a shared optional identifier.
- Generate text UUIDs in the application with `crypto.randomUUID()`.
- Store money in integer minor units (for example, `1234` represents EUR 12.34).
  Payments inherit the invoice currency. Convert amounts at the API boundary.
- Store dates as `YYYY-MM-DD` and timestamps as UTC SQLite datetime strings
  (`YYYY-MM-DD HH:MM:SS`). Update `updated_at` explicitly on writes.
- Compute and round line amounts in the application, and update invoice items
  and invoice totals atomically. Database checks enforce nonnegative amounts
  and that each total equals its subtotal plus tax.
- Assign the invoice number when creating a draft. When issuing it, set its issue date and
  copy customer/company details into its snapshot fields. The database requires
  these fields for issued and paid invoices. Application code prevents
  edits to issued snapshots and keeps payment totals and invoice status in sync.
- Customer deletion is restricted while invoices reference it; payments prevent
  invoice deletion. Invoice items are deleted with their parent invoice.

Run the schema constraint tests with Python's standard library:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'test_*.py'
```

## API behavior

- `GET /api/customers`, `GET /api/products`, and `GET /api/invoices` accept `limit` (default 50, maximum
  100) and `offset` (default 0). Responses include the records, `total`, `limit`,
  and `offset`. Ordering is newest first, with IDs breaking timestamp ties.
- `POST /api/customers` returns `{ customer }` with a generated ID. Customer PATCH
  returns HTTP 200 and changes only the supplied fields or translations.
- `GET /api/settings` returns 404 before setup. PUT creates/replaces the singleton;
  omitted optional company addresses and registration number are cleared. The response includes
  `nextInvoiceNumber`. Omit it on PUT to preserve the counter, or supply an integer from
  1 through 9999999999 above all assigned numbers. New databases start at 1. Example setup:

  ```json
  {
    "companyName": { "bg": "Примерна фирма", "en": "Example Company" },
    "currency": "EUR",
    "nextInvoiceNumber": 250
  }
  ```

- Manage catalog entries with `GET/POST /api/products` and
  `GET/PATCH/DELETE /api/products/:id`. Products require `name.en` and accept optional `name.bg`, with nonnegative
  `price`, and `currency` restricted to `USD` or `EUR`. PATCH can update individual
  name translations. DELETE returns 204; missing IDs return 404.
- Create drafts with a customer ID and 1–100 lines in `products`. Mix any of
  these forms in the same array:
  - Select a catalog entry with `{"productId":"<id>"}`.
  - Create a reusable entry with `{"newProduct":{"name":{"en":"Consulting"},"price":90,"currency":"EUR"}}`.
    The catalog entry and invoice are saved together.
  - Enter a one-off line with `{"name":{"en":"Delivery"},"price":12}`.
  Each form accepts `quantity` (default 1) and `taxRate` (default 0).
  On a catalog selection or inline creation, top-level `name` translations and
  `price` override only the invoice line. Freeform lines use the catalog
  lines' currency, or the draft/settings currency when all lines are freeform.
  Catalog lines on one invoice must share a currency.
- Invoice responses include a denormalized `products` list: bilingual `name`,
  `price`, `currency`, source `productId`, quantity, tax rate, and computed amounts.
  These snapshots are independent even while the invoice is a draft. Updating or
  deleting a catalog entry never changes existing invoice products. The source
  product ID is retained after deletion, without a foreign key to the catalog.
- Existing clients can still send `items` with bilingual `description`, `unitPrice`,
  quantity, and optional tax rate instead of `products` (never both). These custom
  products use the settings currency and have null source product IDs. The `items`
  response is retained as a compatibility representation of the same snapshots.
- All prices/payments use major units with at most two decimals. Line subtotals
  and taxes round half up to minor units; invoice totals sum the rounded lines.
  A line or invoice may not exceed 1,000,000,000,000 minor units. Optional input
  `total` is verified against the calculated amount. Responses include line and
  invoice subtotals, taxes, totals, `paidTotal`, and `outstandingTotal`.
- Invoice PATCH replaces `products` (or legacy `items`) if supplied and updates other supplied fields.
  Replacing products fetches fresh catalog values and may change draft currency;
  metadata-only edits preserve the existing product snapshots and currency.
  Only drafts can be edited. Concurrent edits use a revision check and guarded
  D1 batches; a conflicting write returns 409 without changing the items.
- Creating a draft assigns the next ten-digit, zero-padded invoice number and advances
  the counter in the same transaction. Issuing keeps this number, sets today's UTC
  issue date, and freezes both customer and company details. Older unnumbered drafts
  receive their number when issued. All issuing writes
  share a transaction. Reissuing returns 409. Zero-total invoices become paid
  immediately. Draft responses have null party snapshots until issuing.
- Payments are accepted only for issued invoices, must be positive, and cannot
  exceed the outstanding balance. `reference` and `paidAt` (UTC ISO datetime) are
  optional. Payment timestamps are returned in UTC SQLite format. Inserting a
  payment and updating invoice status/revision share a transaction; concurrent
  overpayments are rejected with 409. Full payment changes status to `paid`.
- Dashboard outstanding totals include issued invoices after partial payments,
  excluding drafts and paid invoices. `outstandingTotal` uses the current company
  currency; `outstandingByCurrency` reports each currency separately.
- Missing records return 404; workflow conflicts return 409; invalid input returns
  400/422. `GET /api/invoices/:id/pdf` returns 501 until PDF rendering is added.

`npm test` runs the SQLite schema tests and HTTP endpoint tests against isolated
local D1 storage through Miniflare. It requires no Cloudflare account and never
accesses production. The endpoint tests cover persistence, rounding, snapshots,
concurrent writes, payment balance checks, rollback, and OpenAPI generation.

Example product creation (`POST /api/products`):

```json
{
  "name": { "bg": "Консултация", "en": "Consulting" },
  "price": 100,
  "currency": "EUR"
}
```

Example invoice creation (`POST /api/invoices`):

```json
{
  "customerId": "<customer-id>",
  "products": [
    { "productId": "<product-id>", "quantity": 2, "taxRate": 20 }
  ]
}
```

## Login and account management

Every account has full access to the same Ledger workspace. There is no public
signup. The default login uses email and password. **Log in with Cloudflare**
opens `/login/cloudflare`. Both methods require a provisioned D1 user and issue
the same Ledger session. Access must supply a verified email matching the account.
Ledger sign-out ends the Ledger session only. A still-active Cloudflare session
can sign in again when the user chooses the Cloudflare option.

1. Apply `npm run db:migrate:remote` before deploying the Worker.
2. In a private terminal, run `node scripts/create-user.mjs --remote you@example.com`
   for each authorized email. Use `--local` for development. Store the generated
   password immediately in a password manager and share it securely with its owner.
   The command refuses duplicate addresses. Avoid recorded terminals and CI logs.
3. In Zero Trust → Access → Applications, create a [self-hosted application for a specific path](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-a-specific-hostname-custom-domain-or-path)
   covering `invoices.asankov.dev/login/cloudflare`. Add the same path for each
   additional hostname where Cloudflare sign-in should work. Restrict its Allow
   policy to trusted identity providers and authorized users with verified emails.
4. Copy that application's Audience (AUD) tag into `CLOUDFLARE_ACCESS_AUD` in
   `wrangler.jsonc`, run `npm run cf-typegen`, then deploy with `npm run deploy`.
   An empty setting, missing runtime Access context or mismatched audience denies
   Cloudflare login. Email login works independently.
5. After verifying the new Worker, remove the old whole-Worker Access requirement.
   Keep the path-specific application. Check in a fresh browser that `/login`
   loads without a Cloudflare challenge, both login options work, and signed-out
   API calls return 401. Restore whole-Worker protection before rolling back.
   Check Worker CPU usage during password login against the plan's
   [CPU allowance](https://developers.cloudflare.com/workers/platform/limits/).

For local Cloudflare login tests, set `CLOUDFLARE_ACCESS_AUD` in `.dev.vars`
to `ledger-local` and add a local simulation to `wrangler.jsonc` using
`"access": { "dev": { "aud": "ledger-local", "identity": { "email": "you@example.com" } } }`.
Use the same address as the local D1 account. Never use simulated identities on
a shared development server.

To revoke access, delete the account in D1, for example
`DELETE FROM users WHERE email = 'you@example.com';`. This also deletes its sessions.
To reset a password, verify the owner's identity, revoke access and recreate the
account. Invoice data remains shared.

The Worker uses [PBKDF2-HMAC-SHA-256](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
with 600,000 iterations and a random 128-bit salt per password. Sessions expire
after eight hours. D1 stores only SHA-256 digests of the random session tokens.
Login allows 10 attempts per address and 50 per IP in a 15-minute window,
including successful attempts.

API clients can POST JSON with `email` and `password` to `/login`. On success,
retain the cookie from the 204 response and send it with subsequent requests.
Send an `Origin` header matching the Worker origin on login, all API writes and
`POST /logout`. The latter revokes the current session and redirects to `/login`.
Use HTTPS outside local development.
