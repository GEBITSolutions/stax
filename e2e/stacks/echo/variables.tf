variable "example_input" {
  description = "Value echoed back as the message output."
  type        = string
}

variable "expected_input" {
  description = "Expected input for infrastructure-plan E2E; omitted by the deploy scenario."
  type        = string
  default     = null
}

variable "inert_sentinel" {
  description = "Inert fixture used to check plan artifact contents."
  type        = string
  default     = null
}
