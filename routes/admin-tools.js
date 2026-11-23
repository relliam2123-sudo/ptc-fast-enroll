// =====================================================================
// Admin tools: find students, reset or delete accounts, reset all data
// =====================================================================
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'uploads');

module.exports = async function (app, db, { auth, wrap, cache, term, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    // ---- Admin tools: delete accounts, reset data ----
    const ADM = perm('admin');
    async function wipe(ids, removeAccounts) {
        if (!ids.length) {
            return;
        }
        const c = await db.getConnection();
        try {
            await c.beginTransaction();
            const [files] = await c.query('SELECT stored_name FROM documents WHERE student_id IN (?) UNION ALL SELECT stored_name FROM receipts WHERE student_id IN (?)', [ids, ids]);
            if (removeAccounts) {
                const [proofs] = await c.query('SELECT id_file AS stored_name FROM verifications WHERE user_id IN (?) AND id_file IS NOT NULL', [ids]);
                files.push(...proofs);
            }
            await c.query('DELETE FROM receipts WHERE student_id IN (?)', [ids]);
            await c.query('DELETE FROM payments WHERE student_id IN (?)', [ids]);
            await c.query('DELETE en FROM enrollments en JOIN applications a ON a.id = en.application_id WHERE a.student_id IN (?)', [ids]);
            await c.query('DELETE FROM applications WHERE student_id IN (?)', [ids]);
            await c.query('DELETE FROM documents WHERE student_id IN (?)', [ids]);
            if (removeAccounts) {
                await c.query('DELETE FROM completed_courses WHERE student_id IN (?)', [ids]);
                await c.query('DELETE FROM students WHERE user_id IN (?)', [ids]);
                await c.query('DELETE FROM users WHERE id IN (?)', [ids]);
            }
            await c.commit();
            cache.clear();
            files.forEach(f => fs.unlink(path.join(DIR, f.stored_name), () => {
            }));
        } catch (e) {
            await c.rollback();
            throw e;
        } finally {
            c.release();
        }
    }
    app.locals.wipe = wipe;
    const student = async (id) => (await q('SELECT u.id, u.full_name FROM users u JOIN students st ON st.user_id = u.id WHERE u.id = ?', [id]))[0];
    // Student accounts, with filters: text, course (program), year level, a section of the open semester, student type.
    app.get('/api/staff/users', auth, ADM, wrap(async (req, res) => {
        const like = `%${String(req.query.q || '').trim()}%`;
        const where = ['(u.full_name LIKE ? OR u.email LIKE ?)'];
        const params = [like, like];
        if (+req.query.program_id) {
            where.push('st.program_id = ?');
            params.push(+req.query.program_id);
        }
        if (+req.query.year) {
            where.push('COALESCE(ss.year_level, 1) = ?');
            params.push(+req.query.year);
        }
        if (req.query.type) {
            where.push('st.student_type = ?');
            params.push(String(req.query.type));
        }
        if (+req.query.section_id) {
            where.push('EXISTS (SELECT 1 FROM applications a JOIN enrollments en ON en.application_id = a.id WHERE a.student_id = u.id AND a.term = ? AND en.section_id = ?)');
            params.push(term(), +req.query.section_id);
        }
        res.json(await q(`SELECT u.id, u.full_name, u.email, p.code program, st.student_type type, COALESCE(ss.year_level, 1) year_level, COALESCE(ss.sem, 1) sem
            FROM users u JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id LEFT JOIN student_standing ss ON ss.user_id = u.id
            WHERE ${where.join(' AND ')} ORDER BY u.full_name LIMIT 100`, params));
    }));
    app.delete('/api/staff/users/:id', auth, ADM, wrap(async (req, res) => {
        const s = await student(req.params.id);
        if (!s) {
            return res.status(404).json({ error: 'Student account not found.' });
        }
        await wipe([s.id], true);
        await log(req.user.id, 'deleted account', s.full_name);
        res.json({ ok: true });
    }));
    app.post('/api/staff/users/:id/reset', auth, ADM, wrap(async (req, res) => {
        const s = await student(req.params.id);
        if (!s) {
            return res.status(404).json({ error: 'Student account not found.' });
        }
        await wipe([s.id], false);
        await log(req.user.id, 'reset student', s.full_name);
        res.json({ ok: true });
    }));
    app.post('/api/staff/reset', auth, ADM, wrap(async (req, res) => {
        const { scope, confirm } = req.body;
        if (confirm !== 'RESET' || !['enrollments', 'all'].includes(scope)) {
            return res.status(400).json({ error: 'Type RESET to confirm.' });
        }
        const ids = (await q('SELECT user_id FROM students')).map(r => r.user_id);
        await wipe(ids, scope === 'all');
        await log(req.user.id, 'reset data', scope === 'all' ? 'deleted every student account' : 'cleared all enrollments, documents and payments');
        res.json({ students: ids.length });
    }));
};
