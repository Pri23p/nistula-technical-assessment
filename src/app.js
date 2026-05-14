import express from "express";
import { normalizeInboundMessage } from "./services/normalizeMessage.js";
import { calculateConfidence, determineAction } from "./services/confidence.js";
import { validateWebhookPayload } from "./services/validatePayload.js";
import { ClaudeClient } from "./services/claudeClient.js";

export function createApp({ aiClient = new ClaudeClient() } = {}) {
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/webhook/message", async (req, res) => {
    const errors = validateWebhookPayload(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        error: "validation_error",
        details: errors
      });
    }

    const { normalizedMessage, classification, propertyContext } = normalizeInboundMessage(req.body);

    try {
      const draftedReply = await aiClient.draftReply({
        normalizedMessage,
        propertyContext
      });

      const confidenceScore = calculateConfidence({
        queryType: normalizedMessage.query_type,
        classification,
        propertyContext,
        normalizedMessage
      });

      return res.status(200).json({
        message_id: normalizedMessage.message_id,
        query_type: normalizedMessage.query_type,
        drafted_reply: draftedReply,
        confidence_score: confidenceScore,
        action: determineAction(normalizedMessage.query_type, confidenceScore)
      });
    } catch (error) {
      const statusCode = error.message.includes("ANTHROPIC_API_KEY is missing") ? 500 : 502;

      return res.status(statusCode).json({
        error: "reply_generation_failed",
        message_id: normalizedMessage.message_id,
        query_type: normalizedMessage.query_type,
        details: error.message
      });
    }
  });

  app.use((error, _req, res, next) => {
    if (error instanceof SyntaxError && "body" in error) {
      return res.status(400).json({
        error: "invalid_json",
        details: ["Request body must contain valid JSON."]
      });
    }

    return next(error);
  });

  return app;
}
