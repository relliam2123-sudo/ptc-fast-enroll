// =====================================================================
// Courses (programs like BSIT) with their own length in years
// =====================================================================
const LEVELS = ['certificate', 'diploma', 'technologist', 'bachelor'];

module.exports = async function (app, db, { auth, wrap, perm, cache }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const ADMIN = perm('admin');
    // ---------- Start-up: program length columns and indexes ----------
    const hasColumn = async (table, column) => (await q('SHOW COLUMNS FROM ?? LIKE ?', [table, column])).length > 0;
    if (!(await hasColumn('programs', 'years'))) {
        await db.query("ALTER TABLE programs ADD COLUMN years TINYINT NOT NULL DEFAULT 4, ADD COLUMN level VARCHAR(20) NOT NULL DEFAULT 'bachelor'");
    }
    // =================================================================
    // 1. Programs
    // =================================================================
    const programBody = (b) => {
        const code = String(b.code || '').trim().toUpperCase();
        const name = String(b.name || '').trim().slice(0, 100);
        const years = +b.years;
        const level = String(b.level || 'bachelor');
        if (name.length < 3 || !(years >= 1 && years <= 5) || !LEVELS.includes(level)) {
            return null;
        }
        return {
            code,
            name,
            years,
            level
        };
    };
    app.post('/api/staff/programs', auth, ADMIN, wrap(async (req, res) => {
        const p = programBody(req.body);
        if (!p || !/^[A-Z0-9-]{2,12}$/.test(p.code)) {
            return res.status(400).json({ error: 'Enter a short code (letters and numbers), a name, the level and 1 to 5 years.' });
        }
        try {
            await db.query('INSERT INTO programs (code, name, years, level) VALUES (?,?,?,?)', [p.code, p.name, p.years, p.level]);
        } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'That course code already exists.' });
            }
            throw e;
        }
        const [row] = await q('SELECT id FROM programs WHERE code = ?', [p.code]);
        cache.clear();
        await log(req.user.id, 'added program', `${p.code}, ${p.years} year${p.years === 1 ? '' : 's'}`);
        res.json({ ok: true, id: row.id });
    }));
    app.put('/api/staff/programs/:id', auth, ADMIN, wrap(async (req, res) => {
        const [current] = await q('SELECT id, code, years FROM programs WHERE id = ?', [req.params.id]);
        if (!current) {
            return res.status(404).json({ error: 'Course not found.' });
        }
        const p = programBody({ ...req.body, code: current.code });
        if (!p) {
            return res.status(400).json({ error: 'Enter a name, the level and 1 to 5 years.' });
        }
        if (p.years < current.years) {
            const [students] = await q(`SELECT COUNT(*) n FROM students st LEFT JOIN student_standing ss ON ss.user_id = st.user_id
         WHERE st.program_id = ? AND COALESCE(ss.year_level, 1) > ?`, [current.id, p.years]);
            const [rows] = await q('SELECT COUNT(*) n FROM curriculum WHERE program_id = ? AND year_level > ?', [current.id, p.years]);
            if (students.n || rows.n) {
                return res.status(409).json({
                    error: `${students.n} student(s) are above year ${p.years} and ${rows.n} subject(s) are placed after year ${p.years}. Move them first.`,
                });
            }
        }
        await db.query('UPDATE programs SET name = ?, years = ?, level = ? WHERE id = ?', [p.name, p.years, p.level, current.id]);
        cache.clear();
        await log(req.user.id, 'edited program', `${current.code}, ${p.years} year${p.years === 1 ? '' : 's'}`);
        res.json({ ok: true });
    }));
    app.delete('/api/staff/programs/:id', auth, ADMIN, wrap(async (req, res) => {
        const [p] = await q('SELECT id, code FROM programs WHERE id = ?', [req.params.id]);
        if (!p) {
            return res.status(404).json({ error: 'Course not found.' });
        }
        const [s] = await q('SELECT COUNT(*) n FROM students WHERE program_id = ?', [p.id]);
        if (s.n) {
            return res.status(409).json({ error: `${s.n} student(s) belong to ${p.code}. Move or delete them first.` });
        }
        await db.query('DELETE FROM curriculum WHERE program_id = ?', [p.id]);
        await db.query('DELETE FROM programs WHERE id = ?', [p.id]);
        cache.clear();
        await log(req.user.id, 'removed program', p.code);
        res.json({ ok: true });
    }));
    // Which subjects each program uses (so the subject list can be filtered by course).
    app.get('/api/staff/curriculum/usage', auth, ADMIN, wrap(async (_, res) => {
        res.json(await q('SELECT program_id, course_id FROM curriculum'));
    }));
};
