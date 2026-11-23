// PTC Fast-Enroll API: accounts and the enrollment core. Every other feature is a small file in routes/.
// Run: npm install && npm start
const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('./lib/hash');
const jwt = require('jsonwebtoken');
const app = express();
const SECRET = process.env.JWT_SECRET || 'change-me-before-the-defense';
const MAX_UNITS = 21;
let CURRENT_TERM = '2026-1'; // replaced at startup by the semester that is open for enrollment
const term = () => CURRENT_TERM;
const setTerm = v => {
    CURRENT_TERM = v;
};
const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'ptc_fast_enroll',
    connectionLimit: Number(process.env.DB_POOL) || 30,
    queueLimit: 0,
    enableKeepAlive: true,
    multipleStatements: true
});
const { notify } = require('./lib/mail');
const ALL_PERMS = ['review', 'sections', 'payments', 'fees', 'admin', 'staff', 'console'];
const PRIVACY_VERSION = '2026-11';
const { cached, cache, init: initCache } = require('./lib/cache');
const STAGES = ['Account created', 'Documents submitted', 'Registrar evaluating', 'Sections reserved', 'Payment pending', 'Officially enrolled'];
const TYPES = ['new', 'transferee', 'returnee', 'irregular', 'regular']; // regular = already enrolled at PTC, new to this site
const mins = t => {
    const [h, m] = t.split(':');
    return h * 60 + +m;
};
// A document that must be sent again every semester or school year is only valid if it was uploaded after that period started.
const isFresh = (doc, since) => {
    if (doc.renew === 'semester') {
        return !since.semester || new Date(doc.uploaded_at) >= since.semester;
    }
    if (doc.renew === 'year') {
        return !since.year || new Date(doc.uploaded_at) >= since.year;
    }
    return true;
};
app.locals.isFresh = isFresh;
// Is enrollment open right now? (the dates are set in Admin tools, see routes/enrollment-dates.js)
const windowInfo = async () => (app.locals.windowState ? app.locals.windowState() : { open: true, message: '' });
const wrap = f => (req, res) => f(req, res).catch(e => {
    console.error(e);
    res.status(500).json({ error: 'Server error. Try again.' });
});
const auth = (req, res, next) => {
    try {
        req.user = jwt.verify((req.headers.authorization || '').slice(7), SECRET);
        next();
    } catch {
        res.status(401).json({ error: 'Please log in again.' });
    }
};
const sign = (id, role) => jwt.sign({ id, role }, SECRET, { expiresIn: '8h' });
// Security headers, and a permission check that reads what the account is allowed to do right now.
app.use((req, res, next) => {
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer'
    });
    if (req.path.startsWith('/api/')) {
        res.set('Cache-Control', 'no-store');
    }
    next();
});
const perm = name => async (req, res, next) => {
    try {
        if (req.user.role === 'super_admin') {
            return next();
        }
        const [r] = await db.query('SELECT 1 FROM staff_permissions p JOIN users u ON u.id = p.user_id WHERE p.user_id = ? AND p.perm = ? AND u.password_hash NOT LIKE ?', [req.user.id, name, '!%']);
        r.length ? next() : res.status(403).json({ error: 'You do not have access to that.' });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Server error. Try again.' });
    }
};
// Smaller downloads: pages are gzipped when the optional "compression" package is installed (npm install compression).
try {
    app.use(require('compression')());
} catch {
    console.log('Tip: run "npm install compression" so pages download faster.');
}
app.use(express.json());
app.use(express.static('public', {
    etag: true,
    // Pictures rarely change, so browsers keep them for a week. Scripts and styles are re-checked each time (cheap, they use an ETag).
    setHeaders: (res, file) => res.setHeader('Cache-Control', /\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(file) ? 'public, max-age=604800' : 'no-cache'),
}));
app.get('/api/programs', wrap(async (_, res) => res.json((await db.query('SELECT id, code, name, years, level FROM programs ORDER BY code'))[0])));
app.post('/api/register', wrap(async (req, res) => {
    const { name, email, password, program_id, student_type, consent, backup_email, backup_mobile, year_level, sem, student_no } = req.body;
    if (!name || !email || !program_id || !password || password.length < 8) {
        return res.status(400).json({ error: 'Fill in every field. Password needs 8+ characters.' });
    }
    if (!TYPES.includes(student_type)) {
        return res.status(400).json({ error: 'Choose a student type.' });
    }
    if (consent !== 'on' && consent !== true) {
        return res.status(400).json({ error: 'Please accept the Privacy Notice to create an account.' });
    }
    const yl = student_type === 'new' ? 1 : +year_level; // new students start at 1st year, 1st semester
    const sm = student_type === 'new' ? 1 : +sem;
    const [[prog]] = await db.query('SELECT years FROM programs WHERE id = ?', [program_id]);
    if (!prog) {
        return res.status(400).json({ error: 'Choose a course.' });
    }
    if (!(yl >= 1 && yl <= prog.years && sm >= 1 && sm <= 3)) {
        return res.status(400).json({ error: `Choose your year level and semester. This course has ${prog.years} year${prog.years === 1 ? '' : 's'}.` });
    }
    const sno = String(student_no || '').trim().toUpperCase();
    if (student_type === 'regular' && !/^[A-Z0-9-]{3,20}$/.test(sno)) {
        return res.status(400).json({ error: 'Enter your PTC student number (letters, numbers and dashes).' });
    }
    const bmail = String(backup_email || '').trim().toLowerCase();
    const bmob = String(backup_mobile || '').trim();
    if ((bmail && !/^\S+@\S+\.\S+$/.test(bmail)) || (bmob && !/^09\d{9}$/.test(bmob))) {
        return res.status(400).json({ error: 'Check your backup email or mobile number (09XXXXXXXXX).' });
    }
    const c = await db.getConnection();
    try {
        await c.beginTransaction();
        const [r] = await c.query('INSERT INTO users (full_name, email, password_hash) VALUES (?,?,?)', [name, email.toLowerCase(), await bcrypt.hash(password, 10)]);
        await c.query('INSERT INTO students (user_id, program_id, student_type) VALUES (?,?,?)', [r.insertId, program_id, student_type]);
        await c.query('INSERT INTO privacy_consents (user_id, version) VALUES (?,?)', [r.insertId, PRIVACY_VERSION]);
        await c.query('INSERT INTO student_standing (user_id, year_level, sem) VALUES (?,?,?)', [r.insertId, yl, sm]);
        if (student_type === 'regular') {
            await c.query('INSERT INTO verifications (user_id, student_no) VALUES (?,?)', [r.insertId, sno]);
        } // the registrar checks the ID before they can enroll
        if (bmail || bmob) {
            await c.query('INSERT INTO student_contacts (user_id, backup_email, backup_mobile) VALUES (?,?,?)', [r.insertId, bmail || null, bmob || null]);
        }
        await c.commit();
        res.json({ token: sign(r.insertId, 'student') });
    } catch (e) {
        await c.rollback();
        if (e.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'That email is already registered.' });
        }
        throw e;
    } finally {
        c.release();
    }
}));
const fails = new Map(); // simple brute-force guard: 8 wrong tries per email+address, then a 10 minute pause
app.post('/api/login', wrap(async (req, res) => {
    const email = String(req.body.email || '').toLowerCase();
    const k = req.ip + '|' + email;
    const f = fails.get(k);
    if (f && f.n >= 8 && Date.now() - f.t < 600000) {
        return res.status(429).json({ error: 'Too many tries. Wait a few minutes and try again.' });
    }
    const [[u]] = await db.query('SELECT id, password_hash, role FROM users WHERE email = ?', [email]);
    if (!u || !(await bcrypt.compare(req.body.password || '', u.password_hash))) {
        fails.set(k, { n: (f && Date.now() - f.t < 600000 ? f.n : 0) + 1, t: Date.now() });
        return res.status(401).json({ error: 'Wrong email or password.' });
    }
    fails.delete(k);
    if (u.role !== 'student') {
        return res.json(await app.locals.startOtp(u.id));
    } // staff need a one-time code
    res.json({ token: sign(u.id, u.role) });
}));
// Enrollment stage is computed from real data: documents uploaded -> reviewed -> approved -> sections reserved.
async function semesterLabel() {
    const [[t]] = await db.query('SELECT label FROM terms WHERE code = ?', [term()]);
    return t ? t.label : term();
}
async function stageFor(id) {
    // A regular student who signed up on this site must have the ID proof approved first.
    const [[ver]] = await db.query('SELECT status, id_file IS NOT NULL AS has_id FROM verifications WHERE user_id = ?', [id]);
    if (ver && ver.status !== 'approved') {
        return ver.status === 'pending' && ver.has_id ? 3 : 1;
    }
    const [all] = await db.query(`SELECT d.status, d.uploaded_at, COALESCE(dr.renew, 'once') renew
        FROM documents d JOIN students st ON st.user_id = d.student_id
        JOIN document_requirements r ON r.type_code = d.type_code AND r.student_type = st.student_type
        LEFT JOIN document_rules dr ON dr.type_code = d.type_code WHERE d.student_id = ?`, [id]);
    const since = app.locals.validSince ? await app.locals.validSince() : {};
    const d = all.filter(x => isFresh(x, since)); // documents from an earlier semester or year do not count
    const [[{ need }]] = await db.query('SELECT COUNT(*) need FROM document_requirements r JOIN students st ON st.student_type = r.student_type WHERE st.user_id = ?', [id]);
    const [[e]] = await db.query('SELECT COUNT(*) n FROM applications a JOIN enrollments en ON en.application_id = a.id WHERE a.student_id = ? AND a.term = ?', [id, term()]);
    if (d.length < need) {
        return 1;
    }
    if (d.filter(x => x.status === 'approved').length === need) {
        if (!e.n) {
            return 4;
        }
        const [[p]] = await db.query("SELECT COUNT(*) n FROM payments WHERE student_id = ? AND term = ? AND status = 'paid'", [id, term()]);
        return p.n ? 6 : 5;
    }
    return d.some(x => x.status !== 'pending') ? 3 : 2;
}
app.get('/api/me', auth, wrap(async (req, res) => {
    const [[u]] = await db.query("SELECT full_name, role, LEFT(password_hash, 1) = '!' AS gone FROM users WHERE id = ?", [req.user.id]);
    if (!u || u.gone) {
        return res.status(401).json({ error: 'Please log in again.' });
    }
    if (u.role !== 'student') {
        const perms = u.role === 'super_admin' ? ALL_PERMS : (await db.query('SELECT perm FROM staff_permissions WHERE user_id = ?', [req.user.id]))[0].map(r => r.perm);
        return res.json({
            full_name: u.full_name,
            role: u.role,
            staff: true,
            perms,
            semester: await semesterLabel()
        });
    }
    const [[s]] = await db.query('SELECT p.code program, st.student_type, COALESCE(ss.year_level, 1) year_level, COALESCE(ss.sem, 1) sem FROM students st JOIN programs p ON p.id = st.program_id LEFT JOIN student_standing ss ON ss.user_id = st.user_id WHERE st.user_id = ?', [req.user.id]);
    const [ids] = await db.query('SELECT en.section_id FROM applications a JOIN enrollments en ON en.application_id = a.id WHERE a.student_id = ? AND a.term = ?', [req.user.id, term()]);
    res.json({
        ...u,
        ...s,
        stages: STAGES,
        stage: await stageFor(req.user.id),
        section_ids: ids.map(x => x.section_id),
        max_units: MAX_UNITS,
        semester: await semesterLabel(),
        enrollment: await windowInfo(),
        verification: await app.locals.verificationInfo(req.user.id),
        pulse: await app.locals.pulse(req.user.id),
        ...(await app.locals.studentFlags(req.user.id))
    });
}));
const catalog = () => cached('catalog:' + term(), 60000, async () => {
    const [rows] = await db.query(`SELECT s.id, s.code, s.capacity, c.id course_id, c.code course_code, c.title, c.units,
      m.day, TIME_FORMAT(m.start_time,'%H:%i') ts, TIME_FORMAT(m.end_time,'%H:%i') te
    FROM sections s JOIN courses c ON c.id = s.course_id JOIN meetings m ON m.section_id = s.id
    WHERE s.term = ? ORDER BY c.code, s.code, m.day`, [term()]);
    const map = {};
    for (const r of rows) {
        (map[r.id] ??= {
            id: r.id,
            code: r.code,
            capacity: r.capacity,
            course_id: r.course_id,
            course_code: r.course_code,
            title: r.title,
            units: r.units,
            meetings: []
        })
            .meetings.push({
            day: r.day,
            start: r.ts,
            end: r.te
        });
    }
    return Object.values(map);
});
app.get('/api/sections', auth, wrap(async (req, res) => {
    const secs = await catalog();
    // Seat counts are only shown to students; the real seat check happens inside the enroll transaction. A few seconds of delay is fine and saves many queries.
    const taken = await cached('taken:' + term(), 3000, async () => (await db.query('SELECT section_id, COUNT(*) n FROM enrollments GROUP BY section_id'))[0]);
    const [done] = await db.query('SELECT course_id FROM completed_courses WHERE student_id = ?', [req.user.id]);
    const pre = await cached('prereq', 60000, async () => (await db.query('SELECT course_id, prereq_id FROM course_prereqs'))[0]);
    const t = Object.fromEntries(taken.map(x => [x.section_id, x.n]));
    const d = new Set(done.map(x => x.course_id));
    const al = await app.locals.eligible(req.user.id); // only the subjects this student may take (curriculum, retakes)
    res.json(secs.filter(s => al.has(s.course_id)).map(s => ({
        ...s,
        tag: al.get(s.course_id),
        taken: t[s.id] || 0,
        missing: pre.some(p => p.course_id === s.course_id && !d.has(p.prereq_id))
    })));
}));
app.post('/api/enroll', auth, wrap(async (req, res) => {
    const ids = [...new Set(req.body.section_ids || [])];
    if (!ids.length) {
        return res.status(400).json({ error: 'Pick at least one section.' });
    }
    const stg = await stageFor(req.user.id);
    if (stg < 4) {
        return res.status(403).json({ error: 'Your documents must be approved before you can reserve sections.' });
    }
    if (stg === 6) {
        return res.status(409).json({ error: 'You are already officially enrolled. Ask the registrar to change sections.' });
    }
    const win = await windowInfo();
    if (!win.open) {
        return res.status(403).json({ error: win.message });
    }
    await db.query("DELETE FROM payments WHERE student_id = ? AND term = ? AND status = 'pending'", [req.user.id, term()]);
    const all = await catalog();
    const chosen = ids.map(i => all.find(s => s.id === i));
    if (chosen.includes(undefined)) {
        return res.status(400).json({ error: 'One of those sections does not exist.' });
    }
    const al = await app.locals.eligible(req.user.id);
    if (chosen.some(s => !al.has(s.course_id))) {
        return res.status(400).json({ error: 'One of those subjects is not open to your year level.' });
    }
    if (new Set(chosen.map(s => s.course_id)).size < chosen.length) {
        return res.status(400).json({ error: 'You picked the same subject twice.' });
    }
    const units = chosen.reduce((a, s) => a + s.units, 0);
    if (units > MAX_UNITS) {
        return res.status(400).json({ error: `Unit limit is ${MAX_UNITS}. You picked ${units}.` });
    }
    const ms = chosen.flatMap(s => s.meetings.map(m => ({ ...m, who: s.course_code })));
    for (let i = 0; i < ms.length; i++) {
        for (let j = i + 1; j < ms.length; j++) {
            const a = ms[i];
            const b = ms[j];
            if (a.day === b.day && mins(a.start) < mins(b.end) && mins(b.start) < mins(a.end)) {
                return res.status(409).json({ error: `Schedule conflict between ${a.who} and ${b.who}.` });
            }
        }
    }
    const [bad] = await db.query(`SELECT DISTINCT c.code FROM course_prereqs p JOIN courses c ON c.id = p.course_id
    WHERE p.course_id IN (?) AND p.prereq_id NOT IN (SELECT course_id FROM completed_courses WHERE student_id = ?)`, [chosen.map(s => s.course_id), req.user.id]);
    if (bad.length) {
        return res.status(400).json({ error: `Prerequisite not completed for ${bad.map(b => b.code).join(', ')}.` });
    }
    const c = await db.getConnection();
    try {
        await c.beginTransaction();
        await c.query('INSERT INTO applications (student_id, term, stage) VALUES (?,?,4) ON DUPLICATE KEY UPDATE stage = GREATEST(stage, 4)', [req.user.id, term()]);
        const [[a]] = await c.query('SELECT id FROM applications WHERE student_id = ? AND term = ?', [req.user.id, term()]);
        await c.query('DELETE FROM enrollments WHERE application_id = ?', [a.id]);
        for (const s of chosen) {
            await c.query('SELECT id FROM sections WHERE id = ? FOR UPDATE', [s.id]); // serialize seat checks per section
            const [[{ n }]] = await c.query('SELECT COUNT(*) n FROM enrollments WHERE section_id = ?', [s.id]);
            if (n >= s.capacity) {
                await c.rollback();
                return res.status(409).json({ error: `${s.course_code} section ${s.code} just filled up.` });
            }
            await c.query('INSERT INTO enrollments (application_id, section_id) VALUES (?,?)', [a.id, s.id]);
        }
        await c.commit();
        res.json({ ok: true, units });
        notify(db, req.user.id, 'Sections reserved', `You reserved ${chosen.length} subjects (${units} units). Open the Payment tab in PTC Fast-Enroll to settle your fees.`);
    } catch (e) {
        await c.rollback();
        throw e;
    } finally {
        c.release();
    }
}));
// 0.0.0.0 lets phones on the same Wi-Fi/hotspot open http://<your-PC-IP>:3000
const deps = {
    auth,
    wrap,
    cache,
    cached,
    term,
    setTerm,
    stageFor,
    sign,
    SECRET,
    perm
};
// Clear messages when a project file was pasted empty or only partly.
const mount = name => {
    const m = require('./routes/' + name);
    if (typeof m !== 'function') {
        throw new Error(`routes/${name}.js is empty or incomplete. Open it, paste the full file again, press Ctrl+S, then restart.`);
    }
    return m(app, db, deps);
};
const preflight = () => {
    for (const [f, keys] of [
        ['commands', ['run', 'finish']],
        ['tunnel', ['start', 'stop']],
        ['mail', ['send', 'notify']]
    ]) {
        const m = require('./lib/' + f);
        if (keys.some(k => typeof m[k] !== 'function')) {
            throw new Error(`lib/${f}.js is empty or incomplete. Open it, paste the full file again, press Ctrl+S, then restart.`);
        }
    }
    if (typeof require('./lib/console') !== 'function') {
        throw new Error('lib/console.js is empty or incomplete. Open it, paste the full file again, press Ctrl+S, then restart.');
    }
};
// The feature files in routes/, in the order they load (some create tables the next ones use).
const ROUTES = [
    'documents',
    'sections',
    'payments',
    'admin-tools',
    'certificate',
    'passwords',
    'fees',
    'staff-accounts',
    'sections-edit',
    'privacy',
    'maintenance',
    'semesters',
    'subjects',
    'profile',
    'student-search',
    'server-console',
    'academics',
    'enrollment-dates',
    'announcements',
    'requirements',
    'activity-log',
    'dashboard',
    'verification',
    'receipts',
    'account-help',
    'programs',
    'student-filters',
    'pulse',
    'indexes',
];

async function start() {
    preflight();
    await initCache();
    for (const name of ROUTES) {
        await mount(name);
    }
    const server = app.listen(3000, '0.0.0.0', () => {
        console.log('PTC Fast-Enroll running at http://localhost:3000');
        app.locals.server = server;
        require('./lib/console')({ db, app, server });
    });
}

start().catch((e) => {
    console.error('Startup failed:', e.message);
    process.exit(1);
});
