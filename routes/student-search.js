// =====================================================================
// Find any student by name or email (Review tab search)
// =====================================================================
module.exports = async function (app, db, { auth, wrap, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    // Find any student by name or email, including those whose documents were already approved (Review tab search).
    app.get('/api/staff/students', auth, perm('review'), wrap(async (req, res) => {
        const like = `%${String(req.query.q || '').trim()}%`;
        const list = await q(`SELECT u.id, u.full_name, p.code program, st.student_type type, COALESCE(ss.year_level, 1) year_level, COALESCE(ss.sem, 1) sem
      FROM users u JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id LEFT JOIN student_standing ss ON ss.user_id = u.id
      WHERE u.full_name LIKE ? OR u.email LIKE ? ORDER BY u.full_name LIMIT 15`, [like, like]);
        const docs = list.length ? await q('SELECT d.id, d.student_id, dt.label, d.status, d.remarks FROM documents d JOIN document_types dt ON dt.code = d.type_code WHERE d.student_id IN (?) ORDER BY d.id', [list.map(s => s.id)]) : [];
        res.json(list.map(s => ({ ...s, docs: docs.filter(d => d.student_id === s.id) })));
    }));
};
