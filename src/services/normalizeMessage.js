import crypto from "node:crypto";
import { PROPERTY_CONTEXT } from "../constants.js";
import { classifyQuery } from "./classifyQuery.js";

export function normalizeInboundMessage(payload) {
  const classification = classifyQuery(payload.message);

  return {
    normalizedMessage: {
      message_id: crypto.randomUUID(),
      source: payload.source,
      guest_name: payload.guest_name,
      message_text: payload.message,
      timestamp: payload.timestamp,
      booking_ref: payload.booking_ref,
      property_id: payload.property_id,
      query_type: classification.queryType
    },
    classification,
    propertyContext: PROPERTY_CONTEXT[payload.property_id] ?? null
  };
}
