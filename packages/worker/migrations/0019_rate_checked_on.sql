-- The day a price was last checked against its source (ADR 0039). NULL means we don't know.
ALTER TABLE rates ADD COLUMN checked_on TEXT;

-- The first prices recorded that day at the end of their source, as "read 2026-12-22".
UPDATE rates SET checked_on = substr(source, instr(source, 'read ') + 5, 10)
WHERE source GLOB '*read [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'
  AND substr(source, instr(source, 'read ') + 5, 10) GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]';
