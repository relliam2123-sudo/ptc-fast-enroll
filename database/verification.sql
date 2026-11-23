-- Verification of regular students, payment receipts, and lost-account requests.
-- The server runs this file at startup (safe to run repeatedly).

ALTER TABLE payments MODIFY method ENUM('gcash','maya','cashier','receipt') NOT NULL;

-- One row for each student who signed up as an already-enrolled (regular) student.
-- Until the registrar approves the ID proof, the student cannot reserve sections.
CREATE TABLE IF NOT EXISTS verifications (
  user_id INT PRIMARY KEY,
  student_no VARCHAR(20) NOT NULL,
  id_name VARCHAR(150),
  id_file VARCHAR(80),
  id_uploaded_at TIMESTAMP NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  remarks VARCHAR(200),
  reviewed_by INT,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

-- A receipt a student shows to prove they already paid this semester.
-- When the registrar or cashier accepts it, a paid payment is recorded.
CREATE TABLE IF NOT EXISTS receipts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  term VARCHAR(10) NOT NULL,
  ref_no VARCHAR(40),
  amount DECIMAL(10,2) NOT NULL,
  original_name VARCHAR(150),
  stored_name VARCHAR(80) NOT NULL,
  status ENUM('pending','accepted','rejected') NOT NULL DEFAULT 'pending',
  remarks VARCHAR(200),
  reviewed_by INT,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, term),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

-- "I lost my account" requests sent from the log in page. The registrar checks who the person is,
-- then sends a reset link. Handled requests are deleted after 30 days.
CREATE TABLE IF NOT EXISTS account_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  student_no VARCHAR(20),
  program_id INT NULL,
  old_email VARCHAR(120),
  contact_email VARCHAR(120) NOT NULL,
  contact_mobile VARCHAR(11),
  note VARCHAR(300),
  status ENUM('open','done','rejected') NOT NULL DEFAULT 'open',
  remarks VARCHAR(200),
  handled_by INT,
  handled_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (handled_by) REFERENCES users(id)
);
