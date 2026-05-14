import { SUPPORTED_SOURCES } from "../constants.js";

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateWebhookPayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== "object") {
    return ["Payload must be a JSON object."];
  }

  if (!SUPPORTED_SOURCES.includes(payload.source)) {
    errors.push(`source must be one of: ${SUPPORTED_SOURCES.join(", ")}`);
  }

  for (const field of ["guest_name", "message", "timestamp", "booking_ref", "property_id"]) {
    if (!isNonEmptyString(payload[field])) {
      errors.push(`${field} is required and must be a non-empty string`);
    }
  }

  if (isNonEmptyString(payload.timestamp) && Number.isNaN(Date.parse(payload.timestamp))) {
    errors.push("timestamp must be a valid ISO-8601 datetime string");
  }

  return errors;
}
