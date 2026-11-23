// =====================================================================
// Data privacy: delete my account, backup email and mobile number
// =====================================================================
const bcrypt = require('../lib/hash');

module.exports = async function (app, db, { auth, wrap }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    // ---- Data privacy: my data, delete my account, backup contact ----
    const student = (req, res, next) => req.user.role === 'student' ? next() : res.status(403).json({ error: 'Students only.' });
    app.post('/api/delete-me', auth, student, wrap(async (req, res) => {
        const [u] = await q('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
        if (!u || !(await bcrypt.compare(req.body.password || '', u.password_hash))) {
            return res.status(403).json({ error: 'Wrong password.' });
        }
        await app.locals.wipe([req.user.id], true);
        res.json({ ok: true });
    }));
    app.get('/api/backup-contact', auth, student, wrap(async (req, res) => res.json((await q('SELECT backup_email, backup_mobile FROM student_contacts WHERE user_id = ?', [req.user.id]))[0] || {})));
    app.put('/api/backup-contact', auth, student, wrap(async (req, res) => {
        const e = String(req.body.backup_email || '').trim().toLowerCase();
        const m = String(req.body.backup_mobile || '').trim();
        if ((e && !/^\S+@\S+\.\S+$/.test(e)) || (m && !/^09\d{9}$/.test(m))) {
            return res.status(400).json({ error: 'Check the email or the mobile number (09XXXXXXXXX).' });
        }
        await db.query('REPLACE INTO student_contacts (user_id, backup_email, backup_mobile) VALUES (?,?,?)', [req.user.id, e || null, m || null]);
        res.json({ ok: true });
    }));
};
