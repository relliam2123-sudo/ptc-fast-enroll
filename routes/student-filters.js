// =====================================================================
// Choices for the student accounts filter
// =====================================================================
module.exports = async function (app, db, { auth, wrap, perm, term }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const ADMIN = perm('admin');
    // =================================================================
    // 2. Filters for the student accounts list
    // =================================================================
    app.get('/api/staff/users/filters', auth, ADMIN, wrap(async (_, res) => {
        res.json({
            programs: await q('SELECT id, code, years FROM programs ORDER BY code'),
            sections: await q(`SELECT s.id, c.code course, s.code FROM sections s JOIN courses c ON c.id = s.course_id
         WHERE s.term = ? ORDER BY c.code, s.code`, [term()]),
        });
    }));
};
