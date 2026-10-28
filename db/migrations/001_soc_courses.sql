CREATE TABLE IF NOT EXISTS soc_courses (
  id BIGSERIAL PRIMARY KEY,
  year INTEGER NOT NULL,
  term TEXT NOT NULL,
  campus TEXT NOT NULL,
  course_code TEXT,
  subject TEXT,
  course_number TEXT,
  title TEXT,
  expanded_title TEXT,
  payload JSONB NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS soc_courses_snapshot_idx
  ON soc_courses (year, term, campus);

CREATE INDEX IF NOT EXISTS soc_courses_code_idx
  ON soc_courses (year, term, campus, course_code);

CREATE INDEX IF NOT EXISTS soc_courses_subject_idx
  ON soc_courses (year, term, campus, subject);
