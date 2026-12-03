# Infrastructure setup

Terraform manages every infrastructure resource declared by this repository:

| Resource | Terraform address | Configuration |
| --- | --- | --- |
| Worker | `cloudflare_worker.api` | Name `api`, observability enabled, workers.dev enabled, configurable preview URLs |
| D1 database | `cloudflare_d1_database.invoicer` | Name `invoicer`, Terraform deletion guard |

Both resources use `prevent_destroy`. This blocks Terraform deletion/replacement
while their resource blocks remain in configuration; it is not Cloudflare-side
deletion protection.

Worker code, `public/` assets, compatibility settings, and the `invoicer` binding
are deployed as application versions by Wrangler using `wrangler.jsonc`. SQL
schema changes stay in `migrations/` and are applied by the deployment workflow.
Terraform does not upload code, replace a deployed version, or run migrations.
This uses Cloudflare's beta `cloudflare_worker` resource, which supports
[managing the Worker independently of Wrangler deployments](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/).

There are no custom domains, DNS records, zone routes, KV namespaces, R2 buckets,
queues, or other Cloudflare infrastructure declared in this checkout. Resources
configured only in the dashboard must be added separately if they exist.
GitHub Actions secrets are supplied externally, as described in the root README.

## Initialize

Use Terraform 1.5 or later (CI uses 1.14.6). From the repository root:

```bash
cp infra/terraform.tfvars.example infra/terraform.tfvars
# Edit infra/terraform.tfvars with your Cloudflare account ID and current preview URL setting.
export CLOUDFLARE_API_TOKEN='<your-token>'
export CLOUDFLARE_ACCOUNT_ID='<your-account-id>'
terraform -chdir=infra init
terraform -chdir=infra validate
```

The token needs account-scoped **Workers Scripts / Edit** and **D1 / Edit**
permissions. Terraform uses `cloudflare_account_id` from the tfvars file;
Wrangler uses `CLOUDFLARE_ACCOUNT_ID`. They must identify the same account.
The API token is read from the environment, never from committed configuration.
Commit `.terraform.lock.hcl` when upgrading providers.

## Import the existing resources

Import both resources before running an apply against the existing account.
The current D1 UUID is taken from `wrangler.jsonc`.

The Worker import requires its immutable **Worker ID**, rather than the script
name `api`. Find the entry named `api` with Cloudflare's
[List Workers API](https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/methods/list/)
and use its `id`:

```bash
export WORKER_ID='<immutable-worker-id>'
terraform -chdir=infra import cloudflare_worker.api "$CLOUDFLARE_ACCOUNT_ID/$WORKER_ID"
terraform -chdir=infra import cloudflare_d1_database.invoicer "$CLOUDFLARE_ACCOUNT_ID/d33cb8dc-4130-4951-8934-12231da3b992"
terraform -chdir=infra plan
```

The imports record existing infrastructure in state without deploying the app
or changing database contents. Review the first plan: it should contain no
creations, deletions, or replacements. Match `preview_urls_enabled` to the
existing setting, and reconcile any other differences before applying.
Imported D1 location/jurisdiction settings should be preserved; do not introduce
new location constraints just to adopt an existing database.

## Subsequent infrastructure changes

```bash
terraform -chdir=infra plan -out=changes.tfplan
terraform -chdir=infra apply changes.tfplan
```

Keep observability and public URL settings aligned with `wrangler.jsonc` if you
change them: Wrangler can also write these settings during deployment. Its
current configuration enables observability and defaults to workers.dev routing.
No automatic Terraform apply is added to GitHub Actions, so pushing this change
does not provision infrastructure before you finish the imports.

## Provisioning a new account

For a new account with no existing resources, skip imports, review the plan,
and apply to create the Worker and database. Set `wrangler.jsonc`'s
`d1_databases[0].database_id` to `terraform -chdir=infra output -raw database_id`,
then run `npm run cf-typegen` after any binding changes. The Worker name and D1
name must continue to match Terraform. Run the initial migrations before deploying:

```bash
npm run db:migrate:remote
npm run deploy
```

## State and validation

State is local by default. Keep `infra/terraform.tfstate` and its backups safe:
they are ignored by Git and are needed for future plans. Before sharing Terraform
operations across people or CI, configure a shared remote backend with locking
and migrate state using `terraform -chdir=infra init -migrate-state`. No extra
Cloudflare storage is created just to hold state.

CI runs formatting, provider initialization with the committed lockfile, and
validation without Cloudflare credentials. Run these checks locally with:

```bash
terraform -chdir=infra fmt -check
terraform -chdir=infra init -backend=false -input=false -lockfile=readonly
terraform -chdir=infra validate
```
