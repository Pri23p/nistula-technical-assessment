# Part 3 Written Answers

## Question A - The Immediate Response

Hi [Guest Name], I am really sorry you are dealing with this so late at night, especially with breakfast guests arriving in a few hours. I have marked this as urgent and escalated it to our on-call support team right away so they can work on restoring hot water as quickly as possible. I also understand your request for a refund for tonight. I do not want to make a promise before the team reviews the situation properly, but I have included that in the escalation so a senior team member can come back to you with a fair resolution.

Why this response works:

- It acknowledges the inconvenience and the time sensitivity instead of sending a generic apology.
- It shows action immediately, which is more reassuring than saying "we will look into it."
- It does not over-promise on compensation, which is important for trust and operational accuracy.
- It keeps the tone calm and human, which matters most in hospitality escalation scenarios.

## Question B - The System Design

I would design the platform to treat this as both a guest communication event and an operations incident.

At the messaging layer, the webhook should classify the message as a `complaint`, assign a low-confidence outcome for auto-resolution, and force the routing action to `escalate`. The system should store the inbound payload, normalized message, classification result, confidence score, AI draft, and final workflow action so the team has a complete audit trail.

At the incident layer, the system should create a high-priority case linked to:

- the guest profile
- the active conversation
- the reservation, if available
- the property, in this case Villa B1
- the complaint category, in this case hot water / maintenance

That case should trigger an escalation workflow with three practical safeguards:

1. Notify the right people, not just everyone.
The first alert should go to the on-call operations manager, property caretaker, and guest relations lead through dependable channels such as WhatsApp, SMS, email, and an internal dashboard.

2. Start SLA timers immediately.
The system should start an acknowledgment timer, for example 10 minutes, and a guest-update timer, for example 30 minutes. If no one acknowledges the issue in time, the alert should escalate to the next manager automatically.

3. Keep the guest informed during silence.
If the issue is still unresolved after a threshold, the system should send a short follow-up such as: "Our urgent support team is still working on this and a senior team member has been looped in."

The key idea is that good automation here is not about replying once. It is about creating accountability, traceability, and time-based escalation until a human owner takes over.

## Question C - The Learning

If this is the third hot water complaint in two months, I would treat it as a reliability signal, not an isolated support issue.

The system should aggregate complaints by:

- property
- issue type
- time window
- severity

Once a threshold is crossed, it should trigger a property-level risk workflow. In this case, Villa B1 should be flagged for a recurring maintenance issue, and that flag should become visible in both operations and guest support tools.

The actions I would automate next are:

1. Open a preventive maintenance task.
This turns repeated complaints into a concrete operational ticket instead of leaving them buried in message history.

2. Add a pre-arrival verification checklist.
Before the next guest checks in, the caretaker should confirm that hot water is working and log the result.

3. Expose risk context to agents.
If a guest writes before arrival, the support team should see that the property recently had repeated hot water complaints so they can verify the issue proactively.

4. Track recurrence as a business metric.
I would monitor repeat complaint rate per property because it is a strong signal for both guest satisfaction and brand risk.

The broader lesson is that the best hospitality systems should learn at the property level, not only at the conversation level. A strong support platform should not just respond well to the third complaint. It should reduce the chance of a fourth one happening.
