// =====================================================================
// A tiny request browsers use to check whether anything changed
// =====================================================================
const crypto = require('crypto');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

module.exports = async function (app, db, { auth, wrap, term, stageFor }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const student = (req, res, next) => req.user.role === 'student' ? next() : res.status(403).json({ error: 'Students only.' });
    // =================================================================
    // 6. Pulse: one small answer that changes whenever something about the student changed
    // =================================================================
    app.locals.pulse = async (id) => {
        const docs = await q('SELECT type_code, status FROM documents WHERE student_id = ? ORDER BY type_code', [id]);
        const sections = await q('SELECT en.section_id FROM applications a JOIN enrollments en ON en.application_id = a.id WHERE a.student_id = ? AND a.term = ? ORDER BY en.section_id', [id, term()]);
        const [pay] = await q('SELECT status FROM payments WHERE student_id = ? AND term = ?', [id, term()]);
        const [receipt] = await q('SELECT status FROM receipts WHERE student_id = ? AND term = ?', [id, term()]);
        const ver = await app.locals.verificationInfo(id);
        const open = app.locals.windowState ? (await app.locals.windowState()).open : true;
        const parts = [
            await stageFor(id),
            docs.map((d) => d.type_code + ':' + d.status).join(','),
            sections.map((s) => s.section_id).join(','),
            pay ? pay.status : '-',
            receipt ? receipt.status : '-',
            ver ? ver.status + ver.has_id : '-',
            open ? 'open' : 'closed',
        ];
        return sha(parts.join('|')).slice(0, 16);
    };
    app.get('/api/pulse', auth, student, wrap(async (req, res) => {
        res.json({ sig: await app.locals.pulse(req.user.id) });
    }));
};
