-- Track processed Telegram update_id values to prevent duplicate webhook execution
CREATE TABLE IF NOT EXISTS processed_telegram_updates (
  update_id INTEGER PRIMARY KEY,
  processed_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_processed_updates_at ON processed_telegram_updates(processed_at);
