// =====================================================================
// Lost account requests and the reset link the registrar sends
// =====================================================================
const crypto = require('crypto');
const { send, notify } = require('../lib/mail');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

module.exports = async function (app, db, { auth, wrap, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const REVIEW = perm('review');
    // =================================================================
    // 5. Lost account requests
    // =================================================================
    const asks = new Map(); // address -> times of the latest requests
    const tooMany = (key, limit) => {
        const now = Date.now();
        const list = (asks.get(key) || []).filter((t) => now - t < 3600000);
        list.push(now);
        asks.set(key, list);
        return list.length > limit;
    };
    setInterval(() => {
        const now = Date.now();
        for (const [key, list] of asks) {
            if (!list.some((t) => now - t < 3600000)) {
                asks.delete(key);
            }
        }
    }, 600000).unref();
    app.post('/api/account-help', wrap(async (req, res) => {
        // The tunnel can make everybody look like one address, so the limits are generous.
        if (tooMany('all', 60) || tooMany('ip:' + req.ip, 20)) {
            return res.status(429).json({ error: 'Too many requests right now. Try again in a while.' });
        }
        const name = String(req.body.name || '').trim().slice(0, 100);
        const sno = String(req.body.student_no || '').trim().toUpperCase();
        const oldMail = String(req.body.old_email || '').trim().toLowerCase().slice(0, 120);
        const contact = String(req.body.contact_email || '').trim().toLowerCase().slice(0, 120);
        const mobile = String(req.body.contact_mobile || '').trim();
        const note = String(req.body.note || '').trim().slice(0, 300);
        const programId = +req.body.program_id || null;
        if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(contact)) {
            return res.status(400).json({ error: 'Enter your full name and an email where we can reach you.' });
        }
        if ((oldMail && !/^\S+@\S+\.\S+$/.test(oldMail)) || (mobile && !/^09\d{9}$/.test(mobile)) || (sno && !/^[A-Z0-9-]{3,20}$/.test(sno))) {
            return res.status(400).json({ error: 'Check your old email, mobile number (09XXXXXXXXX) and student number.' });
        }
        const [open] = await q("SELECT 1 AS yes FROM account_requests WHERE contact_email = ? AND status = 'open'", [contact]);
        if (open) {
            return res.status(409).json({ error: 'You already sent a request. The registrar will contact you.' });
        }
        await db.query('INSERT INTO account_requests (full_name, student_no, program_id, old_email, contact_email, contact_mobile, note) VALUES (?,?,?,?,?,?,?)', [name, sno || null, programId, oldMail || null, contact, mobile || null, note || null]);
        send(contact, 'We received your request', `Hello ${name},\n\nThe Registrar Office received your request about your PTC Fast-Enroll account. Please come to the Registrar Office with your school ID so we can confirm who you are. We will then send a link to this email to set a new password.`);
        res.json({ ok: true });
    }));
    app.get('/api/staff/account-help', auth, REVIEW, wrap(async (_, res) => {
        await db.query("DELETE FROM account_requests WHERE status <> 'open' AND handled_at < DATE_SUB(NOW(), INTERVAL 30 DAY)");
        const base = `SELECT a.id, a.full_name, a.student_no, a.old_email, a.contact_email, a.contact_mobile, a.note, a.status, a.remarks,
        a.created_at, a.handled_at, p.code program FROM account_requests a LEFT JOIN programs p ON p.id = a.program_id`;
        res.json({
            open: await q(base + " WHERE a.status = 'open' ORDER BY a.created_at LIMIT 100"),
            recent: await q(base + " WHERE a.status <> 'open' ORDER BY a.handled_at DESC LIMIT 10"),
        });
    }));
    // Accounts that could belong to the person who asked (or whatever the registrar types).
    app.get('/api/staff/account-help/:id/matches', auth, REVIEW, wrap(async (req, res) => {
        const [a] = await q('SELECT full_name, student_no, old_email FROM account_requests WHERE id = ?', [req.params.id]);
        if (!a) {
            return res.status(404).json({ error: 'Request not found.' });
        }
        const typed = String(req.query.q || '').trim();
        let words;
        if (typed) {
            words = [typed];
        } else {
            words = [a.old_email, a.student_no, a.full_name, ...a.full_name.split(/\s+/).filter((w) => w.length >= 3)].filter(Boolean);
        }
        const conditions = [];
        const params = [];
        for (const w of words.slice(0, 8)) {
            conditions.push('u.full_name LIKE ?', 'u.email LIKE ?', 'v.student_no = ?');
            params.push(`%${w}%`, `%${w}%`, w.toUpperCase());
        }
        res.json(await q(`SELECT u.id, u.full_name, u.email, p.code program, st.student_type type, COALESCE(ss.year_level, 1) year_level, v.student_no
       FROM users u JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id
       LEFT JOIN student_standing ss ON ss.user_id = u.id LEFT JOIN verifications v ON v.user_id = u.id
       WHERE ${conditions.join(' OR ')} ORDER BY u.full_name LIMIT 15`, params));
    }));
    const maskEmail = (email) => {
        const [name, host] = String(email).split('@');
        return (name[0] || '') + '***@' + (host || '');
    };
    app.post('/api/staff/account-help/:id/resolve', auth, REVIEW, wrap(async (req, res) => {
        const [a] = await q("SELECT id, contact_email FROM account_requests WHERE id = ? AND status = 'open'", [req.params.id]);
        if (!a) {
            return res.status(409).json({ error: 'That request was already handled.' });
        }
        const [u] = await q('SELECT u.id, u.full_name, u.email FROM users u JOIN students st ON st.user_id = u.id WHERE u.id = ?', [+req.body.user_id]);
        if (!u) {
            return res.status(404).json({ error: 'Choose the student account first.' });
        }
        const change = !!req.body.change_email;
        if (change) {
            try {
                await db.query('UPDATE users SET email = ? WHERE id = ?', [a.contact_email, u.id]);
            } catch (e) {
                if (e.code === 'ER_DUP_ENTRY') {
                    return res.status(409).json({ error: 'Another account already uses that email.' });
                }
                throw e;
            }
        }
        const token = crypto.randomBytes(24).toString('hex');
        await db.query('REPLACE INTO password_resets (user_id, token_hash, expires_at) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 24 HOUR))', [u.id, sha(token)]);
        const link = `${origin(req)}/#reset=${token}`;
        const loginEmail = change ? a.contact_email : u.email;
        send(a.contact_email, 'Reset your password', `Hello ${u.full_name},\n\nThe Registrar Office confirmed who you are. Open this link within 24 hours to choose a new password:\n${link}\n\nLog in with ${maskEmail(loginEmail)} after that.`);
        await db.query("UPDATE account_requests SET status = 'done', remarks = ?, handled_by = ?, handled_at = NOW() WHERE id = ?", [`Reset link for ${u.email}`.slice(0, 190), req.user.id, a.id]);
        await log(req.user.id, 'recovered account', u.full_name);
        res.json({
            ok: true,
            link,
            email: loginEmail
        }); // the registrar can also hand the link over in person
    }));
    app.post('/api/staff/account-help/:id/reject', auth, REVIEW, wrap(async (req, res) => {
        const why = String(req.body.remarks || '').trim().slice(0, 190);
        if (!why) {
            return res.status(400).json({ error: 'Add a short reason.' });
        }
        const [a] = await q("SELECT id, full_name FROM account_requests WHERE id = ? AND status = 'open'", [req.params.id]);
        if (!a) {
            return res.status(409).json({ error: 'That request was already handled.' });
        }
        await db.query("UPDATE account_requests SET status = 'rejected', remarks = ?, handled_by = ?, handled_at = NOW() WHERE id = ?", [why, req.user.id, a.id]);
        await log(req.user.id, 'denied help request', a.full_name);
        res.json({ ok: true });
    }));
};
