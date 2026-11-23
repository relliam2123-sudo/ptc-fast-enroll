// =====================================================================
// Regular students new to the site: the registrar checks their ID
// =====================================================================
const fs = require('fs');
const path = require('path');
const { send, notify } = require('../lib/mail');
const DIR = path.join(__dirname, '..', 'uploads');

module.exports = async function (app, db, { auth, wrap, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);
    const { saveUpload, header, removeFile } = require('../lib/uploads');

    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'verification.sql'), 'utf8'));
    const student = (req, res, next) => req.user.role === 'student' ? next() : res.status(403).json({ error: 'Students only.' });
    const REVIEW = perm('review');
    // =================================================================
    // 3. Regular students new to the site: ID check
    // =================================================================
    app.locals.verificationInfo = async (id) => {
        const [v] = await q('SELECT student_no, status, remarks, id_file IS NOT NULL AS has_id FROM verifications WHERE user_id = ?', [id]);
        return v ? {
            student_no: v.student_no,
            status: v.status,
            remarks: v.remarks,
            has_id: !!v.has_id
        } : null;
    };
    app.put('/api/verification', auth, student, wrap(async (req, res) => {
        const sno = String(req.body.student_no || '').trim().toUpperCase();
        if (!/^[A-Z0-9-]{3,20}$/.test(sno)) {
            return res.status(400).json({ error: 'Enter your PTC student number (letters, numbers and dashes).' });
        }
        const [v] = await q('SELECT status FROM verifications WHERE user_id = ?', [req.user.id]);
        if (!v || v.status === 'approved') {
            return res.status(409).json({ error: 'Your student number cannot be changed now.' });
        }
        await db.query('UPDATE verifications SET student_no = ? WHERE user_id = ?', [sno, req.user.id]);
        res.json({ ok: true });
    }));
    app.put('/api/verification/id', auth, student, wrap(async (req, res) => {
        const [v] = await q('SELECT status, id_file FROM verifications WHERE user_id = ?', [req.user.id]);
        if (!v) {
            return res.status(404).json({ error: 'Your account does not need this check.' });
        }
        if (v.status === 'approved') {
            return res.status(409).json({ error: 'You are already verified.' });
        }
        const up = await saveUpload(req, res);
        if (!up) {
            return;
        }
        await db.query("UPDATE verifications SET id_name = ?, id_file = ?, id_uploaded_at = NOW(), status = 'pending', remarks = NULL, reviewed_by = NULL, reviewed_at = NULL WHERE user_id = ?", [up.orig, up.name, req.user.id]);
        removeFile(v.id_file);
        res.json({ ok: true });
    }));
    app.get('/api/staff/verifications', auth, REVIEW, wrap(async (_, res) => {
        const list = await q(`SELECT v.user_id, v.student_no, v.id_name, v.id_uploaded_at, u.full_name, u.email, p.code program,
        COALESCE(ss.year_level, 1) year_level, COALESCE(ss.sem, 1) sem,
        (SELECT GROUP_CONCAT(CONCAT(u2.full_name, ' (', u2.email, ')') SEPARATOR ', ')
           FROM verifications v2 JOIN users u2 ON u2.id = v2.user_id
          WHERE v2.student_no = v.student_no AND v2.user_id <> v.user_id) AS also_used_by
       FROM verifications v JOIN users u ON u.id = v.user_id JOIN students st ON st.user_id = v.user_id
       JOIN programs p ON p.id = st.program_id LEFT JOIN student_standing ss ON ss.user_id = v.user_id
       WHERE v.status = 'pending' AND v.id_file IS NOT NULL ORDER BY v.id_uploaded_at LIMIT 200`);
        const [waiting] = await q("SELECT COUNT(*) n FROM verifications WHERE status <> 'approved' AND id_file IS NULL");
        res.json({ list, waiting_upload: waiting.n });
    }));
    app.get('/api/staff/verifications/:id/file', auth, REVIEW, wrap(async (req, res) => {
        const [v] = await q('SELECT id_file FROM verifications WHERE user_id = ? AND id_file IS NOT NULL', [req.params.id]);
        v ? res.sendFile(path.join(DIR, v.id_file)) : res.status(404).json({ error: 'File not found.' });
    }));
    app.post('/api/staff/verifications/:id/review', auth, REVIEW, wrap(async (req, res) => {
        const decision = req.body.decision;
        const why = String(req.body.remarks || '').trim().slice(0, 190);
        if (!['approved', 'rejected'].includes(decision)) {
            return res.status(400).json({ error: 'Choose approve or reject.' });
        }
        if (decision === 'rejected' && !why) {
            return res.status(400).json({ error: 'Add a reason so the student knows what to fix.' });
        }
        const [v] = await q(`SELECT v.user_id, v.student_no, u.full_name FROM verifications v JOIN users u ON u.id = v.user_id
       WHERE v.user_id = ? AND v.status = 'pending' AND v.id_file IS NOT NULL`, [req.params.id]);
        if (!v) {
            return res.status(409).json({ error: 'That student was already reviewed.' });
        }
        await db.query('UPDATE verifications SET status = ?, remarks = ?, reviewed_by = ?, reviewed_at = NOW() WHERE user_id = ?', [decision, decision === 'rejected' ? why : null, req.user.id, v.user_id]);
        await log(req.user.id, decision === 'approved' ? 'verified student' : 'denied verification', `${v.full_name} (${v.student_no})`);
        notify(db, v.user_id, decision === 'approved' ? 'You are verified' : 'Your ID needs changes', decision === 'approved'
            ? 'The registrar verified that you are an enrolled PTC student. Log in to PTC Fast-Enroll and choose your sections.'
            : `The registrar could not verify your ID: ${why}\n\nLog in to PTC Fast-Enroll and upload a clearer or correct file.`);
        res.json({ ok: true });
    }));
};
