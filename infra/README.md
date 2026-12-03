# Infrastructure

Terraform manages every infrastructure resource declared by this repository:

| Resource | Terraform address | Configuration |
| --- | --- | --- |
| Worker | `cloudflare_worker.api` | Name `api`, observability enabled, workers.dev enabled, configurable preview URLs |
| D1 database | `cloudflare_d1_database.invoicer` | Name `invoicer`, Terraform deletion guard |
| State bucket | `cloudflare_r2_bucket.terraform_state` | Private `invoice-api-terraform-state` bucket, Terraform deletion guard |

All resources use `prevent_destroy`. This blocks Terraform deletion/replacement
while their resource blocks remain in configuration; it is not Cloudflare-side
deletion protection.

Worker code, `public/` assets, compatibility settings, and the `invoicer` binding
are deployed as application versions by Wrangler using `wrangler.jsonc`. SQL
schema changes stay in `migrations/` and are applied by the deployment workflow.
Terraform does not upload code, replace a deployed version, or run migrations.
This uses Cloudflare's beta `cloudflare_worker` resource, which supports
[managing the Worker independently of Wrangler deployments](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/).

There are no custom domains, DNS records, zone routes, KV namespaces,
queues, or application storage buckets declared in this checkout. Resources
configured only in the dashboard must be added separately if they exist.
GitHub Actions secrets are supplied externally, as described in the root README.

## Initialize

Use Terraform 1.10 or later (CI uses 1.14.6). For a new checkout, configure access
to the existing infrastructure and remote state from the repository root:

```bash
cp -n infra/terraform.tfvars.example infra/terraform.tfvars
# Edit infra/terraform.tfvars with your Cloudflare account ID and current preview URL setting.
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
Commit `.terraform.lock.hcl` when upgrading providers.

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
Infrastructure applies are manual; GitHub Actions only validates Terraform.

## State and validation

Production state is stored in the R2 backend. State files, backups, plans,
credentials, and `.terraform/` are ignored by Git.

CI runs formatting, provider initialization with the committed lockfile, and
validation without Cloudflare credentials. Run these checks locally with:

```bash
terraform -chdir=infra fmt -check
terraform -chdir=infra init -backend=false -input=false -lockfile=readonly
terraform -chdir=infra validate
```
