# PTC Fast-Enroll: REST API

Base URL: `http://localhost:3000` (or the Cloudflare Tunnel link while it is on). JSON in and out. Protected routes need the header `Authorization: Bearer <token>` (the token comes from login or register and lasts 8 hours).
Errors look like `{ "error": "message" }`. "Staff access is controlled by permissions (see the end of this file).

## Public
| Method and path | Purpose |
|---|---|
| `GET /api/programs` | List programs |
| `POST /api/register` | Body `name, email, password (8+), program_id, student_type`. Returns `token` |
| `POST /api/login` | Body `email, password`. Returns `token` |
| `GET /verify/:reference` | Page the certificate QR code opens. 200 if the payment is real, 404 if not |

## Student
| Method and path | Purpose |
|---|---|
| `GET /api/me` | Profile, enrollment `stage` (1 to 6), reserved section ids. Staff get `{ staff: true, role }` |
| `GET /api/sections` | Sections with times, seats taken, and whether a prerequisite is missing (catalog cached 60 s) |
| `POST /api/enroll` | Body `section_ids[]`. Checks documents approved, prerequisites, schedule conflicts, unit limit and seats (seat check is transactional) |
| `GET /api/documents` | The 4 required documents with status and remarks |
| `PUT /api/documents/:code` | Raw file body (PDF, JPG or PNG, 5 MB max). Headers `Content-Type` and `X-Filename`. Streamed to disk |
| `GET /api/payment` | Fee breakdown and the current payment, if any |
| `POST /api/payment` | Body `method: "cashier"`. Creates a payment code to pay in cash at the Registrar Office (online payment was removed) |
| `GET /api/cor` | Certificate of Registration PDF, only when officially enrolled |

## Registrar (R)
| Method and path | Purpose |
|---|---|
| `GET /api/staff/overview` | Student count, document counts, seats per section, enrollment by program and student type, recent activity |
| `GET /api/staff/documents` | Pending documents |
| `GET /api/staff/documents/:id/file` | The uploaded file |
| `POST /api/staff/review` | Body `ids[], decision` (`approved` or `rejected`), `remarks` (required to reject). Batch capable, audit logged |

## Sections (R, H)
| Method and path | Purpose |
|---|---|
| `GET /api/staff/sections` | Sections, seats taken, counts per student type, schedule |
| `POST /api/staff/sections` | Body `course_id, capacity, days[], start, end, room`. Creates the next section letter |
| `PATCH /api/staff/sections/:id` | Body `capacity` (cannot go below students already enrolled) |
| `GET /api/staff/sections/:id/students` | Who is in a section |

## Cashier (C)
| Method and path | Purpose |
|---|---|
| `GET /api/staff/payments` | Totals, pending cashier payments, recent payments |
| `POST /api/staff/payments/:id/confirm` | Mark a cashier payment as paid |

## Admin tools (H)
| Method and path | Purpose |
|---|---|
| `GET /api/staff/users?q=` | Search student accounts |
| `POST /api/staff/users/:id/reset` | Clear one student's documents, sections and payment |
| `DELETE /api/staff/users/:id` | Delete a student account and their uploads |
| `POST /api/staff/reset` | Body `scope` (`enrollments` or `all`) and `confirm: "RESET"` |

## Passwords and OTP (public unless noted)
| Method and path | Purpose |
|---|---|
| `POST /api/login` | For staff accounts returns `{ otp: true, challenge, hint }` instead of a token. The 6-digit code goes to their email (and the server window) |
| `POST /api/login/otp` | Body `challenge, code`. Returns `token`. Codes last 5 minutes and allow 5 tries |
| `POST /api/forgot` | Body `email`. Always answers ok. Sends a reset link valid for 30 minutes |
| `POST /api/reset` | Body `token, password` |
| `POST /api/password` | Any logged-in user. Body `current, next` |

## Fees (Cashier, Program Head)
| Method and path | Purpose |
|---|---|
| `GET /api/staff/fees` | List fees |
| `PUT /api/staff/fees/:code` | Body `label, amount` |
| `POST /api/staff/fees` | Body `label, amount, per_unit` |
| `DELETE /api/staff/fees/:code` | Remove a fee (tuition cannot be removed) |

## Staff accounts (permission `staff`: Program Head, Super Admin)
| Method and path | Purpose |
|---|---|
| `GET /api/staff/accounts` | Registrar and Cashier accounts with their permissions |
| `POST /api/staff/accounts` | Body `name, email, password, role` (`registrar` or `cashier`) |
| `PUT /api/staff/accounts/:id/permissions` | Body `perms[]` from `review, sections, payments, fees` |
| `DELETE /api/staff/accounts/:id` | Remove an account (locked, history kept) |

## More section and activity routes
| Method and path | Purpose |
|---|---|
| `PUT /api/staff/sections/:id/schedule` | Body `days[], start, end, room`. Only while the section has no students |
| `PUT /api/staff/sections/:id/name` | Body `code` (1 to 8 characters). Program Head and Super Admin only |
| `DELETE /api/staff/sections/:id` | Delete an empty section |
| `DELETE /api/staff/audit` | Clear the activity history (Super Admin only) |

## Data privacy (students)
| Method and path | Purpose |
|---|---|
| `POST /api/delete-me` | Body `password`. Deletes my account, documents, sections and payments |
| `GET /api/backup-contact`, `PUT /api/backup-contact` | Backup email and mobile number |
| `POST /api/register` | Now also needs `consent: true` (Privacy Notice). Optional `backup_email, backup_mobile` |

## Permissions
`review` (documents, dashboard), `sections`, `payments` (confirm cash), `fees`, `admin` (student accounts and resets) and `staff` (staff accounts). The Super Admin has all of them. The Registrar, Cashier and Program Head get defaults that the Program Head or Super Admin can change for Registrar and Cashier accounts (only the first four).

## Semesters, subjects, profile, dashboard
| Method and path | Purpose |
|---|---|
| `GET /api/terms` | List semesters and which one is open |
| `PUT /api/staff/terms/active` | Body `code`. Opens a semester for enrollment (copies sections if it has none). Program Head and Super Admin |
| `POST /api/staff/terms` | Body `code, label`. Add a semester |
| `PUT /api/staff/courses/:id` | Body `units` (1 to 9). Program Head and Super Admin |
| `POST /api/staff/courses` | Body `code, title, units`. Add a subject. Returns its `id` |
| `DELETE /api/staff/courses/:id` | Remove a subject and its empty sections (blocked while students are enrolled in it) |
| `GET /api/profile`, `PUT /api/profile` | Any user. Body `full_name, email, current` (current password needed to change the email) |
| `GET /api/my-enrollment` | Student. Personal info, semester, subjects with schedule, payment and documents |
| `GET /api/site` | Public. Footer address, email, website and social links |

Documents required depend on the student type (new, transferee, returnee, irregular). `GET /api/documents` returns only the ones the signed-in student needs.

## Review search and console
| Method and path | Purpose |
|---|---|
| `GET /api/staff/students?q=` | Permission `review`. Find any student by name or email with all their documents, including approved ones |
| `POST /api/staff/console` | Super Admin only. Body `command` (and `confirm: "RESET"` for reset-data). Same commands as the server terminal: info, backup, public, public stop, restart, shutdown, reset-data, help |
| `POST /api/register` | Now also takes `year_level` (1 to 4) and `sem` (1, 2 or 3 for Summer) for students who are not new |

## Curriculum, results and promotion
| Method and path | Purpose |
|---|---|
| `GET /api/staff/curriculum?program_id=` | Permission `admin`. Subjects of a program by year level and semester |
| `POST /api/staff/curriculum`, `DELETE /api/staff/curriculum` | Permission `admin`. Add, move or remove a subject: `program_id, course_id, year_level, sem` |
| `GET /api/staff/records/sections` | Permission `review`. Sections of the open semester |
| `GET /api/staff/records/section/:id` | Enrolled students of a section with their saved result |
| `PUT /api/staff/results` | Body `student_id, course_id, result` (`passed`, `failed` or empty to clear), optional `term`. A passed result also marks the subject completed for prerequisites |
| `GET /api/staff/students/:id/record` | A student's standing, results and subjects they must retake |
| `PUT /api/staff/students/:id/standing` | Body `year_level, sem` |
| `POST /api/staff/promotion/preview`, `POST /api/staff/promotion/apply` | Body `program_id` (0 for all) and `year_level` (1 to 3). Students with a failed or ungraded subject are skipped; the rest move up and become Regular students |
| `GET /api/my-results` | Student. Their recorded results |

`GET /api/sections` now returns only the subjects the student may take: their program's curriculum for their year and semester, subjects they must retake (tag `retake`) and, for irregular students, next-year subjects (tag `advance`). `POST /api/enroll` enforces the same rule.

## Console commands (terminal and Console tab)
`help`, `info`, `urls`, `pending`, `students`, `staff`, `semester`, `logs [n]`, `check`, `cleanup`, `cache clear`, `backup`, `public`, `public stop`, `restart`, `shutdown`, `reset-data`, `clear`. `setpass <email> <new password>` works only in the server terminal.

## Enrollment stages
1 Account created, 2 Documents submitted, 3 Registrar evaluating, 4 Sections reserved (documents approved, choose sections), 5 Payment pending, 6 Officially enrolled.

## Home, announcements, enrollment dates, rules, dashboard
| Method and path | Purpose |
|---|---|
| `GET /api/announcements` | Public. Notices meant for everyone (pinned first, expired ones hidden). Shown on the front page |
| `GET /api/announcements/mine` | Any logged-in user. Notices for everyone plus the ones for students or for staff |
| `GET /api/public/enrollment` | Public. Open semester, whether enrollment is open now, opening and closing dates, message |
| `GET /api/staff/announcements` | Permission `review` or `admin`. All notices with author |
| `POST /api/staff/announcements`, `PUT /api/staff/announcements/:id` | Body `title, body, audience` (`all`, `students` or `staff`), `pinned`, `expires_at` |
| `DELETE /api/staff/announcements/:id` | Remove a notice |
| `GET /api/staff/windows` | Permission `admin`. Every semester with its opening and closing dates |
| `PUT /api/staff/windows/:code` | Body `opens_at, closes_at` (empty means no limit). `POST /api/enroll` is blocked outside these dates |
| `GET /api/staff/counts` | Staff. Numbers shown on the Review and Payments tabs |
| `GET /api/staff/audit` | Permission `review` or `admin`. The latest 100 actions |
| `GET /api/staff/audit/export` | Same permissions. The whole activity history as a CSV file |
| `GET /api/staff/students/:id/overview` | Permission `review` or `admin`. Everything about one student: profile, enrollment, subjects, documents, results |
| `GET /api/staff/analytics` | Permission `admin`. Numbers for the visual dashboard (progress, by program, by year, types, documents, seats, last 14 days) |

### Document rules and fee rules (Requirements tab)
| Method and path | Purpose |
|---|---|
| `GET /api/staff/doc-types` | Permission `review` or `admin`. Every document with how often it is renewed and which student types need it |
| `POST /api/staff/doc-types`, `PUT /api/staff/doc-types/:code` | Body `label`, `renew` (`once`, `semester` or `year`), `types[]` (student types) |
| `DELETE /api/staff/doc-types/:code` | Remove a document and the files students uploaded for it |
| `GET /api/staff/fee-rules` | Permission `fees` or `admin`. Every fee with its amount, frequency and who pays |
| `POST /api/staff/fee-rules`, `PUT /api/staff/fee-rules/:code` | Body `label, amount, per_unit`, `frequency` (`semester`, `year` or `once`), `types[]` (empty means every student) |
| `DELETE /api/staff/fee-rules/:code` | Remove a fee (tuition cannot be removed). Past payments keep their amounts |

How the rules work:
- A document set to **semester** or **year** only counts if the student uploaded it after that semester or school year was opened. Older files show as "Upload again" for the student and leave the review queue.
- A fee set to **year** or **once** is skipped when the student already paid it in that school year, or ever.
- Each payment remembers the fees it covers (`payment_lines`), so changing a fee later never changes an old payment.
- `GET /api/me` for students now includes `enrollment` (`open`, `opens`, `closes`, `message`).
- `PUT /api/staff/courses/:id` now also accepts `title`. `GET /api/staff/curriculum` now returns each subject's `units`.
- When the Super Admin clears the activity history, a CSV copy is first saved in the `backups` folder.

## Courses of different lengths, filters, ID checks, receipts, lost accounts (round 2)
| Method and path | Purpose |
|---|---|
| `GET /api/programs` | Public. Now also returns `years` (1 to 5) and `level` (`certificate`, `diploma`, `technologist`, `bachelor`) |
| `POST /api/staff/programs` | Permission `admin`. Body `code, name, level, years`. Adds a course |
| `PUT /api/staff/programs/:id` | Body `name, level, years`. Blocked if students or subjects are placed above the new last year |
| `DELETE /api/staff/programs/:id` | Blocked while students belong to the course. Its curriculum is removed with it |
| `GET /api/staff/curriculum/usage` | Permission `admin`. Which subject is used by which course (for the subject filter) |
| `GET /api/staff/users?q=&program_id=&year=&section_id=&type=` | Permission `admin`. Student accounts, now filterable. `section_id` means a section of the open semester |
| `GET /api/staff/users/filters` | Permission `admin`. Courses and sections for the filter boxes |

`POST /api/register` now accepts `student_type: "regular"` (already enrolled at PTC) with `student_no`. The year level is checked against the length of the chosen course.

### Regular students: ID check
| Method and path | Purpose |
|---|---|
| `PUT /api/verification` | Student. Body `student_no`. Fix a typo before approval |
| `PUT /api/verification/id` | Student. Raw file body (PDF, JPG or PNG, 5 MB). Header `X-Filename`. Sends the ID or last Certificate of Registration |
| `GET /api/staff/verifications` | Permission `review`. IDs waiting for a check. Warns when another account uses the same student number |
| `GET /api/staff/verifications/:userId/file` | Permission `review`. The uploaded ID |
| `POST /api/staff/verifications/:userId/review` | Permission `review`. Body `decision` (`approved` or `rejected`), `remarks` (required to reject) |

Until the ID is approved the student stays at stage 1 or 3 and cannot reserve sections. `GET /api/me` includes `verification` for these students.

### Receipts (payment already made)
| Method and path | Purpose |
|---|---|
| `GET /api/receipt` | Student. Their receipt for the open semester, or `null` |
| `PUT /api/receipt` | Student. Raw file body. Headers `X-Filename`, `X-Ref` (receipt number, URL-encoded), `X-Amount` |
| `GET /api/staff/receipts` | Permission `review` or `payments`. Pending receipts with the student's current bill, and the last 10 decisions |
| `GET /api/staff/receipts/:id/file` | Same permissions. The uploaded receipt |
| `POST /api/staff/receipts/:id/review` | Same permissions. Body `decision` (`accepted` or `rejected`), `amount` (when accepting), `remarks` (required to reject). Accepting records a paid payment with method `receipt` |

### Lost account
| Method and path | Purpose |
|---|---|
| `POST /api/account-help` | Public, limited per hour. Body `name, contact_email`, optional `student_no, program_id, old_email, contact_mobile, note` |
| `GET /api/staff/account-help` | Permission `review`. Open requests and the last 10 handled (handled ones are deleted after 30 days) |
| `GET /api/staff/account-help/:id/matches?q=` | Permission `review`. Student accounts that could belong to the person |
| `POST /api/staff/account-help/:id/resolve` | Permission `review`. Body `user_id`, `change_email`. Emails a 24 hour reset link to the contact email and returns the link too |
| `POST /api/staff/account-help/:id/reject` | Permission `review`. Body `remarks` |

### Speed
| Method and path | Purpose |
|---|---|
| `GET /api/pulse` | Student. One small value that changes when anything about the student changed. The browser asks about every 24 seconds and reloads only when it changes (`GET /api/me` includes the starting value) |

Other changes: `GET /api/staff/counts` also returns `verify` (the number on the Verification tab), `PUT /api/staff/courses/:id` accepts `title`, and promotion only moves students who are not in the last year of their own course.
