const COMPLAINT_PATTERNS = [
  /\b(ac|air conditioner|wifi|water heater|geyser|pool|door|lock)\b.*\b(not working|broken|issue|problem|faulty)\b/i,
  /\b(not happy|unhappy|terrible|awful|dirty|disappointed|complaint)\b/i,
  /\bproblem\b/i
];

const SPECIAL_REQUEST_PATTERNS = [
  /\bearly check-?in\b/i,
  /\blate check-?out\b/i,
  /\bairport transfer\b/i,
  /\bpick(?:-| )?up\b/i,
  /\bdecor(?:ation|ations)?\b/i,
  /\bextra bed\b/i,
  /\bchef\b/i
];

const CHECKIN_PATTERNS = [
  /\bcheck-?in\b/i,
  /\bcheck-?out\b/i,
  /\bwifi\b/i,
  /\bwi-fi\b/i,
  /\bpassword\b/i,
  /\bcaretaker\b/i
];

const AVAILABILITY_PATTERNS = [
  /\bavailable\b/i,
  /\bavailability\b/i,
  /\bvacan[ct]\b/i,
  /\bfrom\b.+\bto\b/i,
  /\b(april|may|june|july|august|september|october|november|december|january|february|march)\b/i
];

const PRICING_PATTERNS = [
  /\brate\b/i,
  /\bprice\b/i,
  /\bpricing\b/i,
  /\bcost\b/i,
  /\btariff\b/i,
  /\bquote\b/i,
  /\bhow much\b/i
];

const GENERAL_PATTERNS = [
  /\bpets?\b/i,
  /\bparking\b/i,
  /\bpolicy\b/i
];

function countMatches(text, patterns) {
  return patterns.reduce((count, pattern) => count + (pattern.test(text) ? 1 : 0), 0);
}

export function classifyQuery(messageText) {
  const text = messageText.trim();
  const scores = {
    complaint: countMatches(text, COMPLAINT_PATTERNS) * 3,
    special_request: countMatches(text, SPECIAL_REQUEST_PATTERNS) * 2,
    post_sales_checkin: countMatches(text, CHECKIN_PATTERNS) * 2,
    pre_sales_availability: countMatches(text, AVAILABILITY_PATTERNS) * 2,
    pre_sales_pricing: countMatches(text, PRICING_PATTERNS) * 2,
    general_enquiry: countMatches(text, GENERAL_PATTERNS)
  };

  if (/\bfor \d+ (adult|adults|guest|guests)\b/i.test(text)) {
    scores.pre_sales_pricing += 1;
  }

  if (/\b\d+\s*(night|nights)\b/i.test(text)) {
    scores.pre_sales_pricing += 1;
  }

  if (/\b(check-?in|check-?out)\b/i.test(text) && /\bearly|late\b/i.test(text)) {
    scores.special_request += 2;
  }

  if (/\bbooking\b/i.test(text) && /\bconfirmed\b/i.test(text)) {
    scores.post_sales_checkin += 1;
  }

  const orderedCandidates = [
    "complaint",
    "special_request",
    "post_sales_checkin",
    "pre_sales_availability",
    "pre_sales_pricing",
    "general_enquiry"
  ];

  let queryType = "general_enquiry";
  let topScore = 0;

  for (const candidate of orderedCandidates) {
    if (scores[candidate] > topScore) {
      topScore = scores[candidate];
      queryType = candidate;
    }
  }

  const matchedCategories = Object.values(scores).filter((score) => score > 0).length;
  const confidenceHint = topScore >= 4 ? 0.94 : topScore >= 2 ? 0.82 : 0.68;

  return {
    queryType,
    classificationScore: topScore,
    matchedCategories,
    confidenceHint,
    signals: scores
  };
}
