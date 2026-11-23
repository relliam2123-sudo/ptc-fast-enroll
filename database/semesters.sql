-- Semesters, the documents each student type must upload, and each student's year level.
-- Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS terms (
  code VARCHAR(10) PRIMARY KEY,
  label VARCHAR(60) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 0
);

INSERT IGNORE INTO terms (code, label, active) VALUES
  ('2026-1','1st Semester, A.Y. 2026-2027',1),
  ('2026-2','2nd Semester, A.Y. 2026-2027',0),
  ('2026-S','Summer 2027',0);

INSERT IGNORE INTO document_types (code, label) VALUES
  ('form137','Form 137'),
  ('tor','Transcript of Records'),
  ('dismissal','Honorable Dismissal / Transfer Credentials');

CREATE TABLE IF NOT EXISTS document_requirements (
  student_type VARCHAR(12) NOT NULL,
  type_code VARCHAR(16) NOT NULL,
  pos TINYINT NOT NULL,
  PRIMARY KEY (student_type, type_code),
  FOREIGN KEY (type_code) REFERENCES document_types(code)
);

INSERT IGNORE INTO document_requirements (student_type, type_code, pos) VALUES
  ('new','form138',1),
  ('new','form137',2),
  ('new','psa',3),
  ('new','goodmoral',4),
  ('new','photo',5),
  ('transferee','tor',1),
  ('transferee','dismissal',2),
  ('transferee','psa',3),
  ('transferee','photo',4),
  ('returnee','form138',1),
  ('returnee','goodmoral',2),
  ('returnee','psa',3),
  ('returnee','photo',4),
  ('irregular','form138',1),
  ('irregular','goodmoral',2),
  ('irregular','psa',3),
  ('irregular','photo',4);

UPDATE students SET student_type = 'returnee' WHERE student_type = 'continuing';

CREATE TABLE IF NOT EXISTS student_standing (
  user_id INT PRIMARY KEY,
  year_level TINYINT NOT NULL DEFAULT 1,
  sem TINYINT NOT NULL DEFAULT 1,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
