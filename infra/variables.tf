variable "cloudflare_account_id" {
  description = "Cloudflare account containing the api Worker and invoicer D1 database."
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{32}$", var.cloudflare_account_id))
    error_message = "Provide the 32-character Cloudflare account ID."
  }
}

variable "cloudflare_zone_id" {
  description = "Cloudflare zone ID for asankov.dev, containing the invoices custom domain."
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{32}$", var.cloudflare_zone_id))
    error_message = "Provide the 32-character Cloudflare zone ID for asankov.dev."
  }
}

variable "preview_urls_enabled" {
  description = "Whether Worker version preview URLs are enabled. Match the existing setting before the first apply."
  type        = bool
  default     = true
}
