-- Adds AI disposition metadata for Telegram-imported posts.
-- Existing posts retain their current publication state and are not reclassified.
ALTER TABLE `posts`
  ADD COLUMN `ai_disposition` text NOT NULL DEFAULT 'not_applicable',
  ADD COLUMN `ai_reason` text NULL,
  ADD COLUMN `ai_confidence` int NULL;
