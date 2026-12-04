resource "cloudflare_workers_custom_domain" "invoices" {
  account_id       = var.cloudflare_account_id
  zone_id          = var.cloudflare_zone_id
  hostname         = "invoices.asankov.dev"
  service          = cloudflare_worker.api.name
  enabled          = true
  previews_enabled = false

  lifecycle {
    prevent_destroy = true
  }
}
