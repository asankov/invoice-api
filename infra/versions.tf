terraform {
  required_version = ">= 1.10.0, < 2.0.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.29"
    }
  }
}

# Authentication comes from CLOUDFLARE_API_TOKEN.
provider "cloudflare" {}
