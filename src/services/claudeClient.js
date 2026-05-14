import { CLAUDE_API_URL } from "../constants.js";

function formatPropertyContext(propertyContext) {
  if (!propertyContext) {
    return "Property context unavailable for this property_id. Be transparent and avoid inventing details.";
  }

  const lines = [
    `Property: ${propertyContext.propertyName}`,
    `Bedrooms: ${propertyContext.bedrooms} | Max guests: ${propertyContext.maxGuests}${propertyContext.privatePool !== undefined ? ` | Private pool: ${propertyContext.privatePool ? "Yes" : "No"}` : ""}${propertyContext.seaView !== undefined ? ` | Sea view: ${propertyContext.seaView ? "Yes" : "No"}` : ""}${propertyContext.beachAccess !== undefined ? ` | Beach access: ${propertyContext.beachAccess ? "Yes" : "No"}` : ""}`,
    `Check-in: ${propertyContext.checkIn} | Check-out: ${propertyContext.checkOut}`,
    `Base rate: INR ${propertyContext.baseRate.toLocaleString("en-IN")} per night (up to ${propertyContext.baseOccupancy} guests)`,
    `Extra guest: INR ${propertyContext.extraGuestPerNight.toLocaleString("en-IN")} per night per person`,
    `WiFi password: ${propertyContext.wifiPassword}`,
    `Caretaker: Available ${propertyContext.caretakerAvailability}`
  ];

  if (propertyContext.chefOnCall) {
    lines.push(`Chef on call: ${propertyContext.chefOnCall}`);
  }

  if (propertyContext.privateChef) {
    lines.push(`Private chef: ${propertyContext.privateChef}`);
  }

  if (propertyContext.poolHeating) {
    lines.push(`Pool heating: ${propertyContext.poolHeating}`);
  }

  if (propertyContext.airportTransfer) {
    lines.push(`Airport transfer: ${propertyContext.airportTransfer}`);
  }

  if (propertyContext.breakfastIncluded) {
    lines.push(`Breakfast included: ${propertyContext.breakfastIncluded}`);
  }

  if (propertyContext.petPolicy) {
    lines.push(`Pet policy: ${propertyContext.petPolicy}`);
  }

  if (propertyContext.parking) {
    lines.push(`Parking: ${propertyContext.parking}`);
  }

  if (propertyContext.april20To24Availability) {
    lines.push(`Availability April 20-24: ${propertyContext.april20To24Availability}`);
  }

  if (propertyContext.may10To15Availability) {
    lines.push(`Availability May 10-15: ${propertyContext.may10To15Availability}`);
  }

  if (propertyContext.june5To10Availability) {
    lines.push(`Availability June 5-10: ${propertyContext.june5To10Availability}`);
  }

  lines.push(`Cancellation: ${propertyContext.cancellation}`);

  return lines.join("\n");
}

function buildPrompt(normalizedMessage, propertyContext) {
  return [
    "You are a guest communications assistant for Nistula hospitality.",
    "Draft a concise, warm reply for the guest using only the supplied property context.",
    "If the guest asks for something not covered by the context, say the team will confirm it.",
    "Do not invent policies, amenities, or availability beyond the provided context.",
    "Return JSON only with this shape:",
    '{"drafted_reply":"string"}',
    "",
    "Normalized guest message:",
    JSON.stringify(normalizedMessage, null, 2),
    "",
    "Property context:",
    formatPropertyContext(propertyContext)
  ].join("\n");
}

function extractTextFromClaudeResponse(responseJson) {
  const textBlock = responseJson?.content?.find((item) => item.type === "text");

  if (!textBlock?.text) {
    throw new Error("Claude response did not include a text block.");
  }

  return textBlock.text;
}

function parseDraftedReply(rawText) {
  const cleanedText = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleanedText);
    if (typeof parsed.drafted_reply === "string" && parsed.drafted_reply.trim()) {
      return parsed.drafted_reply.trim();
    }
  } catch {
    const match = cleanedText.match(/"drafted_reply"\s*:\s*"([\s\S]*?)"/);
    if (match?.[1]) {
      return match[1].replace(/\\"/g, "\"").trim();
    }
  }

  throw new Error("Unable to parse drafted_reply from Claude output.");
}

export class ClaudeClient {
  constructor({
    apiKey = process.env.ANTHROPIC_API_KEY,
    model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
    anthropicVersion = process.env.ANTHROPIC_VERSION || "2023-06-01",
    fetchImpl = globalThis.fetch
  } = {}) {
    this.apiKey = apiKey;
    this.model = model;
    this.anthropicVersion = anthropicVersion;
    this.fetchImpl = fetchImpl;
  }

  async draftReply({ normalizedMessage, propertyContext }) {
    if (!this.apiKey) {
      throw new Error("ANTHROPIC_API_KEY is missing.");
    }

    const response = await this.fetchImpl(CLAUDE_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": this.anthropicVersion
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 300,
        temperature: 0.2,
        messages: [
          {
            role: "user",
            content: buildPrompt(normalizedMessage, propertyContext)
          }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Claude API request failed with status ${response.status}: ${errorText}`);
    }

    const responseJson = await response.json();
    const rawText = extractTextFromClaudeResponse(responseJson);

    return parseDraftedReply(rawText);
  }
}
