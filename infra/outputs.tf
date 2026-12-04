output "worker_id" {
  description = "Immutable Worker ID (distinct from its name)."
  value       = cloudflare_worker.api.id
}

output "worker_name" {
  description = "Worker name used by Wrangler."
  value       = cloudflare_worker.api.name
}

output "database_id" {
  description = "D1 UUID; must match d1_databases[0].database_id in wrangler.jsonc."
  value       = cloudflare_d1_database.invoicer.id
}

output "state_bucket_name" {
  description = "Private R2 bucket containing Terraform state and its lock file."
  value       = cloudflare_r2_bucket.terraform_state.name
}

output "app_url" {
  description = "Production app URL, protected by the Worker's Cloudflare Access policy."
  value       = "https://${cloudflare_workers_custom_domain.invoices.hostname}/"
}
