// =====================================================================
// Simple fee editor (amount only). The Requirements tab uses requirements.js for the full rules
// =====================================================================
const crypto = require('crypto');

module.exports = async function (app, db, { auth, wrap, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    // ---- Fee editor (Cashier, Program Head, Super Admin) ----
    const FEE = perm('fees');
    const feeBody = b => {
        const amount = Number(b.amount);
        const label = String(b.label || '').trim().slice(0, 60);
        return label && amount >= 0 && amount <= 1000000 ? { label, amount } : null;
    };
    app.get('/api/staff/fees', auth, FEE, wrap(async (_, res) => res.json(await q('SELECT code, label, amount, per_unit FROM fees ORDER BY per_unit DESC, label'))));
    app.put('/api/staff/fees/:code', auth, FEE, wrap(async (req, res) => {
        const f = feeBody(req.body);
        if (!f) {
            return res.status(400).json({ error: 'Enter a name and an amount of 0 or more.' });
        }
        const [e] = await q('SELECT code FROM fees WHERE code = ?', [req.params.code]);
        if (!e) {
            return res.status(404).json({ error: 'Fee not found.' });
        }
        await db.query('UPDATE fees SET label = ?, amount = ? WHERE code = ?', [f.label, f.amount, req.params.code]);
        await log(req.user.id, 'edited fee', `${f.label} is now PHP ${f.amount.toFixed(2)}`);
        res.json({ ok: true });
    }));
    app.post('/api/staff/fees', auth, FEE, wrap(async (req, res) => {
        const f = feeBody(req.body);
        if (!f) {
            return res.status(400).json({ error: 'Enter a name and an amount of 0 or more.' });
        }
        await db.query('INSERT INTO fees (code, label, amount, per_unit) VALUES (?,?,?,?)', ['f' + crypto.randomBytes(4).toString('hex'), f.label, f.amount, req.body.per_unit ? 1 : 0]);
        await log(req.user.id, 'added fee', `${f.label}, PHP ${f.amount.toFixed(2)}`);
        res.json({ ok: true });
    }));
    app.delete('/api/staff/fees/:code', auth, FEE, wrap(async (req, res) => {
        if (req.params.code === 'tuition') {
            return res.status(409).json({ error: 'Tuition cannot be removed.' });
        }
        const [e] = await q('SELECT label FROM fees WHERE code = ?', [req.params.code]);
        if (!e) {
            return res.status(404).json({ error: 'Fee not found.' });
        }
        await db.query('DELETE FROM fees WHERE code = ?', [req.params.code]);
        await log(req.user.id, 'removed fee', e.label);
        res.json({ ok: true });
    }));
};
