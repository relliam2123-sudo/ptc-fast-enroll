// =====================================================================
// Fees, the payment code a student gets, and the cashier who confirms it
// =====================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { notify } = require('../lib/mail');

module.exports = async function (app, db, { auth, wrap, term, stageFor, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'payments.sql'), 'utf8'));
    const peso = n => 'PHP ' + Number(n).toFixed(2);
    // ---- Student fees and payment ----
    async function bill(id, fresh) {
        const [{ u }] = await q(`SELECT COALESCE(SUM(c.units), 0) u FROM applications a JOIN enrollments en ON en.application_id = a.id
      JOIN sections s ON s.id = en.section_id JOIN courses c ON c.id = s.course_id WHERE a.student_id = ? AND a.term = ?`, [id, term()]);
        // A payment that already exists keeps the lines it was made with, even if the fees change later.
        let lines = null;
        const [saved] = await q('SELECT id FROM payments WHERE student_id = ? AND term = ?', [id, term()]);
        if (saved && !fresh) {
            const kept = await q('SELECT pl.fee_code code, pl.amount, f.label, f.per_unit FROM payment_lines pl LEFT JOIN fees f ON f.code = pl.fee_code WHERE pl.payment_id = ?', [saved.id]);
            if (kept.length) {
                lines = kept.map(l => ({
                    code: l.code,
                    label: l.label || l.code,
                    qty: l.per_unit ? +u : 1,
                    amount: +l.amount
                }));
            }
        }
        // Otherwise use the fee rules (how often a fee is charged and who pays it).
        if (!lines && app.locals.feeLines) {
            lines = await app.locals.feeLines(id, +u);
        }
        if (!lines) {
            lines = (await q('SELECT code, label, amount, per_unit FROM fees')).map(f => ({
                code: f.code,
                label: f.label,
                qty: f.per_unit ? +u : 1,
                amount: +f.amount * (f.per_unit ? +u : 1)
            }));
        }
        return {
            units: +u,
            lines,
            total: lines.reduce((a, l) => a + l.amount, 0)
        };
    }
    app.locals.bill = bill;
    app.get('/api/payment', auth, wrap(async (req, res) => {
        const [p] = await q('SELECT amount, method, status, reference, created_at FROM payments WHERE student_id = ? AND term = ?', [req.user.id, term()]);
        res.json({ bill: await bill(req.user.id), payment: p || null });
    }));
    // GCash/Maya here are SIMULATED checkouts (no real money). Cashier payments stay pending until staff confirm them.
    app.post('/api/payment', auth, wrap(async (req, res) => {
        if ((await stageFor(req.user.id)) !== 5) {
            return res.status(403).json({ error: 'Reserve your sections first. If you already paid, you are enrolled.' });
        }
        const { method, mobile } = req.body;
        if (method !== 'cashier') {
            return res.status(400).json({ error: 'Payments are made in cash at the Registrar Office.' });
        }
        if (method !== 'cashier' && !/^09\d{9}$/.test(mobile || '')) {
            return res.status(400).json({ error: 'Enter an 11-digit mobile number starting with 09.' });
        }
        const b = await bill(req.user.id, true);
        const paid = method !== 'cashier';
        const ref = {
            gcash: 'GC-',
            maya: 'MY-',
            cashier: 'PTC-'
        }[method] + crypto.randomBytes(4).toString('hex').toUpperCase();
        await db.query("DELETE FROM payments WHERE student_id = ? AND term = ? AND status = 'pending'", [req.user.id, term()]);
        const [ins] = await db.query('INSERT INTO payments (student_id, term, amount, method, status, reference, confirmed_at) VALUES (?,?,?,?,?,?,?)', [req.user.id, term(), b.total, method, paid ? 'paid' : 'pending', ref, paid ? new Date() : null]);
        if (app.locals.saveLines) {
            await app.locals.saveLines(ins.insertId, b.lines);
        } // remember which fees this payment covers
        if (paid) {
            notify(db, req.user.id, 'Payment received', `We received your ${method} payment of ${peso(b.total)} (ref ${ref}). You are officially enrolled. Log in to download your Certificate of Registration.`);
        }
        res.json({ reference: ref, paid });
    }));
    // ---- Cashier ----
    app.get('/api/staff/payments', auth, perm('payments'), wrap(async (_, res) => {
        const base = `SELECT p.id, p.reference, p.amount, p.method, p.created_at, u.full_name, pr.code program FROM payments p
                                                                                                                        JOIN users u ON u.id = p.student_id JOIN students st ON st.user_id = p.student_id JOIN programs pr ON pr.id = st.program_id`;
        const [t] = await q("SELECT COALESCE(SUM(amount), 0) total, COUNT(*) n FROM payments WHERE status = 'paid'");
        res.json({
            collected: +t.total,
            paid: t.n,
            pending: await q(base + " WHERE p.status = 'pending' AND p.method = 'cashier' ORDER BY p.created_at"),
            recent: await q(base + " WHERE p.status = 'paid' ORDER BY p.confirmed_at DESC LIMIT 10")
        });
    }));
    app.post('/api/staff/payments/:id/confirm', auth, perm('payments'), wrap(async (req, res) => {
        const [p] = await q("SELECT p.student_id, p.amount, p.reference, u.full_name FROM payments p JOIN users u ON u.id = p.student_id WHERE p.id = ? AND p.status = 'pending' AND p.method = 'cashier'", [req.params.id]);
        if (!p) {
            return res.status(409).json({ error: 'That payment is not waiting for the cashier.' });
        }
        await db.query("UPDATE payments SET status = 'paid', confirmed_by = ?, confirmed_at = NOW() WHERE id = ?", [req.user.id, req.params.id]);
        await log(req.user.id, 'confirmed payment', `${peso(p.amount)} from ${p.full_name} (${p.reference})`);
        notify(db, p.student_id, 'Enrollment approved', `Your cash payment of ${peso(p.amount)} (ref ${p.reference}) was confirmed. Your enrollment is approved and you are officially enrolled. Log in to PTC Fast-Enroll to see your schedule and download your Certificate of Registration.`);
        res.json({ ok: true });
    }));
};
