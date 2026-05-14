import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";

function buildTestApp() {
  const aiClient = {
    async draftReply({ normalizedMessage }) {
      const replies = {
        pre_sales_availability: "Hi Rahul! Great news, Villa B1 is available from April 20 to 24. The rate for 2 adults is INR 18,000 per night, so the total for 4 nights would be INR 72,000 before any additional services.",
        post_sales_checkin: "Hi Ananya! Check-in is from 2pm and check-out is at 11am. The WiFi password is Nistula@2024. Our caretaker is available from 8am to 10pm if you need anything during your stay.",
        complaint: "Hi Karan, I am sorry to hear about the AC issue. I am escalating this to our team right away so they can assist you as quickly as possible."
      };

      return replies[normalizedMessage.query_type] ?? "Hi! Thanks for reaching out. Our team will help you shortly.";
    }
  };

  return createApp({ aiClient });
}

test("classifies availability plus pricing as pre_sales_availability and auto_send", async () => {
  const app = buildTestApp();
  const response = await request(app)
    .post("/webhook/message")
    .send({
      source: "whatsapp",
      guest_name: "Rahul Sharma",
      message: "Is the villa available from April 20 to 24? What is the rate for 2 adults?",
      timestamp: "2026-05-05T10:30:00Z",
      booking_ref: "NIS-2024-0891",
      property_id: "villa-b1"
    });

  assert.equal(response.status, 200);
  assert.match(response.body.message_id, /^[0-9a-f-]{36}$/i);
  assert.equal(response.body.query_type, "pre_sales_availability");
  assert.equal(response.body.action, "auto_send");
  assert.equal(typeof response.body.confidence_score, "number");
  assert.match(response.body.drafted_reply, /available from April 20 to 24/i);
});

test("classifies check-in and wifi messages as post_sales_checkin", async () => {
  const app = buildTestApp();
  const response = await request(app)
    .post("/webhook/message")
    .send({
      source: "airbnb",
      guest_name: "Ananya Sen",
      message: "Hi, what time can we check in and what is the WiFi password?",
      timestamp: "2026-05-08T08:15:00Z",
      booking_ref: "NIS-2024-0901",
      property_id: "villa-b1"
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.query_type, "post_sales_checkin");
  assert.equal(response.body.action, "auto_send");
  assert.ok(response.body.confidence_score > 0.85);
});

test("known alternate property context avoids missing-property confidence penalty", async () => {
  const app = buildTestApp();
  const response = await request(app)
    .post("/webhook/message")
    .send({
      source: "direct",
      guest_name: "Priya Malhotra",
      message: "Hi, is Sunset Villa S2 available from June 5 to 10? What is the rate for 6 guests, and do you have parking?",
      timestamp: "2026-05-13T11:00:00Z",
      booking_ref: "NIS-2026-1002",
      property_id: "sunset-villa-s2"
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.query_type, "pre_sales_availability");
  assert.equal(response.body.action, "auto_send");
  assert.ok(response.body.confidence_score > 0.85);
});

test("known ocean property context avoids missing-property confidence penalty", async () => {
  const app = buildTestApp();
  const response = await request(app)
    .post("/webhook/message")
    .send({
      source: "direct",
      guest_name: "Aarav Nair",
      message: "Is Oceanview Cottage C3 available from May 10 to 15? Do you allow small pets and is airport transfer available?",
      timestamp: "2026-05-13T10:30:00Z",
      booking_ref: "NIS-2026-1001",
      property_id: "ocean-c3"
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.query_type, "pre_sales_availability");
  assert.equal(response.body.action, "auto_send");
  assert.ok(response.body.confidence_score > 0.85);
});

test("complaints are escalated regardless of confidence", async () => {
  const app = buildTestApp();
  const response = await request(app)
    .post("/webhook/message")
    .send({
      source: "booking_com",
      guest_name: "Karan Mehta",
      message: "The AC is not working and I am not happy with the stay.",
      timestamp: "2026-05-10T19:45:00Z",
      booking_ref: "NIS-2024-0910",
      property_id: "villa-b1"
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.query_type, "complaint");
  assert.equal(response.body.action, "escalate");
  assert.ok(response.body.confidence_score < 0.6);
});

test("invalid payloads return a validation error", async () => {
  const app = buildTestApp();
  const response = await request(app)
    .post("/webhook/message")
    .send({
      source: "email",
      guest_name: "",
      message: "",
      timestamp: "not-a-date",
      booking_ref: "",
      property_id: ""
    });

  assert.equal(response.status, 400);
  assert.equal(response.body.error, "validation_error");
  assert.ok(Array.isArray(response.body.details));
  assert.ok(response.body.details.length >= 3);
});

test("invalid JSON returns a 400 invalid_json response", async () => {
  const app = buildTestApp();
  const response = await request(app)
    .post("/webhook/message")
    .set("Content-Type", "application/json")
    .send('{"source":"whatsapp"');

  assert.equal(response.status, 400);
  assert.equal(response.body.error, "invalid_json");
  assert.deepEqual(response.body.details, ["Request body must contain valid JSON."]);
});

test("anthropic client failures are converted into reply_generation_failed", async () => {
  const app = createApp({
    aiClient: {
      async draftReply() {
        throw new Error("Claude API request failed with status 529: upstream overloaded");
      }
    }
  });

  const response = await request(app)
    .post("/webhook/message")
    .send({
      source: "whatsapp",
      guest_name: "Rahul Sharma",
      message: "Is the villa available from April 20 to 24?",
      timestamp: "2026-05-05T10:30:00Z",
      booking_ref: "NIS-2024-0891",
      property_id: "villa-b1"
    });

  assert.equal(response.status, 502);
  assert.equal(response.body.error, "reply_generation_failed");
  assert.equal(response.body.query_type, "pre_sales_availability");
  assert.match(response.body.details, /status 529/i);
});
