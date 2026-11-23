// =====================================================================
// Curriculum per course, pass or fail records, retakes, and moving a year level up
// =====================================================================
const fs = require('fs');
const path = require('path');

module.exports = async function (app, db, { auth, wrap, perm, cache, term }) {

    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'curriculum.sql'), 'utf8'));
    const q = (sql, p) => db.query(sql, p).then(r => r[0]);
    const log = (uid, action, detail) => db.query('INSERT INTO audit_log (user_id, action, detail) VALUES (?,?,?)', [uid, action, String(detail).slice(0, 200)]);
    const student = (req, res, next) => req.user.role === 'student' ? next() : res.status(403).json({ error: 'Students only.' });
    const REC = perm('review');
    const ADM = perm('admin');
    // Sample curriculum on the very first run only. The Program Head edits it in the Curriculum tab.
    if (!(await q('SELECT COUNT(*) n FROM curriculum'))[0].n) {
        await db.query("INSERT IGNORE INTO curriculum (program_id, course_id, year_level, sem) SELECT p.id, c.id, 1, 1 FROM programs p JOIN courses c WHERE c.code IN ('IT101','MATH101','ENG101','PE101','NSTP1','HIST101')");
        await db.query("INSERT IGNORE INTO curriculum (program_id, course_id, year_level, sem) SELECT p.id, c.id, 1, 2 FROM programs p JOIN courses c WHERE p.code = 'BSIT' AND c.code IN ('IT102','IT103')");
    }
    // Subjects a student failed and has not passed since. These must be retaken before moving up.
    async function failedMap(ids) {
        const m = new Map();
        if (!ids.length) {
            return m;
        }
        const rows = await q(`SELECT DISTINCT r.student_id, c.id course_id, c.code, c.title FROM student_results r JOIN courses c ON c.id = r.course_id
      WHERE r.student_id IN (?) AND r.result = 'failed'
      AND NOT EXISTS (SELECT 1 FROM student_results p WHERE p.student_id = r.student_id AND p.course_id = r.course_id AND p.result = 'passed')
      AND NOT EXISTS (SELECT 1 FROM completed_courses cc WHERE cc.student_id = r.student_id AND cc.course_id = r.course_id)`, [ids]);
        rows.forEach(r => {
            if (!m.has(r.student_id)) {
                m.set(r.student_id, []);
            }
            m.get(r.student_id).push(r);
        });
        return m;
    }
    app.locals.studentFlags = async (id) => {
        const f = (await failedMap([id])).get(id) || [];
        const [st] = await q('SELECT student_type FROM students WHERE user_id = ?', [id]);
        return { retakes: f.map(x => ({ code: x.code, title: x.title })), irregular: f.length > 0 || (!!st && st.student_type === 'irregular') };
    };
    // course id -> 'regular' | 'advance' | 'retake' | 'any'. Regular load comes from the program curriculum for the student's year and semester.
    app.locals.eligible = async (id) => {
        const m = new Map();
        const all = (await q('SELECT id FROM courses')).map(c => c.id);
        const [st] = await q('SELECT st.program_id, st.student_type, COALESCE(ss.year_level, 1) yl, COALESCE(ss.sem, 1) sm FROM students st LEFT JOIN student_standing ss ON ss.user_id = st.user_id WHERE st.user_id = ?', [id]);
        if (!st) {
            all.forEach(c => m.set(c, 'any'));
            return m;
        }
        const passed = new Set([...(await q("SELECT course_id FROM student_results WHERE student_id = ? AND result = 'passed'", [id])), ...(await q('SELECT course_id FROM completed_courses WHERE student_id = ?', [id]))].map(r => r.course_id));
        const failed = (await failedMap([id])).get(id) || [];
        const rows = await q('SELECT course_id, year_level, sem FROM curriculum WHERE program_id = ?', [st.program_id]);
        if (!rows.length) {
            all.forEach(c => {
                if (!passed.has(c)) {
                    m.set(c, 'any');
                }
            });
            return m;
        }
        const irregular = st.student_type === 'irregular' || failed.length > 0;
        rows.forEach(r => {
            if (passed.has(r.course_id)) {
                return;
            }
            if (r.year_level === st.yl && r.sem === st.sm) {
                m.set(r.course_id, 'regular');
            } else if (irregular && r.year_level === st.yl + 1 && r.sem === st.sm && !m.has(r.course_id)) {
                m.set(r.course_id, 'advance');
            }
        });
        failed.forEach(f => m.set(f.course_id, 'retake'));
        return m;
    };
    app.get('/api/my-results', auth, student, wrap(async (req, res) => res.json(await q(`SELECT c.code, c.title, r.result, COALESCE(t.label, r.term) term
    FROM student_results r JOIN courses c ON c.id = r.course_id LEFT JOIN terms t ON t.code = r.term WHERE r.student_id = ? ORDER BY r.recorded_at DESC`, [req.user.id]))));
    // ---- Curriculum (Program Head, Super Admin) ----
    app.get('/api/staff/curriculum', auth, ADM, wrap(async (req, res) => {
        const programs = await q('SELECT id, code, name, years, level FROM programs ORDER BY code');
        const pid = +req.query.program_id || (programs[0] && programs[0].id);
        res.json({
            programs,
            program_id: pid,
            courses: await q('SELECT id, code, title, units FROM courses ORDER BY code'),
            rows: await q('SELECT cu.course_id, cu.year_level, cu.sem, c.code, c.title, c.units FROM curriculum cu JOIN courses c ON c.id = cu.course_id WHERE cu.program_id = ? ORDER BY cu.year_level, cu.sem, c.code', [pid])
        });
    }));
    app.post('/api/staff/curriculum', auth, ADM, wrap(async (req, res) => {
        const { program_id, course_id } = req.body;
        const y = +req.body.year_level;
        const s = +req.body.sem;
        if (!(y >= 1 && y <= 5 && s >= 1 && s <= 3)) {
            return res.status(400).json({ error: 'Choose a year level and semester.' });
        }
        const [p] = await q('SELECT code, years FROM programs WHERE id = ?', [program_id]);
        const [c] = await q('SELECT code FROM courses WHERE id = ?', [course_id]);
        if (!p || !c) {
            return res.status(404).json({ error: 'Program or subject not found.' });
        }
        if (y > p.years) {
            return res.status(400).json({ error: `${p.code} has only ${p.years} year${p.years === 1 ? '' : 's'}.` });
        }
        await db.query('REPLACE INTO curriculum (program_id, course_id, year_level, sem) VALUES (?,?,?,?)', [program_id, course_id, y, s]);
        cache.clear();
        await log(req.user.id, 'edited curriculum', `${p.code}: ${c.code} to year ${y}, sem ${s}`);
        res.json({ ok: true });
    }));
    app.delete('/api/staff/curriculum', auth, ADM, wrap(async (req, res) => {
        const { program_id, course_id } = req.body;
        await db.query('DELETE FROM curriculum WHERE program_id = ? AND course_id = ?', [program_id, course_id]);
        cache.clear();
        await log(req.user.id, 'edited curriculum', `removed subject ${course_id} from program ${program_id}`);
        res.json({ ok: true });
    }));
    // ---- Records: the registrar records Passed or Failed. The system cannot know a grade unless it is recorded here. ----
    const syncCompleted = async (sid, cid) => {
        if ((await q("SELECT 1 FROM student_results WHERE student_id = ? AND course_id = ? AND result = 'passed' LIMIT 1", [sid, cid])).length) {
            await db.query('INSERT IGNORE INTO completed_courses (student_id, course_id) VALUES (?,?)', [sid, cid]);
        } else {
            await db.query('DELETE FROM completed_courses WHERE student_id = ? AND course_id = ?', [sid, cid]);
        }
    };
    app.get('/api/staff/records/sections', auth, REC, wrap(async (_, res) => res.json(await q(`SELECT s.id, s.code, c.code course, c.title, COUNT(en.section_id) taken
    FROM sections s JOIN courses c ON c.id = s.course_id LEFT JOIN enrollments en ON en.section_id = s.id WHERE s.term = ? GROUP BY s.id, s.code, c.code, c.title ORDER BY c.code, s.code`, [term()]))));
    app.get('/api/staff/records/section/:id', auth, REC, wrap(async (req, res) => {
        const [s] = await q('SELECT course_id FROM sections WHERE id = ?', [req.params.id]);
        if (!s) {
            return res.status(404).json({ error: 'Section not found.' });
        }
        res.json({ course_id: s.course_id, students: await q(`SELECT u.id, u.full_name, p.code program,
        (SELECT r.result FROM student_results r WHERE r.student_id = u.id AND r.course_id = ? AND r.term = ?) result
      FROM enrollments en JOIN applications a ON a.id = en.application_id JOIN users u ON u.id = a.student_id JOIN students st ON st.user_id = u.id
      JOIN programs p ON p.id = st.program_id WHERE en.section_id = ? ORDER BY u.full_name`, [s.course_id, term(), req.params.id]) });
    }));
    app.put('/api/staff/results', auth, REC, wrap(async (req, res) => {
        const sid = +req.body.student_id;
        const cid = +req.body.course_id;
        const tm = String(req.body.term || term());
        const r = req.body.result;
        const [u] = await q('SELECT u.full_name FROM users u JOIN students st ON st.user_id = u.id WHERE u.id = ?', [sid]);
        const [c] = await q('SELECT code FROM courses WHERE id = ?', [cid]);
        if (!u || !c) {
            return res.status(404).json({ error: 'Student or subject not found.' });
        }
        if (r === '') {
            await db.query('DELETE FROM student_results WHERE student_id = ? AND course_id = ? AND term = ?', [sid, cid, tm]);
        } else if (['passed', 'failed'].includes(r)) {
            await db.query('INSERT INTO student_results (student_id, course_id, term, result, recorded_by) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE result = VALUES(result), recorded_by = VALUES(recorded_by), recorded_at = NOW()', [sid, cid, tm, r, req.user.id]);
        } else {
            return res.status(400).json({ error: 'Result must be passed or failed.' });
        }
        await syncCompleted(sid, cid);
        cache.clear();
        await log(req.user.id, 'recorded result', `${u.full_name}: ${c.code} ${r || 'cleared'}`);
        res.json({ ok: true });
    }));
    app.get('/api/staff/students/:id/record', auth, REC, wrap(async (req, res) => {
        const [s] = await q(`SELECT u.id, u.full_name, u.email, p.code program, p.years, st.student_type type, COALESCE(ss.year_level, 1) year_level, COALESCE(ss.sem, 1) sem
      FROM users u JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id LEFT JOIN student_standing ss ON ss.user_id = u.id WHERE u.id = ?`, [req.params.id]);
        if (!s) {
            return res.status(404).json({ error: 'Student not found.' });
        }
        res.json({
            student: s,
            courses: await q('SELECT id, code, title FROM courses ORDER BY code'),
            terms: await q('SELECT code, label FROM terms ORDER BY code'),
            results: await q('SELECT r.course_id, c.code, c.title, r.term, COALESCE(t.label, r.term) term_label, r.result FROM student_results r JOIN courses c ON c.id = r.course_id LEFT JOIN terms t ON t.code = r.term WHERE r.student_id = ? ORDER BY r.recorded_at DESC', [req.params.id]),
            retakes: (await failedMap([+req.params.id])).get(+req.params.id) || []
        });
    }));
    app.put('/api/staff/students/:id/standing', auth, REC, wrap(async (req, res) => {
        const y = +req.body.year_level;
        const s = +req.body.sem;
        if (!(y >= 1 && y <= 5 && s >= 1 && s <= 3)) {
            return res.status(400).json({ error: 'Choose a year level and semester.' });
        }
        const [u] = await q('SELECT u.full_name, p.years FROM users u JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id WHERE u.id = ?', [req.params.id]);
        if (!u) {
            return res.status(404).json({ error: 'Student not found.' });
        }
        if (y > u.years) {
            return res.status(400).json({ error: `This student's course has only ${u.years} year${u.years === 1 ? '' : 's'}.` });
        }
        await db.query('REPLACE INTO student_standing (user_id, year_level, sem) VALUES (?,?,?)', [req.params.id, y, s]);
        cache.clear();
        await log(req.user.id, 'set standing', `${u.full_name}: year ${y}, sem ${s}`);
        res.json({ ok: true });
    }));
    // ---- Promotion: move a whole year level up at once. Students with a failed or ungraded subject are skipped. ----
    async function evaluate(pid, year) {
        const list = await q(`SELECT st.user_id id, u.full_name name, st.student_type type, COALESCE(ss.sem, 1) sem FROM students st JOIN users u ON u.id = st.user_id
      LEFT JOIN student_standing ss ON ss.user_id = st.user_id JOIN programs pr ON pr.id = st.program_id
      WHERE COALESCE(ss.year_level, 1) = ? AND pr.years > ? AND (? = 0 OR st.program_id = ?) ORDER BY u.full_name`, [year, year, pid, pid]); // students in the last year of their course graduate instead
        const ids = list.map(s => s.id);
        const fm = await failedMap(ids);
        const ung = ids.length ? await q(`SELECT a.student_id, c.code FROM applications a JOIN enrollments en ON en.application_id = a.id JOIN sections sec ON sec.id = en.section_id JOIN courses c ON c.id = sec.course_id
      WHERE a.term = ? AND a.student_id IN (?) AND NOT EXISTS (SELECT 1 FROM student_results r WHERE r.student_id = a.student_id AND r.course_id = c.id AND r.term = a.term)`, [term(), ids]) : [];
        const promote = [];
        const skip = [];
        for (const s of list) {
            const f = (fm.get(s.id) || []).map(x => x.code);
            const u = ung.filter(x => x.student_id === s.id).map(x => x.code);
            if (f.length) {
                skip.push({ ...s, reason: 'Failed: ' + f.join(', ') });
            } else if (u.length) {
                skip.push({ ...s, reason: 'Not graded yet: ' + u.join(', ') });
            } else {
                promote.push(s);
            }
        }
        return { promote, skip };
    }
    const promo = (req, res) => {
        const y = +req.body.year_level;
        if (!(y >= 1 && y <= 4)) {
            res.status(400).json({ error: 'Choose a year level. Students in the last year of their course graduate instead of moving up.' });
            return null;
        }
        return { pid: +req.body.program_id || 0, y };
    };
    app.post('/api/staff/promotion/preview', auth, REC, wrap(async (req, res) => {
        const p = promo(req, res);
        if (p) {
            res.json(await evaluate(p.pid, p.y));
        }
    }));
    app.post('/api/staff/promotion/apply', auth, REC, wrap(async (req, res) => {
        const p = promo(req, res);
        if (!p) {
            return;
        }
        const { promote, skip } = await evaluate(p.pid, p.y);
        for (const s of promote) {
            await db.query('INSERT INTO student_standing (user_id, year_level, sem) VALUES (?,?,?) ON DUPLICATE KEY UPDATE year_level = VALUES(year_level)', [s.id, p.y + 1, s.sem]);
        }
        if (promote.length) {
            await db.query("UPDATE students SET student_type = 'regular' WHERE user_id IN (?) AND student_type IN ('new','transferee','returnee','continuing')", [promote.map(s => s.id)]);
        }
        cache.clear();
        await log(req.user.id, 'promoted students', `year ${p.y} to ${p.y + 1}: ${promote.length} moved, ${skip.length} skipped`);
        res.json({ moved: promote.length, skipped: skip.length });
    }));
};
