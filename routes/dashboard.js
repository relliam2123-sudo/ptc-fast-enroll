// =====================================================================
// Staff dashboard numbers, the visual overview, and everything about one student
// =====================================================================
module.exports = async function (app, db, { auth, wrap, perm, cached, term, stageFor }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);
    const any = require('../lib/access')(db);

    const ADMIN = perm('admin');
    const MANAGE = any('review', 'admin');
    // ---------- Counts shown on the staff tabs ----------
    app.get('/api/staff/counts', auth, wrap(async (req, res) => {
        if (req.user.role === 'student') {
            return res.status(403).json({ error: 'Staff only.' });
        }
        // Every staff browser asks for this every few seconds, so the answer is shared for 4 seconds.
        res.json(await cached('staff-counts', 4000, async () => {
            const fresh = await app.locals.freshSql();
            const [counts] = await q(`SELECT
      (SELECT COUNT(*) FROM documents d LEFT JOIN document_rules dr ON dr.type_code = d.type_code WHERE d.status = 'pending' AND ${fresh.sql}) AS review,
      (SELECT COUNT(*) FROM payments WHERE status = 'pending') AS payments,
      (SELECT COUNT(*) FROM verifications WHERE status = 'pending' AND id_file IS NOT NULL)
        + (SELECT COUNT(*) FROM receipts WHERE status = 'pending')
        + (SELECT COUNT(*) FROM account_requests WHERE status = 'open') AS verify`, fresh.params);
            return counts;
        }));
    }));
    // ---------- Everything about one student (for the registrar, Program Head and Super Admin) ----------
    app.get('/api/staff/students/:id/overview', auth, MANAGE, wrap(async (req, res) => {
        const id = +req.params.id;
        const [profile] = await q(`SELECT u.full_name, u.email, u.created_at, p.name AS program, st.student_type,
        COALESCE(ss.year_level, 1) AS year_level, COALESCE(ss.sem, 1) AS sem
      FROM users u JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id
      LEFT JOIN student_standing ss ON ss.user_id = u.id WHERE u.id = ?`, [id]);
        if (!profile) {
            return res.status(404).json({ error: 'Student not found.' });
        }
        const [contact] = await q('SELECT backup_email, backup_mobile FROM student_contacts WHERE user_id = ?', [id]);
        const subjects = await q(`SELECT sec.id, c.code, c.title, c.units, sec.code AS section
      FROM applications a JOIN enrollments en ON en.application_id = a.id JOIN sections sec ON sec.id = en.section_id
      JOIN courses c ON c.id = sec.course_id WHERE a.student_id = ? AND a.term = ? ORDER BY c.code`, [id, term()]);
        const meetings = subjects.length
            ? await q(`SELECT section_id, day, TIME_FORMAT(start_time, '%H:%i') AS ts, TIME_FORMAT(end_time, '%H:%i') AS te, room
          FROM meetings WHERE section_id IN (?) ORDER BY section_id, day`, [subjects.map((s) => s.id)])
            : [];
        const [payment] = await q('SELECT amount, method, status, reference, created_at FROM payments WHERE student_id = ? AND term = ?', [id, term()]);
        const [semester] = await q('SELECT label FROM terms WHERE code = ?', [term()]);
        const since = await app.locals.validSince();
        res.json({
            profile: { ...profile, ...(contact || {}) },
            semester: semester ? semester.label : term(),
            stage: await stageFor(id),
            payment: payment || null,
            subjects: subjects.map((s) => ({ ...s, meetings: meetings.filter((m) => m.section_id === s.id) })),
            documents: (await q(`SELECT d.id, dt.label, d.status, d.remarks, d.original_name, d.uploaded_at, COALESCE(dr.renew, 'once') AS renew
        FROM document_requirements r JOIN students st ON st.student_type = r.student_type AND st.user_id = ?
        JOIN document_types dt ON dt.code = r.type_code LEFT JOIN document_rules dr ON dr.type_code = dt.code
        LEFT JOIN documents d ON d.type_code = dt.code AND d.student_id = st.user_id ORDER BY r.pos`, [id]))
                .map((d) => (d.status && !app.locals.isFresh(d, since) ? { ...d, status: 'expired' } : d)),
            results: await q(`SELECT c.code, c.title, r.result, COALESCE(t.label, r.term) AS term
        FROM student_results r JOIN courses c ON c.id = r.course_id LEFT JOIN terms t ON t.code = r.term
        WHERE r.student_id = ? ORDER BY r.recorded_at DESC`, [id])
        });
    }));
    // ---------- Visual dashboard for the Program Head and Super Admin ----------
    app.get('/api/staff/analytics', auth, ADMIN, wrap(async (_, res) => res.json(await cached('analytics:' + term(), 15000, async () => {
        const t = term();
        const [totals] = await q(`SELECT
      (SELECT COUNT(*) FROM students) AS students,
      (SELECT COUNT(DISTINCT a.student_id) FROM applications a JOIN enrollments e ON e.application_id = a.id WHERE a.term = ?) AS reserved,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND term = ?) AS paid,
      (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'paid' AND term = ?) AS collected,
      (SELECT COUNT(*) FROM payments WHERE status = 'pending' AND term = ?) AS cash,
      (SELECT COUNT(*) FROM documents WHERE status = 'pending') AS docs_pending`, [t, t, t, t]);
        const byProgram = await q(`SELECT p.code AS program,
        COUNT(DISTINCT st.user_id) AS students, COUNT(DISTINCT a.student_id) AS reserved, COUNT(DISTINCT pay.student_id) AS paid
      FROM programs p LEFT JOIN students st ON st.program_id = p.id
      LEFT JOIN applications a ON a.student_id = st.user_id AND a.term = ?
        AND EXISTS (SELECT 1 FROM enrollments e WHERE e.application_id = a.id)
      LEFT JOIN payments pay ON pay.student_id = st.user_id AND pay.status = 'paid' AND pay.term = ?
      GROUP BY p.id, p.code ORDER BY p.code`, [t, t]);
        const byYear = await q(`SELECT COALESCE(ss.year_level, 1) AS year_level, COUNT(*) AS n
      FROM students st LEFT JOIN student_standing ss ON ss.user_id = st.user_id GROUP BY COALESCE(ss.year_level, 1) ORDER BY 1`);
        const byType = await q('SELECT student_type AS type, COUNT(*) AS n FROM students GROUP BY student_type');
        const docs = await q('SELECT status, COUNT(*) AS n FROM documents GROUP BY status');
        const seats = await q(`SELECT c.code AS course, SUM(s.capacity) AS capacity,
        SUM((SELECT COUNT(*) FROM enrollments en WHERE en.section_id = s.id)) AS taken
      FROM sections s JOIN courses c ON c.id = s.course_id
      WHERE s.term = ? GROUP BY c.code ORDER BY c.code`, [t]);
        // The last 14 days: new accounts, uploaded documents, confirmed payments.
        const days = [];
        for (let i = 13; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            days.push(d.toLocaleDateString('en-CA'));
        }
        const perDay = async (sql) => {
            const rows = await q(sql);
            return days.map((d) => {
                const hit = rows.find((r) => new Date(r.d).toLocaleDateString('en-CA') === d);
                return hit ? hit.n : 0;
            });
        };
        return {
            term: t,
            totals,
            byProgram,
            byYear,
            byType,
            docs,
            seats,
            days,
            activity: {
                signups: await perDay(`SELECT DATE(created_at) AS d, COUNT(*) AS n FROM users WHERE role = 'student'
          AND created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) GROUP BY DATE(created_at)`),
                uploads: await perDay(`SELECT DATE(uploaded_at) AS d, COUNT(*) AS n FROM documents
          WHERE uploaded_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) GROUP BY DATE(uploaded_at)`),
                payments: await perDay(`SELECT DATE(confirmed_at) AS d, COUNT(*) AS n FROM payments WHERE status = 'paid'
          AND confirmed_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) GROUP BY DATE(confirmed_at)`)
            }
        };
    }))));
};
