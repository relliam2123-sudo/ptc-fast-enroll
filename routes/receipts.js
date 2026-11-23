// =====================================================================
// Payment receipts a student shows, and the registrar or cashier who accepts them
// =====================================================================
const path = require('path');
const crypto = require('crypto');
const { send, notify } = require('../lib/mail');
const DIR = path.join(__dirname, '..', 'uploads');

module.exports = async function (app, db, { auth, wrap, term }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);
    const any = require('../lib/access')(db);
    const { saveUpload, header, removeFile } = require('../lib/uploads');

    const student = (req, res, next) => req.user.role === 'student' ? next() : res.status(403).json({ error: 'Students only.' });
    const RECEIPTS = any('review', 'payments');
    // =================================================================
    // 4. Payment receipts
    // =================================================================
    app.get('/api/receipt', auth, student, wrap(async (req, res) => {
        const [r] = await q('SELECT ref_no, amount, original_name, status, remarks, created_at FROM receipts WHERE student_id = ? AND term = ?', [req.user.id, term()]);
        res.json(r || null);
    }));
    // Raw file body. The details travel in headers: X-Filename, X-Ref (receipt number), X-Amount.
    app.put('/api/receipt', auth, student, wrap(async (req, res) => {
        const amount = Number(req.headers['x-amount']);
        const ref = header(req, 'x-ref', 40);
        if (!(amount > 0 && amount <= 1000000)) {
            return res.status(400).json({ error: 'Enter the amount shown on your receipt.' });
        }
        const [paid] = await q("SELECT 1 AS yes FROM payments WHERE student_id = ? AND term = ? AND status = 'paid'", [req.user.id, term()]);
        if (paid) {
            return res.status(409).json({ error: 'Your payment is already recorded.' });
        }
        const [old] = await q('SELECT stored_name, status FROM receipts WHERE student_id = ? AND term = ?', [req.user.id, term()]);
        if (old && old.status === 'accepted') {
            return res.status(409).json({ error: 'Your receipt was already accepted.' });
        }
        const up = await saveUpload(req, res);
        if (!up) {
            return;
        }
        await db.query(`INSERT INTO receipts (student_id, term, ref_no, amount, original_name, stored_name) VALUES (?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE ref_no = VALUES(ref_no), amount = VALUES(amount), original_name = VALUES(original_name),
         stored_name = VALUES(stored_name), status = 'pending', remarks = NULL, reviewed_by = NULL, reviewed_at = NULL, created_at = NOW()`, [req.user.id, term(), ref || null, amount, up.orig, up.name]);
        if (old) {
            removeFile(old.stored_name);
        }
        res.json({ ok: true });
    }));
    app.get('/api/staff/receipts', auth, RECEIPTS, wrap(async (_, res) => {
        const base = `SELECT r.id, r.student_id, r.ref_no, r.amount, r.original_name, r.status, r.remarks, r.created_at, r.reviewed_at,
        u.full_name, p.code program, v.status AS verification
      FROM receipts r JOIN users u ON u.id = r.student_id JOIN students st ON st.user_id = r.student_id
      JOIN programs p ON p.id = st.program_id LEFT JOIN verifications v ON v.user_id = r.student_id WHERE r.term = ?`;
        const pending = await q(base + " AND r.status = 'pending' ORDER BY r.created_at LIMIT 100", [term()]);
        for (const r of pending) {
            const b = await app.locals.bill(r.student_id); // what the student would be charged for the reserved sections
            r.bill_total = b.total;
            r.units = b.units;
        }
        const recent = await q(base + " AND r.status <> 'pending' ORDER BY r.reviewed_at DESC LIMIT 10", [term()]);
        res.json({ pending, recent });
    }));
    app.get('/api/staff/receipts/:id/file', auth, RECEIPTS, wrap(async (req, res) => {
        const [r] = await q('SELECT stored_name FROM receipts WHERE id = ?', [req.params.id]);
        r ? res.sendFile(path.join(DIR, r.stored_name)) : res.status(404).json({ error: 'File not found.' });
    }));
    app.post('/api/staff/receipts/:id/review', auth, RECEIPTS, wrap(async (req, res) => {
        const decision = req.body.decision;
        const why = String(req.body.remarks || '').trim().slice(0, 190);
        if (!['accepted', 'rejected'].includes(decision)) {
            return res.status(400).json({ error: 'Choose accept or reject.' });
        }
        if (decision === 'rejected' && !why) {
            return res.status(400).json({ error: 'Add a reason so the student knows what to fix.' });
        }
        const [r] = await q(`SELECT r.id, r.student_id, r.term, r.amount, r.ref_no, u.full_name FROM receipts r JOIN users u ON u.id = r.student_id
       WHERE r.id = ? AND r.status = 'pending'`, [req.params.id]);
        if (!r) {
            return res.status(409).json({ error: 'That receipt was already reviewed.' });
        }
        if (decision === 'rejected') {
            await db.query("UPDATE receipts SET status = 'rejected', remarks = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?", [why, req.user.id, r.id]);
            await log(req.user.id, 'rejected receipt', r.full_name);
            notify(db, r.student_id, 'Receipt needs changes', `Your payment receipt was not accepted: ${why}\n\nLog in to PTC Fast-Enroll, open Payment and send a clearer receipt, or pay at the Registrar Office.`);
            return res.json({ ok: true });
        }
        const amount = req.body.amount === undefined || req.body.amount === '' ? +r.amount : Number(req.body.amount);
        if (!(amount > 0 && amount <= 1000000)) {
            return res.status(400).json({ error: 'Enter the amount that was paid.' });
        }
        const [ver] = await q('SELECT status FROM verifications WHERE user_id = ?', [r.student_id]);
        if (ver && ver.status !== 'approved') {
            return res.status(409).json({ error: "Verify this student's ID first (see Student ID checks)." });
        }
        const [paid] = await q("SELECT 1 AS yes FROM payments WHERE student_id = ? AND term = ? AND status = 'paid'", [r.student_id, r.term]);
        if (paid) {
            return res.status(409).json({ error: 'This student is already paid for the semester.' });
        }
        const ref = 'RC-' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const c = await db.getConnection();
        try {
            await c.beginTransaction();
            await c.query("DELETE FROM payments WHERE student_id = ? AND term = ? AND status = 'pending'", [r.student_id, r.term]);
            await c.query("INSERT INTO payments (student_id, term, amount, method, status, reference, confirmed_by, confirmed_at) VALUES (?,?,?,?,?,?,?,NOW())", [r.student_id, r.term, amount, 'receipt', 'paid', ref, req.user.id]);
            await c.query("UPDATE receipts SET status = 'accepted', remarks = NULL, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?", [req.user.id, r.id]);
            await c.commit();
        } catch (e) {
            await c.rollback();
            throw e;
        } finally {
            c.release();
        }
        await log(req.user.id, 'accepted receipt', `PHP ${amount.toFixed(2)} from ${r.full_name}`);
        notify(db, r.student_id, 'Payment accepted', `The registrar accepted your receipt (PHP ${amount.toFixed(2)}). Your payment is recorded. If you have not reserved sections yet, log in to PTC Fast-Enroll and choose them to become officially enrolled.`);
        res.json({ ok: true, reference: ref });
    }));
};
