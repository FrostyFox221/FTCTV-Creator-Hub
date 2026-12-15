-- Apply once to add date-specific schedule rows while preserving legacy weekday templates.
-- Drizzle schema push can apply the same change from lib/db/src/schema/schedule.ts.
ALTER TABLE `schedule` ADD COLUMN `schedule_date` text NULL AFTER `date`;
