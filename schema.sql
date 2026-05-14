-- Part 2 SQL with comments
-- Nistula unified messaging platform schema for PostgreSQL
--
-- Design goals covered:
-- 1. One guest profile across all channels
-- 2. All messages across all channels in one table
-- 3. Conversations linked to guests and reservations
-- 4. Tracking AI drafted / agent edited / auto-sent
-- 5. AI confidence score and query type stored per inbound message

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Using enums keeps the core workflow values constrained and readable.
CREATE TYPE channel_source AS ENUM (
  'whatsapp',
  'booking_com',
  'airbnb',
  'instagram',
  'direct'
);

CREATE TYPE message_direction AS ENUM (
  'inbound',
  'outbound'
);

CREATE TYPE query_type AS ENUM (
  'pre_sales_availability',
  'pre_sales_pricing',
  'post_sales_checkin',
  'special_request',
  'complaint',
  'general_enquiry'
);

CREATE TYPE message_handling_status AS ENUM (
  'received',
  'ai_drafted',
  'agent_edited',
  'auto_sent',
  'sent',
  'failed',
  'escalated'
);

-- Master guest record.
-- One row represents the person/entity Nistula wants to treat as a single guest,
-- even if they contact the business through multiple channels.
CREATE TABLE guest_profiles (
  guest_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  preferred_language VARCHAR(50),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE guest_profiles IS
'Canonical guest profile table. One record per guest across all messaging channels.';

-- Channel identities are separated from the main guest record because the same
-- guest can appear under different platform-specific ids/usernames across channels.
CREATE TABLE guest_channel_identities (
  guest_channel_identity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id UUID NOT NULL REFERENCES guest_profiles(guest_id) ON DELETE CASCADE,
  source channel_source NOT NULL,
  external_guest_id VARCHAR(255),
  external_username VARCHAR(255),
  external_thread_hint VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source, external_guest_id),
  UNIQUE (source, external_username)
);

COMMENT ON TABLE guest_channel_identities IS
'Maps a canonical guest to channel-specific identities such as Airbnb guest ids, Instagram handles, or WhatsApp numbers.';

-- Property catalog is small here but useful for referential integrity and future reporting.
CREATE TABLE properties (
  property_id VARCHAR(100) PRIMARY KEY,
  property_name VARCHAR(255) NOT NULL,
  city VARCHAR(100),
  state VARCHAR(100),
  country VARCHAR(100) DEFAULT 'India',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE properties IS
'Reference table for Nistula properties mentioned in reservations and messages.';

-- Reservation is intentionally lightweight.
-- It anchors conversations and messages to an actual booking lifecycle when available.
CREATE TABLE reservations (
  reservation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_ref VARCHAR(100) NOT NULL UNIQUE,
  guest_id UUID NOT NULL REFERENCES guest_profiles(guest_id),
  property_id VARCHAR(100) NOT NULL REFERENCES properties(property_id),
  source channel_source NOT NULL,
  check_in_date DATE,
  check_out_date DATE,
  guest_count INTEGER CHECK (guest_count IS NULL OR guest_count > 0),
  reservation_status VARCHAR(50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE reservations IS
'Reservation records tied to guests and properties. Conversations may reference a reservation when a booking exists.';

-- A conversation groups many messages for one guest, optionally around one reservation.
-- Keeping reservation nullable allows pre-sales conversations before a booking is created.
CREATE TABLE conversations (
  conversation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id UUID NOT NULL REFERENCES guest_profiles(guest_id),
  reservation_id UUID REFERENCES reservations(reservation_id) ON DELETE SET NULL,
  source channel_source NOT NULL,
  property_id VARCHAR(100) REFERENCES properties(property_id) ON DELETE SET NULL,
  subject VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'open',
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ
);

COMMENT ON TABLE conversations IS
'Thread-level grouping for messages. Linked to a guest and optionally to a reservation for pre-booking and post-booking flows.';

-- Single unified message table for every channel and direction.
-- This is the central event table for the platform.
CREATE TABLE messages (
  message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(conversation_id) ON DELETE CASCADE,
  guest_id UUID NOT NULL REFERENCES guest_profiles(guest_id),
  reservation_id UUID REFERENCES reservations(reservation_id) ON DELETE SET NULL,
  property_id VARCHAR(100) REFERENCES properties(property_id) ON DELETE SET NULL,
  source channel_source NOT NULL,
  direction message_direction NOT NULL,
  external_message_id VARCHAR(255),
  guest_name_snapshot VARCHAR(255),
  message_text TEXT NOT NULL,
  normalized_payload JSONB,
  query_type query_type,
  ai_confidence_score NUMERIC(4,3),
  handling_status message_handling_status NOT NULL DEFAULT 'received',
  was_ai_drafted BOOLEAN NOT NULL DEFAULT FALSE,
  was_agent_edited BOOLEAN NOT NULL DEFAULT FALSE,
  was_auto_sent BOOLEAN NOT NULL DEFAULT FALSE,
  ai_model_name VARCHAR(100),
  ai_prompt_version VARCHAR(100),
  drafted_reply_text TEXT,
  final_reply_text TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ai_confidence_score IS NULL OR (ai_confidence_score >= 0 AND ai_confidence_score <= 1)),
  CHECK (NOT was_auto_sent OR was_ai_drafted),
  CHECK (NOT was_agent_edited OR was_ai_drafted),
  CHECK (NOT was_auto_sent OR handling_status IN ('auto_sent', 'sent'))
);

COMMENT ON TABLE messages IS
'Unified message store across all channels. Stores both inbound guest messages and outbound replies in one table.';

COMMENT ON COLUMN messages.query_type IS
'Intent classification for inbound messages such as complaint or pre_sales_availability.';

COMMENT ON COLUMN messages.ai_confidence_score IS
'Confidence from 0 to 1 assigned by application logic for the inbound message and drafted response suitability.';

COMMENT ON COLUMN messages.handling_status IS
'Lifecycle marker showing whether the message was received, AI drafted, agent edited, auto-sent, escalated, or failed.';

COMMENT ON COLUMN messages.was_ai_drafted IS
'True when an AI system generated the first draft for this message or reply.';

COMMENT ON COLUMN messages.was_agent_edited IS
'True when a human agent modified the AI draft before the final outbound reply.';

COMMENT ON COLUMN messages.was_auto_sent IS
'True when the system sent the reply automatically without human review.';

-- Audit trail for reply generation and intervention steps.
-- This avoids overloading the main message row with every workflow event.
CREATE TABLE message_processing_events (
  message_processing_event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES messages(message_id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  actor_type VARCHAR(20) NOT NULL CHECK (actor_type IN ('system', 'ai', 'agent')),
  actor_id VARCHAR(100),
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE message_processing_events IS
'Append-only audit log for AI draft generation, agent edits, escalations, send attempts, and failures.';

-- Practical indexes for common lookup patterns in messaging systems.
CREATE INDEX idx_guest_channel_identities_guest_id
  ON guest_channel_identities (guest_id);

CREATE INDEX idx_reservations_guest_id
  ON reservations (guest_id);

CREATE INDEX idx_conversations_guest_id
  ON conversations (guest_id);

CREATE INDEX idx_conversations_reservation_id
  ON conversations (reservation_id);

CREATE INDEX idx_messages_conversation_id_created_at
  ON messages (conversation_id, created_at);

CREATE INDEX idx_messages_guest_id_created_at
  ON messages (guest_id, created_at);

CREATE INDEX idx_messages_reservation_id
  ON messages (reservation_id);

CREATE INDEX idx_messages_source_external_message_id
  ON messages (source, external_message_id);

CREATE INDEX idx_messages_query_type
  ON messages (query_type);

CREATE INDEX idx_messages_handling_status
  ON messages (handling_status);

-- Useful for message replay, debugging webhook transformations, and future search filters.
CREATE INDEX idx_messages_normalized_payload_gin
  ON messages USING GIN (normalized_payload);

-- Partial index for the operations queue where complaints and escalations need fast visibility.
CREATE INDEX idx_messages_escalation_queue
  ON messages (created_at DESC)
  WHERE query_type = 'complaint' OR handling_status = 'escalated';

CREATE INDEX idx_message_processing_events_message_id_created_at
  ON message_processing_events (message_id, created_at);

-- Short design notes:
-- 1. guest_profiles is the canonical "one guest" table, while guest_channel_identities
--    absorbs channel-specific identifiers. This avoids duplicating guests when the same
--    person writes from WhatsApp and Airbnb.
-- 2. messages is intentionally unified rather than split by channel, because analytics,
--    support tooling, and AI workflows usually need one chronological stream.
-- 3. conversations and reservations are decoupled: a conversation may exist before a
--    reservation is created, but can still be linked later once a booking_ref is known.
-- 4. AI workflow flags live on messages for fast querying, while message_processing_events
--    stores the full audit trail so history is preserved without making the main table noisy.
-- 5. The schema includes both analytical indexes and operational indexes. The GIN index helps
--    inspect normalized payloads later, while the partial escalation index keeps urgent cases
--    fast to query from a support dashboard.
--
-- Hardest design decision:
-- The hardest design decision was how to model "one guest across all channels" without
-- pretending that channel identities are always cleanly resolvable. In practice, the same
-- guest might appear with a phone number on WhatsApp, a platform user id on Airbnb, and a
-- different display name on Instagram. I separated guest_profiles from guest_channel_identities
-- so the platform can keep a canonical guest record while still storing many channel-specific
-- identities and merging them over time as operations teams gain confidence in the match.
