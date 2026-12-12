# Infrastructure

Terraform manages every infrastructure resource declared by this repository:

| Resource | Terraform address | Configuration |
| --- | --- | --- |
| Worker | `cloudflare_worker.api` | Name `api`, observability enabled, workers.dev enabled, configurable preview URLs |
| D1 database | `cloudflare_d1_database.invoicer` | Name `invoicer`, Terraform deletion guard |
| State bucket | `cloudflare_r2_bucket.terraform_state` | Private `invoice-api-terraform-state` bucket, Terraform deletion guard |
| Custom domain | `cloudflare_workers_custom_domain.invoices` | `invoices.asankov.dev` routes to the `api` Worker |

All resources use `prevent_destroy`. This blocks Terraform deletion/replacement
while their resource blocks remain in configuration; it is not Cloudflare-side
deletion protection.

Worker code, generated Astro assets, compatibility settings, and the `invoicer` binding
are deployed as application versions by Wrangler using `wrangler.jsonc`. SQL
schema changes stay in `migrations/` and are applied by the deployment workflow.
Terraform does not upload code, replace a deployed version, or run migrations.
This uses Cloudflare's beta `cloudflare_worker` resource, which supports
[managing the Worker independently of Wrangler deployments](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/).

Cloudflare creates the custom domain's DNS record and HTTPS certificate. The
existing Worker-level Access policy covers this hostname when set to **All
traffic**. The domain's `asankov.dev` zone must be active in the Worker account.
The parent zone and its other DNS records remain managed outside this project.

There are no separately managed DNS records, zone routes, KV namespaces,
queues, or application storage buckets declared in this checkout. Resources
configured only in the dashboard must be added separately if they exist.
GitHub Actions secrets are supplied externally, as described in the root README.

## Initialize

Use Terraform 1.10 or later (CI uses 1.14.6). For a new checkout, configure access
to the existing infrastructure and remote state from the repository root:

```bash
cp -n infra/terraform.tfvars.example infra/terraform.tfvars
# Edit infra/terraform.tfvars with your account ID, asankov.dev zone ID, and preview URL setting.
export CLOUDFLARE_API_TOKEN='<your-token>'
export CLOUDFLARE_ACCOUNT_ID='<your-account-id>'
export AWS_ACCESS_KEY_ID='<r2-access-key-id>'
export AWS_SECRET_ACCESS_KEY='<r2-secret-access-key>'
export AWS_ENDPOINT_URL_S3="https://$CLOUDFLARE_ACCOUNT_ID.r2.cloudflarestorage.com"
terraform -chdir=infra init
terraform -chdir=infra validate
```

The Cloudflare token needs account-scoped **Workers Scripts / Edit**, **D1 / Edit**,
and **Workers R2 Storage / Edit** permissions. Terraform uses `cloudflare_account_id` from the tfvars file;
Wrangler uses `CLOUDFLARE_ACCOUNT_ID`. They must identify the same account.
The API token is read from the environment, never from committed configuration.
When upgrading providers, record checksums for both local macOS and the Linux CI
runner, then commit `.terraform.lock.hcl`:

```bash
terraform -chdir=infra providers lock -platform=darwin_arm64 -platform=linux_amd64
```

## R2 remote state

`backend.tf` stores state at
`r2://invoice-api-terraform-state/invoice-api/production/terraform.tfstate`.
Terraform uses an adjacent `.tflock` object to serialize operations. Cloudflare R2
supports the [atomic conditional writes](https://developers.cloudflare.com/r2/api/s3/api/)
used by [Terraform S3 state locking](https://developer.hashicorp.com/terraform/language/backend/s3).
Do not disable locking to bypass another active operation.

The backend uses R2's S3 API, with credentials separate from the Cloudflare
provider token. No AWS account or DynamoDB table is needed. This configuration
does not create automatic state history; keep secure state backups before
migrations and significant infrastructure changes.

The R2 credentials need **Object Read & Write** access scoped to the state bucket.
Export the three `AWS_*` variables above in each shell running Terraform, or use
an R2 credentials profile. The endpoint's account ID must match
`infra/terraform.tfvars`. Keep credentials out of configuration and Git.

New checkouts use `terraform -chdir=infra init` to connect to the existing state.
Use the default Terraform workspace for production.

## Subsequent infrastructure changes

```bash
terraform -chdir=infra plan -out=changes.tfplan
terraform -chdir=infra apply changes.tfplan
```

Keep observability and public URL settings aligned with `wrangler.jsonc` if you
change them: Wrangler can also write these settings during deployment. Its
current configuration enables observability and defaults to workers.dev routing.
Local applies remain available. Every push to `main` generates a plan
automatically and requires approval for infrastructure changes before applying it.

## GitHub Actions

On pull requests, `.github/workflows/terraform.yml` validates changes matching
`infra/**`. Pull requests from this repository also run a plan against production
state. Each plan updates a single PR comment with change counts, a resource table,
and an expandable colored diff. The same report appears on the workflow run's
**Summary** page. Fork pull requests run validation only because repository
secrets are unavailable to them. App CI is separate. Neither CI workflow starts
independently on pushes.

PR plans preview the proposed changes without applying them. Only the production
deployment uploads a binary plan for apply. After merge, it generates a fresh
plan against the current state and requires approval if there are changes.

On every push to `main`, `.github/workflows/deploy.yml` calls the same Terraform
workflow with production deployment enabled. The app deployment uses
`needs: terraform`, so Terraform completes before D1 migrations and Wrangler
deployment. App-only pushes also run a plan; no-change plans proceed without
approval:

1. Run app CI, then validate Terraform in the reusable workflow.
2. Initialize the R2 backend, generate a saved plan, and publish the formatted
   report on the deployment run's **Summary** page. For merged PR commits, a
   separate production-plan comment is also posted on the merged PR. Direct
   pushes use the run summary. The binary plan is retained for seven days.
3. If there are changes, wait for approval through the `terraform-production`
   environment. Open the run, review the plan summary, and select **Review
   deployments → Approve and deploy**. Plans with no changes skip approval and apply.
4. Apply the saved plan from that run and commit, publish its result in the run
   summary, then run D1 migrations and deploy the Worker. A failure or rejected
   approval blocks application deployment.

Manual approval uses the environment's **required reviewers** setting.
Keep self-review allowed if you need to
approve your own pushes. Configure reviewers under **Settings → Environments →
terraform-production**.

Repository secrets used by plan and apply:

| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Terraform account ID and R2 endpoint |
| `CLOUDFLARE_ZONE_ID` | Zone ID for `asankov.dev`, used by the custom domain |
| `CLOUDFLARE_API_TOKEN` | Worker, D1, and R2 bucket configuration access |
| `R2_ACCESS_KEY_ID` | R2 S3 access key scoped to the state bucket |
| `R2_SECRET_ACCESS_KEY` | Matching R2 secret key |

The optional repository variable `TERRAFORM_PREVIEW_URLS_ENABLED` overrides the
preview URL setting for production plans; it defaults to `true`.

Plan comments link to the exact run and commit. Preview and production comments
are kept separate; repeated runs update the matching bot comment. Large reports
are abbreviated with a link to the full run. Resource counts come from Terraform's
JSON plan, while the diff uses its human-readable output with sensitive values
redacted. Raw JSON values are not posted. Report formatting and publishing logic
are checked with `node --test infra/plan-report.test.cjs` during validation.

The existing production concurrency group covers checks, planning, approval,
apply, and application deployment. A run waiting for approval therefore holds
up subsequent production runs. Terraform also locks R2 state during plan/apply.
If the state changes while approval is pending, Terraform rejects a stale saved
plan; rerun the full workflow to generate a fresh plan for review. Do the same if
the seven-day plan artifact has expired. Apply never generates a replacement plan.

## State and validation

Production state is stored in the R2 backend. State files, backups, plans,
credentials, and `.terraform/` are ignored by Git.

For pull requests that change `infra/`, CI runs formatting, provider
initialization with the committed lockfile, and validation without Cloudflare
credentials. PR plans and production plan/apply additionally use the repository
secrets above. Run the credential-free
checks locally with:

```bash
terraform -chdir=infra fmt -check
terraform -chdir=infra init -backend=false -input=false -lockfile=readonly
terraform -chdir=infra validate
```
