# PTC Fast-Enroll: what each file does

Every feature has its own small file. To change a screen, open the file with its name. This list is made from the first comment of each file.

## Start

| File | What it does |
|---|---|
| `server.js` | Starts the site, logs in, registers, the enrollment core, and loads every file in `routes/` in the order of its `ROUTES` list |
| `start.js` | Starts the server and restarts it when you type `restart` |

## Server features (routes/)

Each file adds the web addresses (API) of one feature. Its tables are in the SQL file with the matching topic in `database/`.

| File | What it does |
|---|---|
| `routes/academics.js` | Curriculum per course, pass or fail records, retakes, and moving a year level up |
| `routes/account-help.js` | Lost account requests and the reset link the registrar sends |
| `routes/activity-log.js` | Activity log: latest actions, CSV export, automatic copy before clearing |
| `routes/admin-tools.js` | Admin tools: find students, reset or delete accounts, reset all data |
| `routes/announcements.js` | Announcements for the front page, students and staff |
| `routes/certificate.js` | Certificate of Registration (PDF with a QR code) and the page the QR code opens |
| `routes/dashboard.js` | Staff dashboard numbers, the visual overview, and everything about one student |
| `routes/documents.js` | Document uploads, the registrar review queue and the review dashboard numbers |
| `routes/enrollment-dates.js` | When enrollment opens and closes, and when each semester was opened |
| `routes/fees.js` | Simple fee editor (amount only). The Requirements tab uses requirements.js for the full rules |
| `routes/indexes.js` | Database indexes for the queries that run all the time |
| `routes/maintenance.js` | Clear the activity history, backups and "delete all students" used by the server terminal |
| `routes/passwords.js` | Staff one-time code at log in, forgot password, reset password, change password |
| `routes/payments.js` | Fees, the payment code a student gets, and the cashier who confirms it |
| `routes/privacy.js` | Data privacy: delete my account, backup email and mobile number |
| `routes/profile.js` | Profile settings, the student "My enrollment" page, footer details |
| `routes/programs.js` | Courses (programs like BSIT) with their own length in years |
| `routes/pulse.js` | A tiny request browsers use to check whether anything changed |
| `routes/receipts.js` | Payment receipts a student shows, and the registrar or cashier who accepts them |
| `routes/requirements.js` | Documents and fees: who must submit or pay, how often, and the renewal check |
| `routes/sections-edit.js` | Change the schedule or name of a section, delete an empty section |
| `routes/sections.js` | Sections: list, add, change seats, who is in a section |
| `routes/semesters.js` | Semesters: which one is open, add a new one |
| `routes/server-console.js` | Server console for the Super Admin (same commands as the terminal) |
| `routes/staff-accounts.js` | Staff accounts and what each person is allowed to do |
| `routes/student-filters.js` | Choices for the student accounts filter |
| `routes/student-search.js` | Find any student by name or email (Review tab search) |
| `routes/subjects.js` | Subjects: change units or title, add, delete |
| `routes/verification.js` | Regular students new to the site: the registrar checks their ID |

## Server helpers (lib/)

| File | What it does |
|---|---|
| `lib/access.js` | Permission check: allows the Super Admin, or anyone holding at least one of the listed permissions. |
| `lib/cache.js` |  |
| `lib/commands.js` |  |
| `lib/config.js` |  |
| `lib/console.js` |  |
| `lib/hash.js` |  |
| `lib/helpers.js` | Small helpers that almost every route file uses |
| `lib/mail.js` |  |
| `lib/tunnel.js` |  |
| `lib/uploads.js` | Saving uploaded files (student ID proofs and payment receipts) |

## Database (database/)

Import `schema.sql` once. The others are run by the server at startup and are safe to run again.

| File | What it does |
|---|---|
| `database/accounts.sql` | Staff permissions, privacy consent and the backup contact of students. |
| `database/curriculum.sql` | Curriculum per course, pass or fail results, and the Regular student type. |
| `database/documents.sql` | Document uploads: the kinds of documents, the files students sent, and the activity log. |
| `database/enrollment-rules.sql` | Announcements, enrollment dates, renewal rules for documents and fee rules. |
| `database/passwords.sql` | Staff one-time codes and password reset links. |
| `database/payments.sql` | Fees and payments. |
| `database/schema.sql` | PTC Fast-Enroll: 3NF schema + SAMPLE data. Import in phpMyAdmin (Import tab). |
| `database/semesters.sql` | Semesters, the documents each student type must upload, and each student's year level. |
| `database/verification.sql` | Verification of regular students, payment receipts, and lost-account requests. |

## Page: styles (public/css/)

The files are loaded in number order (see `public/index.html`). Later files may override earlier ones, so keep the order.

| File | What it does |
|---|---|
| `public/css/01-base.css` | Base: colors, page, header, buttons, forms, cards, progress bar, tabs |
| `public/css/02-livelier-look.css` | Livelier look: gradients, motion, softer cards |
| `public/css/03-background-popups.css` | Animated background, glass cards, popup windows, permission switches, privacy notice |
| `public/css/04-home-dashboard-review.css` | Front page, grouped sections, student dashboard, review files, document viewer, footer |
| `public/css/05-reserve-search-console.css` | Reserve bar, review search, console, show password |
| `public/css/06-records-curriculum.css` | Records, grading, promotion and the curriculum tab |
| `public/css/07-layout-responsive.css` | Tidy layout, responsive header and tabs, front page, footer, console, phones |
| `public/css/08-buttons-links.css` | Buttons and links: no underlined text, clean buttons |
| `public/css/09-forms.css` | Form fields and the register form consent line |
| `public/css/10-login.css` | Log in page design |
| `public/css/11-staff-menu.css` | Page widths and the staff side menu |
| `public/css/12-cards-charts.css` | Number cards and charts |
| `public/css/13-announcements-home.css` | Announcements, student Home tab and the front page status |
| `public/css/14-lists-sections.css` | Lists, activity, sections tab and curriculum |
| `public/css/15-phone-menu.css` | Phone menu at the bottom and small screens |
| `public/css/16-filters-verification.css` | Student filters, courses, ID check, receipts and lost account |
| `public/css/17-scrolling.css` | Scroll bars: long lists scroll inside their own box, so the whole page does not have to scroll |

## Page: scripts (public/js/)

The files are loaded in the order listed in `public/index.html`: `core`, `ui`, `pages`, `student`, `staff`, then `app`. Each screen has its own file, with its buttons next to it.

| File | What it does |
|---|---|
| `public/js/app/boot.js` | Start the page |
| `public/js/app/refresh.js` | Automatic refresh: the page updates by itself when something changes |
| `public/js/app/session.js` | Log out, choose what to show, load the logged in user, reload |
| `public/js/core/api.js` | Talking to the server: normal requests and file uploads |
| `public/js/core/format.js` | Small helpers that format text, dates, times and money |
| `public/js/core/labels.js` | Names, labels and fixed texts used on many pages |
| `public/js/core/navigation.js` | Top buttons and tabs: dark mode, log out, student tabs, staff menu, privacy, close window |
| `public/js/core/state.js` | The things the page remembers while it is open (who is logged in, the open tab, lists loaded from the server) |
| `public/js/core/ui.js` | Dark mode, toast message, popup window, busy buttons, Escape to close |
| `public/js/pages/account-modals.js` | Privacy notice and profile windows |
| `public/js/pages/auth.js` | Log in, register, forgot password and lost account |
| `public/js/pages/footer.js` | Footer with the college address and links |
| `public/js/pages/home.js` | Front page: requirements, steps, enrollment status and announcements |
| `public/js/staff/accounts.js` | Staff Accounts tab: who may do what |
| `public/js/staff/admin-tools.js` | Staff Admin tools tab: semesters, enrollment dates, student accounts, reset |
| `public/js/staff/announcements.js` | Staff Announcements tab |
| `public/js/staff/console.js` | Staff Console tab (Super Admin) |
| `public/js/staff/curriculum.js` | Staff Curriculum tab: courses, subjects by year and semester |
| `public/js/staff/menu.js` | Staff side menu, which tabs a person may open, and the numbers on the tabs |
| `public/js/staff/overview.js` | Staff Overview tab: numbers, charts and recent activity |
| `public/js/staff/payments.js` | Staff Payments tab (cash codes) |
| `public/js/staff/records.js` | Staff Records tab: pass or fail results and moving a year level up |
| `public/js/staff/requirements.js` | Staff Requirements tab: documents and fees |
| `public/js/staff/review.js` | Staff Review tab: document queue and student search |
| `public/js/staff/sections.js` | Staff Sections tab |
| `public/js/staff/student-info.js` | Everything about one student (window) |
| `public/js/staff/verification.js` | Staff Verification tab: student ID checks, receipts and lost accounts |
| `public/js/student/documents.js` | Student Documents tab |
| `public/js/student/enrollment.js` | Student "My enrollment" tab and the printable schedule |
| `public/js/student/guide.js` | Student Guide tab |
| `public/js/student/home.js` | Student Home tab |
| `public/js/student/payment.js` | Student Payment tab and receipt upload |
| `public/js/student/sections.js` | Student Sections tab |
| `public/js/student/shell.js` | Student page: progress bar, tabs, phone bottom menu |
| `public/js/student/verification.js` | ID check card for regular students |
| `public/js/ui/charts.js` | Number cards and small charts (plain HTML and SVG, no library) |
| `public/js/ui/forms.js` | Small form pieces used by several pages |
| `public/js/ui/icons.js` | Icons for the menus |
| `public/js/ui/notices.js` | How an announcement is shown |
| `public/js/ui/password-field.js` | The Show / Hide button on password boxes |
