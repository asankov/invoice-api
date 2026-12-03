# Resource names match wrangler.jsonc and the existing deployment workflow.
# Versions (code, assets, compatibility settings and bindings) remain managed by
# Wrangler. This resource manages only the Worker itself and its settings.
resource "cloudflare_worker" "api" {
  account_id = var.cloudflare_account_id
  name       = "api"

  observability = {
    enabled = true
  }

  subdomain = {
    enabled          = true
    previews_enabled = var.preview_urls_enabled
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_d1_database" "invoicer" {
  account_id = var.cloudflare_account_id
  name       = "invoicer"

  lifecycle {
    prevent_destroy = true
  }
}
