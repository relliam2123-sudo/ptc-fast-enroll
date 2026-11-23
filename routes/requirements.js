// =====================================================================
// Documents and fees: who must submit or pay, how often, and the renewal check
// =====================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const STUDENT_TYPES = ['new', 'transferee', 'returnee', 'irregular', 'regular'];
const RENEW = ['once', 'semester', 'year'];
const FREQUENCY = ['semester', 'year', 'once'];
const UPLOADS = path.join(__dirname, '..', 'uploads');

module.exports = async function (app, db, { auth, wrap, term }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);
    const any = require('../lib/access')(db);

    // SQL piece that keeps only documents that are still valid (use it with a documents "d" and a document_rules "dr").
    app.locals.freshSql = async () => {
        const since = await app.locals.validSince();
        const epoch = new Date(0);
        return {
            sql: "(COALESCE(dr.renew, 'once') = 'once' OR (dr.renew = 'semester' AND d.uploaded_at >= ?) OR (dr.renew = 'year' AND d.uploaded_at >= ?))",
            params: [since.semester || epoch, since.year || epoch],
        };
    };
    // The fees one student owes now, using each fee's frequency and who pays it.
    app.locals.feeLines = async (id, units) => {
        const [st] = await q('SELECT student_type FROM students WHERE user_id = ?', [id]);
        const fees = await q(`
      SELECT f.code, f.label, f.amount, f.per_unit,
             COALESCE(r.frequency, 'semester') AS frequency, COALESCE(r.types, 'all') AS types
      FROM fees f LEFT JOIN fee_rules r ON r.fee_code = f.code
      ORDER BY f.per_unit DESC, f.label`);
        const paid = await q(`SELECT pl.fee_code, p.term FROM payment_lines pl JOIN payments p ON p.id = pl.payment_id
       WHERE p.student_id = ? AND p.status = 'paid'`, [id]);
        const year = term().split('-')[0];
        return fees
            .filter((f) => {
            if (f.types !== 'all' && st && !f.types.split(',').includes(st.student_type)) {
                return false;
            }
            if (f.frequency === 'once') {
                return !paid.some((x) => x.fee_code === f.code);
            }
            if (f.frequency === 'year') {
                return !paid.some((x) => x.fee_code === f.code && x.term.split('-')[0] === year);
            }
            return true;
        })
            .map((f) => ({
            code: f.code,
            label: f.label,
            qty: f.per_unit ? units : 1,
            amount: +f.amount * (f.per_unit ? units : 1)
        }));
    };
    app.locals.saveLines = async (paymentId, lines) => {
        if (!lines.length) {
            return;
        }
        await db.query('INSERT IGNORE INTO payment_lines (payment_id, fee_code, amount) VALUES ?', [
            lines.map((l) => [paymentId, l.code, l.amount]),
        ]);
    };
    // ---------- Documents students must submit (registrar) ----------
    const REQUIREMENTS = any('review', 'admin');
    const saveRequirements = async (code, types) => {
        const old = await q('SELECT student_type, pos FROM document_requirements WHERE type_code = ?', [code]);
        await db.query('DELETE FROM document_requirements WHERE type_code = ?', [code]);
        const wanted = [...new Set((types || []).filter((t) => STUDENT_TYPES.includes(t)))];
        for (const t of wanted) {
            const before = old.find((o) => o.student_type === t);
            await db.query('INSERT INTO document_requirements (student_type, type_code, pos) VALUES (?,?,?)', [t, code, before ? before.pos : 50]);
        }
    };
    app.get('/api/staff/doc-types', auth, REQUIREMENTS, wrap(async (_, res) => {
        const types = await q(`SELECT dt.code, dt.label, COALESCE(dr.renew, 'once') AS renew
      FROM document_types dt LEFT JOIN document_rules dr ON dr.type_code = dt.code ORDER BY dt.label`);
        const required = await q('SELECT student_type, type_code FROM document_requirements');
        res.json({
            studentTypes: STUDENT_TYPES,
            types: types.map((t) => ({
                ...t,
                required_for: required.filter((r) => r.type_code === t.code).map((r) => r.student_type),
            })),
        });
    }));
    const docTypeBody = (b) => {
        const label = String(b.label || '').trim().slice(0, 60);
        const renew = RENEW.includes(b.renew) ? b.renew : 'once';
        return label.length >= 2 ? {
            label,
            renew,
            types: b.types
        } : null;
    };
    app.post('/api/staff/doc-types', auth, REQUIREMENTS, wrap(async (req, res) => {
        const d = docTypeBody(req.body);
        if (!d) {
            return res.status(400).json({ error: 'Give the document a name.' });
        }
        const code = 'd' + crypto.randomBytes(3).toString('hex');
        await db.query('INSERT INTO document_types (code, label) VALUES (?,?)', [code, d.label]);
        await db.query('REPLACE INTO document_rules (type_code, renew) VALUES (?,?)', [code, d.renew]);
        await saveRequirements(code, d.types);
        await log(req.user.id, 'added document', d.label);
        res.json({ ok: true });
    }));
    app.put('/api/staff/doc-types/:code', auth, REQUIREMENTS, wrap(async (req, res) => {
        const d = docTypeBody(req.body);
        if (!d) {
            return res.status(400).json({ error: 'Give the document a name.' });
        }
        const [t] = await q('SELECT code FROM document_types WHERE code = ?', [req.params.code]);
        if (!t) {
            return res.status(404).json({ error: 'Document not found.' });
        }
        await db.query('UPDATE document_types SET label = ? WHERE code = ?', [d.label, t.code]);
        await db.query('REPLACE INTO document_rules (type_code, renew) VALUES (?,?)', [t.code, d.renew]);
        await saveRequirements(t.code, d.types);
        await log(req.user.id, 'edited document', d.label);
        res.json({ ok: true });
    }));
    app.delete('/api/staff/doc-types/:code', auth, REQUIREMENTS, wrap(async (req, res) => {
        const [t] = await q('SELECT code, label FROM document_types WHERE code = ?', [req.params.code]);
        if (!t) {
            return res.status(404).json({ error: 'Document not found.' });
        }
        const files = await q('SELECT stored_name FROM documents WHERE type_code = ?', [t.code]);
        await db.query('DELETE FROM documents WHERE type_code = ?', [t.code]);
        await db.query('DELETE FROM document_requirements WHERE type_code = ?', [t.code]);
        await db.query('DELETE FROM document_types WHERE code = ?', [t.code]);
        files.forEach((f) => fs.unlink(path.join(UPLOADS, f.stored_name), () => {
        }));
        await log(req.user.id, 'removed document', t.label);
        res.json({ ok: true });
    }));
    // ---------- Fees: amount, per unit, how often, and who pays (cashier) ----------
    const FEES = any('fees', 'admin');
    const feeBody = (b) => {
        const label = String(b.label || '').trim().slice(0, 60);
        const amount = Number(b.amount);
        const frequency = FREQUENCY.includes(b.frequency) ? b.frequency : 'semester';
        const picked = [...new Set((b.types || []).filter((t) => STUDENT_TYPES.includes(t)))];
        const types = !picked.length || picked.length === STUDENT_TYPES.length ? 'all' : picked.join(',');
        if (label.length < 2 || !(amount >= 0 && amount <= 1000000)) {
            return null;
        }
        return {
            label,
            amount,
            frequency,
            types,
            per_unit: b.per_unit ? 1 : 0
        };
    };
    app.get('/api/staff/fee-rules', auth, FEES, wrap(async (_, res) => {
        res.json({
            studentTypes: STUDENT_TYPES,
            fees: await q(`SELECT f.code, f.label, f.amount, f.per_unit,
          COALESCE(r.frequency, 'semester') AS frequency, COALESCE(r.types, 'all') AS types
        FROM fees f LEFT JOIN fee_rules r ON r.fee_code = f.code ORDER BY f.per_unit DESC, f.label`),
        });
    }));
    app.post('/api/staff/fee-rules', auth, FEES, wrap(async (req, res) => {
        const f = feeBody(req.body);
        if (!f) {
            return res.status(400).json({ error: 'Enter a name and an amount of 0 or more.' });
        }
        const code = 'f' + crypto.randomBytes(4).toString('hex');
        await db.query('INSERT INTO fees (code, label, amount, per_unit) VALUES (?,?,?,?)', [code, f.label, f.amount, f.per_unit]);
        await db.query('REPLACE INTO fee_rules (fee_code, frequency, types) VALUES (?,?,?)', [code, f.frequency, f.types]);
        await log(req.user.id, 'added fee', f.label + ', PHP ' + f.amount.toFixed(2));
        res.json({ ok: true });
    }));
    app.put('/api/staff/fee-rules/:code', auth, FEES, wrap(async (req, res) => {
        const f = feeBody(req.body);
        if (!f) {
            return res.status(400).json({ error: 'Enter a name and an amount of 0 or more.' });
        }
        const [row] = await q('SELECT code, per_unit FROM fees WHERE code = ?', [req.params.code]);
        if (!row) {
            return res.status(404).json({ error: 'Fee not found.' });
        }
        // Tuition always stays "per unit".
        const perUnit = row.code === 'tuition' ? 1 : f.per_unit;
        await db.query('UPDATE fees SET label = ?, amount = ?, per_unit = ? WHERE code = ?', [f.label, f.amount, perUnit, row.code]);
        await db.query('REPLACE INTO fee_rules (fee_code, frequency, types) VALUES (?,?,?)', [row.code, f.frequency, f.types]);
        await log(req.user.id, 'edited fee', f.label + ' is now PHP ' + f.amount.toFixed(2));
        res.json({ ok: true });
    }));
    app.delete('/api/staff/fee-rules/:code', auth, FEES, wrap(async (req, res) => {
        if (req.params.code === 'tuition') {
            return res.status(409).json({ error: 'Tuition cannot be removed.' });
        }
        const [f] = await q('SELECT label FROM fees WHERE code = ?', [req.params.code]);
        if (!f) {
            return res.status(404).json({ error: 'Fee not found.' });
        }
        await db.query('DELETE FROM fees WHERE code = ?', [req.params.code]); // its rule goes with it; past payments keep their lines
        await log(req.user.id, 'removed fee', f.label);
        res.json({ ok: true });
    }));
};
