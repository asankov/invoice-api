terraform {
  # R2 speaks the S3 API. The account-specific endpoint is supplied through
  # AWS_ENDPOINT_URL_S3; credentials use AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY.
  backend "s3" {
    bucket = "invoice-api-terraform-state"
    key    = "invoice-api/production/terraform.tfstate"
    region = "auto"

    use_lockfile = true

    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
    use_path_style              = true
  }
}
