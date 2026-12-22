-- Apply once to store the schedule display type separately from the archive-card genre.
ALTER TABLE `schedule` ADD COLUMN `program_type` text NULL AFTER `genre`;

-- Preserve existing schedule classifications entered through the first selector version.
UPDATE `schedule`
SET `program_type` = `genre`
WHERE `program_type` IS NULL
  AND `genre` IN (
    'Шоу', 'Интерактивное шоу', 'Развлекательная программа', 'Телеигра', 'Кино',
    'Анимационный фильм', 'Мультфильм', 'Сериал', 'Анимационный сериал', 'Мультсериал',
    'Новости', 'Информационная программа', 'Научпоп', 'Документальный фильм',
    'Документальный сериал', 'Концерт', 'Спорт', 'Детская программа', 'Другое'
  );
