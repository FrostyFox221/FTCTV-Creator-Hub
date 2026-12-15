-- Apply after 0001_schedule_date.mysql.sql.
-- Program metadata is stored independently so a title/poster can be reused by many airings.
CREATE TABLE `programs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` text NOT NULL,
  `poster_url` text NULL,
  `age_rating` text NULL,
  `genre` text NULL,
  `creators` text NULL,
  `cast` text NULL,
  `description` text NULL,
  `country` text NULL,
  `release_year` int NULL,
  `duration_minutes` int NULL,
  `trailer_url` text NULL,
  `published` boolean NOT NULL DEFAULT true,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE `schedule`
  ADD COLUMN `program_id` int NULL AFTER `schedule_date`,
  ADD CONSTRAINT `schedule_program_id_fk` FOREIGN KEY (`program_id`) REFERENCES `programs` (`id`) ON DELETE SET NULL;
