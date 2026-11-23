-- Announcements, enrollment dates, renewal rules for documents and fee rules.
-- Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS announcements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  audience ENUM('all','students','staff') NOT NULL DEFAULT 'all',
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS term_windows (
  code VARCHAR(10) PRIMARY KEY,
  opens_at DATETIME NULL,
  closes_at DATETIME NULL,
  FOREIGN KEY (code) REFERENCES terms(code) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS term_opened (
  code VARCHAR(10) PRIMARY KEY,
  opened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS document_rules (
  type_code VARCHAR(16) PRIMARY KEY,
  renew ENUM('once','semester','year') NOT NULL DEFAULT 'once',
  FOREIGN KEY (type_code) REFERENCES document_types(code) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fee_rules (
  fee_code VARCHAR(16) PRIMARY KEY,
  frequency ENUM('semester','year','once') NOT NULL DEFAULT 'semester',
  types VARCHAR(80) NOT NULL DEFAULT 'all',
  FOREIGN KEY (fee_code) REFERENCES fees(code) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payment_lines (
  payment_id INT NOT NULL,
  fee_code VARCHAR(16) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (payment_id, fee_code),
  FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);
