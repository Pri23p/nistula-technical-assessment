export function calculateConfidence({
  queryType,
  classification,
  propertyContext,
  normalizedMessage
}) {
  const baseByType = {
    pre_sales_availability: 0.84,
    pre_sales_pricing: 0.83,
    post_sales_checkin: 0.89,
    special_request: 0.75,
    complaint: 0.4,
    general_enquiry: 0.78
  };

  let score = baseByType[queryType] ?? 0.7;

  if (propertyContext) {
    score += 0.04;
  } else {
    score -= 0.18;
  }

  if (normalizedMessage.booking_ref) {
    score += 0.02;
  }

  if (normalizedMessage.timestamp) {
    score += 0.01;
  }

  if (classification.confidenceHint >= 0.9) {
    score += 0.03;
  } else if (classification.confidenceHint >= 0.8) {
    score += 0.01;
  } else {
    score -= 0.05;
  }

  if (classification.matchedCategories > 1) {
    score -= 0.07;
  }

  if (queryType === "complaint") {
    score -= 0.1;
  }

  score = Math.max(0.05, Math.min(0.99, score));

  return Number(score.toFixed(2));
}

export function determineAction(queryType, confidenceScore) {
  if (queryType === "complaint" || confidenceScore < 0.6) {
    return "escalate";
  }

  if (confidenceScore > 0.85) {
    return "auto_send";
  }

  return "agent_review";
}
