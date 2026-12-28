-- Backwards-compatible tracking of per-event Telegram live score message IDs
-- and rendered content hashes so hourly score updates edit existing channel
-- messages in place instead of posting duplicates.

ALTER TABLE live_score_cache ADD COLUMN telegram_message_id INTEGER;
ALTER TABLE live_score_cache ADD COLUMN last_rendered_hash TEXT;
