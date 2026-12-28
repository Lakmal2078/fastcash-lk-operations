-- Additive, backwards-compatible reliability and responsible-gaming hardening.
-- 1. Recoverable Telegram webhook update deduplication (PROCESSING / COMPLETED / FAILED).
-- 2. Explicit onboarding, age confirmation, cooling-off, and granular notification preferences.

ALTER TABLE processed_telegram_updates ADD COLUMN status TEXT NOT NULL DEFAULT 'COMPLETED';
ALTER TABLE processed_telegram_updates ADD COLUMN lease_expires_at TEXT;
ALTER TABLE processed_telegram_updates ADD COLUMN error TEXT;

ALTER TABLE user_safety_preferences ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_safety_preferences ADD COLUMN age_confirmed_at TEXT;
ALTER TABLE user_safety_preferences ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE user_safety_preferences ADD COLUMN cooling_off_until TEXT;
ALTER TABLE user_safety_preferences ADD COLUMN notify_transactions INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_safety_preferences ADD COLUMN notify_support INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_safety_preferences ADD COLUMN notify_sports INTEGER NOT NULL DEFAULT 0;
