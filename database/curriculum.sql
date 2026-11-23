-- Curriculum per course, pass or fail results, and the Regular student type.
-- Safe to run repeatedly.

ALTER TABLE students MODIFY student_type ENUM('new','continuing','transferee','returnee','irregular','regular') NOT NULL;

CREATE TABLE IF NOT EXISTS curriculum (
  program_id INT NOT NULL,
  course_id INT NOT NULL,
  year_level TINYINT NOT NULL,
  sem TINYINT NOT NULL,
  PRIMARY KEY (program_id, course_id),
  FOREIGN KEY (program_id) REFERENCES programs(id),
  FOREIGN KEY (course_id) REFERENCES courses(id)
);

CREATE TABLE IF NOT EXISTS student_results (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  course_id INT NOT NULL,
  term VARCHAR(10) NOT NULL,
  result ENUM('passed','failed') NOT NULL,
  recorded_by INT,
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, course_id, term),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (course_id) REFERENCES courses(id),
  FOREIGN KEY (recorded_by) REFERENCES users(id)
);
