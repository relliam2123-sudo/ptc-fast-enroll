# PTC Fast-Enroll: Entity Relationship Diagram

Paste the diagram below into https://mermaid.live to export it as PNG or SVG for your slides.
(WebStorm's Markdown preview also draws Mermaid diagrams.)

```mermaid
erDiagram
  programs ||--o{ students : "has"
  users ||--o| students : "is a"
  students ||--o{ completed_courses : "finished"
  courses ||--o{ completed_courses : "completed in"
  courses ||--o{ course_prereqs : "needs"
  courses ||--o{ course_prereqs : "is needed by"
  courses ||--o{ sections : "offered as"
  sections ||--|{ meetings : "meets"
  students ||--o{ applications : "applies"
  applications ||--o{ enrollments : "reserves"
  sections ||--o{ enrollments : "holds"
  students ||--o{ documents : "uploads"
  document_types ||--o{ documents : "classifies"
  users ||--o{ documents : "reviews"
  users ||--o{ audit_log : "performs"
  students ||--o{ payments : "pays"
  users ||--o{ payments : "confirms"
  users ||--o| otp_codes : "gets"
  programs ||--o{ curriculum : "teaches"
  courses ||--o{ curriculum : "placed in"
  users ||--o{ student_results : "has results"
  courses ||--o{ student_results : "graded"
  users ||--o| student_standing : "is in"
  document_types ||--o{ document_requirements : "required as"
  users ||--o{ staff_permissions : "is allowed"
  users ||--o| privacy_consents : "accepted"
  users ||--o| student_contacts : "has backup"
  users ||--o| password_resets : "asks for"
  payments ||--o| gateway_sessions : "tracked by"
  users ||--o{ announcements : "posts"
  terms ||--o| term_windows : "has dates"
  document_types ||--o| document_rules : "renewed by"
  fees ||--o| fee_rules : "ruled by"
  payments ||--o{ payment_lines : "covers"
  users ||--o| verifications : "must be verified"
  students ||--o{ receipts : "shows"
  users ||--o{ account_requests : "handles"

  programs { int id PK
    varchar code UK
    varchar name
    tinyint years "1 to 5"
    varchar level "certificate, diploma, technologist, bachelor" }
  users { int id PK
    varchar full_name
    varchar email UK
    varchar password_hash
    enum role "student, registrar, cashier, program_head, super_admin" }
  students { int user_id PK, FK
    int program_id FK
    enum student_type "new, continuing, transferee, returnee, irregular, regular" }
  courses { int id PK
    varchar code UK
    varchar title
    tinyint units }
  course_prereqs { int course_id PK, FK
    int prereq_id PK, FK }
  completed_courses { int student_id PK, FK
    int course_id PK, FK }
  sections { int id PK
    int course_id FK
    varchar code
    smallint capacity
    varchar term }
  meetings { int id PK
    int section_id FK
    tinyint day
    time start_time
    time end_time
    varchar room }
  applications { int id PK
    int student_id FK
    varchar term
    tinyint stage "UK with student_id and term" }
  enrollments { int application_id PK, FK
    int section_id PK, FK }
  document_types { varchar code PK
    varchar label }
  documents { int id PK
    int student_id FK
    varchar type_code FK
    varchar stored_name
    enum status "pending, approved, rejected"
    varchar remarks
    int reviewed_by FK }
  audit_log { int id PK
    int user_id FK
    varchar action
    int document_id
    varchar detail
    timestamp created_at }
  otp_codes { int user_id PK, FK
    char code_hash
    datetime expires_at
    tinyint attempts }
  password_resets { int user_id PK, FK
    char token_hash
    datetime expires_at }
  gateway_sessions { int payment_id PK, FK
    varchar session_id }
  staff_permissions { int user_id PK, FK
    varchar perm PK }
  privacy_consents { int user_id PK, FK
    varchar version
    timestamp accepted_at }
  student_contacts { int user_id PK, FK
    varchar backup_email
    varchar backup_mobile }
  terms { varchar code PK
    varchar label
    tinyint active }
  document_requirements { varchar student_type PK
    varchar type_code PK, FK
    tinyint pos }
  student_standing { int user_id PK, FK
    tinyint year_level
    tinyint sem }
  curriculum { int program_id PK, FK
    int course_id PK, FK
    tinyint year_level
    tinyint sem }
  student_results { int id PK
    int student_id FK
    int course_id FK
    varchar term
    enum result "passed, failed"
    int recorded_by FK }
  fees { varchar code PK
    varchar label
    decimal amount
    tinyint per_unit }
  payments { int id PK
    int student_id FK
    varchar term
    decimal amount
    enum method "gcash, maya, cashier, receipt"
    enum status "pending, paid"
    varchar reference UK
    int confirmed_by FK }
  announcements { int id PK
    varchar title
    text body
    enum audience "all, students, staff"
    tinyint pinned
    int created_by FK
    timestamp created_at
    datetime expires_at }
  term_windows { varchar code PK, FK
    datetime opens_at
    datetime closes_at }
  term_opened { varchar code PK
    timestamp opened_at }
  document_rules { varchar type_code PK, FK
    enum renew "once, semester, year" }
  fee_rules { varchar fee_code PK, FK
    enum frequency "semester, year, once"
    varchar types "all or a list of student types" }
  payment_lines { int payment_id PK, FK
    varchar fee_code PK
    decimal amount }
  verifications { int user_id PK, FK
    varchar student_no
    varchar id_file
    enum status "pending, approved, rejected"
    varchar remarks
    int reviewed_by FK }
  receipts { int id PK
    int student_id FK
    varchar term "UK with student_id"
    varchar ref_no
    decimal amount
    varchar stored_name
    enum status "pending, accepted, rejected"
    int reviewed_by FK }
  account_requests { int id PK
    varchar full_name
    varchar student_no
    varchar old_email
    varchar contact_email
    enum status "open, done, rejected"
    int handled_by FK }
```

## Why it is in 3NF
- Every non-key column depends on the key, the whole key, and nothing but the key.
- Repeating groups live in their own tables: a section's meeting times are rows in `meetings`, a student's reserved sections are rows in `enrollments`, prerequisites are rows in `course_prereqs`.
- Names and titles are stored once (`programs`, `courses`, `document_types`) and referenced by id.
- Uploaded files are not in the database. Only the stored file name is (`documents.stored_name`).
- The enrollment stage shown to students is computed from documents, enrollments and payments, so it can never disagree with them.
- Fee rules and document rules are separate tables (`fee_rules`, `document_rules`) instead of extra columns, so a fee or document can exist without a rule and use the defaults.
- `payment_lines` stores which fees a payment covered, so the total of a payment never depends on today's fee prices.
- The length of a course is stored once on `programs.years`, so a 2-year diploma and a 4-year bachelor use the same tables. Year levels, curriculum and promotion all read it from there.
- `verifications` has a row only for students who signed up as "regular" on this site. Students promoted to regular by the system have no row, so they are never asked for an ID.
