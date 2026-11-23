-- Staff permissions, privacy consent and the backup contact of students.
-- The server runs this file at startup (safe to run repeatedly).

CREATE TABLE IF NOT EXISTS staff_permissions (
  user_id INT NOT NULL,
  perm VARCHAR(20) NOT NULL,
  PRIMARY KEY (user_id, perm),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS privacy_consents (
  user_id INT PRIMARY KEY,
  version VARCHAR(12) NOT NULL,
  accepted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS student_contacts (
  user_id INT PRIMARY KEY,
  backup_email VARCHAR(120),
  backup_mobile VARCHAR(11),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
