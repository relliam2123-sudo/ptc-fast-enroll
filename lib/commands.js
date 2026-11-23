// Server commands shared by the terminal (lib/console.js) and the Console tab for the Super Admin.
const os = require('os');
const fs = require('fs');
const path = require('path');
const tunnel = require('./tunnel');
const cache = require('./cache');
const mail = require('./mail');
const UPLOADS = path.join(__dirname, '..', 'uploads');
const YR = ['', '1st Year', '2nd Year', '3rd Year', '4th Year'];
const SEM = ['', '1st Sem', '2nd Sem', 'Summer'];
const EXPECTED = ['users', 'students', 'programs', 'courses', 'course_prereqs', 'completed_courses', 'sections', 'meetings', 'applications', 'enrollments', 'document_types', 'documents',
    'audit_log', 'fees', 'payments', 'otp_codes', 'password_resets', 'gateway_sessions', 'staff_permissions', 'privacy_consents', 'student_contacts', 'terms', 'document_requirements',
    'student_standing', 'curriculum', 'student_results', 'announcements', 'term_windows', 'term_opened', 'document_rules', 'fee_rules', 'payment_lines', 'verifications', 'receipts', 'account_requests'];
const TWO_WORD = ['public stop', 'cache clear'];
const HELP = `Commands
  Status
    info              how the system is doing
    urls              addresses to open the site
    pending           what is waiting: documents and cash payments
    students          students by program, year level and type
    staff             staff accounts, roles and emails
    semester          the open semester and all semesters
    logs [number]     recent activity (default 10)
    check             health check: tables, folders, email, cache
  Care
    backup            save all data to the backups folder
    cleanup           delete uploaded files that no document uses
    cache clear       empty the cache
  Access
    public            start a temporary public link (Cloudflare Tunnel)
    public stop       stop the public link
    setpass <email> <new password>   set a password (server terminal only)
  Server
    restart           restart the server
    shutdown          stop the server
    reset-data        delete ALL student accounts and enrollments (asks first)
    clear             clear the screen
    help              show this list`;
const lanIps = () => Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:3000`);
const rows = async (db, sql, p) => (await db.query(sql, p))[0];
const when = d => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
async function info({ db, app }) {
    let c = null;
    try {
        [[c]] = await db.query(`SELECT (SELECT COUNT(*) FROM students) students,
    (SELECT COUNT(*) FROM users WHERE role <> 'student' AND password_hash NOT LIKE '!%') staff,
    (SELECT COUNT(*) FROM documents WHERE status = 'pending') docs,
    (SELECT COUNT(*) FROM payments WHERE status = 'pending') cash,
    (SELECT COUNT(*) FROM payments WHERE status = 'paid') paid`);
    } catch {
    }
    return `System info
  Server:    up ${Math.round(process.uptime() / 60)} min, Node ${process.version}, memory ${Math.round(process.memoryUsage().rss / 1048576)} MB
  Database:  ${c ? `connected, ${c.students} students, ${c.staff} staff accounts` : 'NOT reachable (is MySQL running in XAMPP?)'}
  Waiting:   ${c ? `${c.docs} documents to review, ${c.cash} cash payment codes, ${c.paid} paid` : '-'}
  Cache:     ${cache.mode()}
  Email:     ${mail.mode()}
  Passwords: ${require('./hash').name}
  Public:    ${app.locals.publicUrl || 'off (run "public" to turn on)'}
  On Wi-Fi:  ${lanIps().join('  ') || 'no network found'}`;
}
// Returns { out, needConfirm?, exit?, clear? }. The caller prints "out" and performs "exit" afterwards.
async function run(line, ctx) {
    const { app, db } = ctx;
    const parts = String(line || '').trim().split(/\s+/).filter(Boolean);
    const two = parts.slice(0, 2).join(' ').toLowerCase();
    const cmd = TWO_WORD.includes(two) ? two : (parts[0] || '').toLowerCase();
    const args = parts.slice(cmd.split(' ').length);
    try {
        switch (cmd) {
            case '': return { out: '' };
            case 'help': return { out: HELP };
            case 'clear': return { out: '', clear: true };
            case 'info': return { out: await info(ctx) };
            case 'urls': return { out: `Open the site at\n  This computer:  http://localhost:3000\n  Same Wi-Fi:     ${lanIps().join('  ') || 'no network found'}\n  Public link:    ${app.locals.publicUrl || 'off (run "public")'}` };
            case 'pending': {
                const [c] = await rows(db, "SELECT (SELECT COUNT(*) FROM documents WHERE status = 'pending') docs, (SELECT COUNT(*) FROM payments WHERE status = 'pending') cash");
                const names = await rows(db, "SELECT DISTINCT u.full_name FROM documents d JOIN users u ON u.id = d.student_id WHERE d.status = 'pending' ORDER BY u.full_name LIMIT 8");
                return { out: `Waiting\n  Documents to review:     ${c.docs}${names.length ? '\n  Students: ' + names.map(n => n.full_name).join(', ') : ''}\n  Cash payment codes:      ${c.cash}` };
            }
            case 'students': {
                const r = await rows(db, `SELECT p.code program, st.student_type type, COALESCE(ss.year_level, 1) yl, COUNT(*) n FROM students st JOIN programs p ON p.id = st.program_id
          LEFT JOIN student_standing ss ON ss.user_id = st.user_id GROUP BY p.code, st.student_type, COALESCE(ss.year_level, 1) ORDER BY p.code, yl, st.student_type`);
                const total = r.reduce((a, x) => a + x.n, 0);
                return { out: total ? `Students: ${total}\n` + r.map(x => `  ${pad(x.program, 6)} ${pad(YR[x.yl] || x.yl, 9)} ${pad(x.type, 11)} ${x.n}`).join('\n') : 'No students yet.' };
            }
            case 'staff': {
                const r = await rows(db, "SELECT full_name, email, role FROM users WHERE role <> 'student' AND password_hash NOT LIKE '!%' ORDER BY role, full_name");
                return { out: `Staff accounts: ${r.length}\n` + r.map(x => `  ${pad(x.role, 13)} ${pad(x.full_name, 22)} ${x.email}`).join('\n') };
            }
            case 'semester': {
                const r = await rows(db, 'SELECT code, label, active FROM terms ORDER BY code');
                return { out: 'Semesters\n' + r.map(x => `  ${x.active ? '*' : ' '} ${pad(x.code, 8)} ${x.label}${x.active ? '   (open for enrollment)' : ''}`).join('\n') + '\nChange the open semester in Admin tools.' };
            }
            case 'logs': {
                const n = Math.min(Math.max(parseInt(args[0], 10) || 10, 1), 50);
                const r = await rows(db, 'SELECT a.created_at, u.full_name, a.action, a.detail FROM audit_log a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT ?', [n]);
                return { out: r.length ? `Last ${r.length} actions\n` + r.map(x => `  ${when(x.created_at)}  ${x.full_name} ${x.action} ${x.detail}`).join('\n') : 'No activity recorded.' };
            }
            case 'check': {
                const tables = new Set((await rows(db, 'SHOW TABLES')).map(r => Object.values(r)[0].toLowerCase()));
                const missing = EXPECTED.filter(t => !tables.has(t));
                let files = [];
                try {
                    files = fs.readdirSync(UPLOADS);
                } catch {
                }
                const used = await usedFiles(db);
                const orphan = files.filter(f => !used.has(f));
                return { out: `Health check
  Database:      OK
  Tables:        ${missing.length ? 'MISSING ' + missing.join(', ') + ' (restart the server to create them)' : `all ${EXPECTED.length} present`}
  Uploads:       ${files.length} files, ${orphan.length} not used by any document${orphan.length ? ' (run "cleanup")' : ''}
  Email:         ${mail.mode()}
  Cache:         ${cache.mode()}
  Public link:   ${app.locals.publicUrl || 'off'}
  Node:          ${process.version}` };
            }
            case 'cleanup': {
                let files = [];
                try {
                    files = fs.readdirSync(UPLOADS);
                } catch {
                }
                const used = await usedFiles(db);
                const orphan = files.filter(f => !used.has(f));
                orphan.forEach(f => {
                    try {
                        fs.unlinkSync(path.join(UPLOADS, f));
                    } catch {
                    }
                });
                return { out: orphan.length ? `Deleted ${orphan.length} unused uploaded files.` : 'Nothing to clean. Every uploaded file is in use.' };
            }
            case 'cache clear':
                cache.cache.clear();
                return { out: 'Cache emptied.' };
            case 'backup': {
                const b = await app.locals.backup();
                return { out: `Backup saved: ${b.file} (${b.tables} tables). It contains personal data, keep it private. Uploaded files are not included, copy the uploads folder too.` };
            }
            case 'public': return { out: `Public link: ${await tunnel.start(app, 3000)}\n(Anyone with this link can reach the site. Run "public stop" when you are done.)` };
            case 'public stop':
                tunnel.stop(app);
                return { out: 'Public link stopped.' };
            case 'setpass': {
                if (ctx.via !== 'terminal') {
                    return { out: 'For safety, setpass only works in the server terminal, not in the website.' };
                }
                const email = (args[0] || '').toLowerCase();
                const pw = args.slice(1).join(' ');
                if (!email || pw.length < 8) {
                    return { out: 'Usage: setpass <email> <new password of 8+ characters>' };
                }
                const [u] = await rows(db, "SELECT id FROM users WHERE email = ? AND password_hash NOT LIKE '!%'", [email]);
                if (!u) {
                    return { out: 'No account has that email.' };
                }
                await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await require('./hash').hash(pw, 10), u.id]);
                return { out: `Password changed for ${email}.` };
            }
            case 'reset-data':
                if (ctx.confirm !== 'RESET') {
                    return { out: 'This deletes ALL student accounts, documents and payments. Staff accounts, subjects and sections stay.\nType RESET (capitals) to continue, or anything else to cancel.', needConfirm: true };
                }
                await app.locals.resetAll();
                return { out: 'Done. All student accounts and enrollments were deleted.' };
            case 'restart':
                if (!process.env.PTC_WRAPPED) {
                    return { out: 'Start the server with "npm start" so it can restart itself.' };
                }
                return { out: 'Restarting...', exit: 75 };
            case 'shutdown': return { out: 'Shutting down...', exit: 0 };
            default: return { out: `Unknown command "${parts.join(' ')}". Type help.` };
        }
    } catch (e) {
        return { out: 'Error: ' + e.message };
    }
}
const pad = (s, n) => String(s).padEnd(n);
// Every uploaded file the database still points to: documents, student ID proofs and payment receipts.
const usedFiles = async (db) => new Set((await rows(db, `SELECT stored_name f FROM documents UNION SELECT stored_name FROM receipts UNION SELECT id_file FROM verifications WHERE id_file IS NOT NULL`)).map(r => r.f));
async function finish(app, db, code) {
    tunnel.stop(app);
    try {
        await db.end();
    } catch {
    }
    process.exit(code);
}
module.exports = {
    HELP,
    run,
    finish
};
