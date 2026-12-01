resource "terraform_data" "echo" {
  input = var.example_input

  lifecycle {
    precondition {
      condition     = var.expected_input == null || (var.example_input == var.expected_input && var.inert_sentinel == "e2e-inert-input-sentinel-6f9c")
      error_message = "The infrastructure-plan E2E inputs did not resolve to their expected values."
    }
  }
}
