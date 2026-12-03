# Bootstrap this bucket before initializing the R2 backend, then import it.
# Its name must match backend.tf. Keep it private; do not attach a public domain
# or enable r2.dev access for Terraform state.
resource "cloudflare_r2_bucket" "terraform_state" {
  account_id    = var.cloudflare_account_id
  name          = "invoice-api-terraform-state"
  jurisdiction  = "default"
  storage_class = "Standard"

  lifecycle {
    prevent_destroy = true
  }
}
