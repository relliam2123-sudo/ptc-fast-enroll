// =====================================================================
// Document uploads, the registrar review queue and the review dashboard numbers
// =====================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('../lib/hash');
const { notify } = require('../lib/mail');
const DIR = path.join(__dirname, '..', 'uploads');
const MAX = 5 * 1024 * 1024;
const OK = {
    'application/pdf': '.pdf',
    'image/jpeg': '.jpg',
    'image/png': '.png'
};

module.exports = async function (app, db, { auth, wrap, perm, term, stageFor }) {

    const staffOnly = perm('review');
    fs.mkdirSync(DIR, { recursive: true });
    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'documents.sql'), 'utf8'));
    const [[{ n }]] = await db.query("SELECT COUNT(*) n FROM users WHERE role <> 'student'");
    if (!n) { // demo staff logins, password: ptc12345
        const h = await bcrypt.hash('ptc12345', 10);
        await db.query(`INSERT INTO users (full_name, email, password_hash, role) VALUES
                                                                                      ('Registrar Demo','registrar@ptc.edu',?,'registrar'),('Cashier Demo','cashier@ptc.edu',?,'cashier'),
                                                                                      ('Program Head Demo','head@ptc.edu',?,'program_head'),('Admin Demo','admin@ptc.edu',?,'super_admin')`, [h, h, h, h]);
    }
    const q = (sql, p) => db.query(sql, p).then(r => r[0]);
    app.get('/api/documents', auth, wrap(async (req, res) => {
        const types = await q(`SELECT dt.code, dt.label, COALESCE(dr.renew, 'once') renew FROM document_types dt
            JOIN document_requirements r ON r.type_code = dt.code JOIN students st ON st.student_type = r.student_type
            LEFT JOIN document_rules dr ON dr.type_code = dt.code WHERE st.user_id = ? ORDER BY r.pos`, [req.user.id]);
        const mine = await q('SELECT type_code, original_name, status, remarks, uploaded_at FROM documents WHERE student_id = ?', [req.user.id]);
        const since = await app.locals.validSince();
        res.json(types.map(t => {
            const d = mine.find(x => x.type_code === t.code);
            if (!d) {
                return { code: t.code, label: t.label };
            }
            // A document from an earlier semester or school year must be sent again.
            if (!app.locals.isFresh({ ...d, renew: t.renew }, since)) {
                return {
                    code: t.code,
                    label: t.label,
                    status: 'expired'
                };
            }
            return {
                code: t.code,
                label: t.label,
                original_name: d.original_name,
                status: d.status,
                remarks: d.remarks
            };
        }));
    }));
    // The browser sends the raw file; we stream it to disk so memory stays flat even with many uploads at once.
    app.put('/api/documents/:code', auth, wrap(async (req, res) => {
        const ext = OK[req.headers['content-type']];
        const size = +req.headers['content-length'];
        const [t] = await q('SELECT dt.code FROM document_types dt JOIN document_requirements r ON r.type_code = dt.code JOIN students st ON st.student_type = r.student_type WHERE dt.code = ? AND st.user_id = ?', [req.params.code, req.user.id]);
        if (!t || !ext) {
            return res.status(400).json({ error: 'Upload a PDF, JPG or PNG file.' });
        }
        if (!size || size > MAX) {
            return res.status(413).json({ error: 'File must be 5 MB or smaller.' });
        }
        const [old] = await q(`SELECT d.status, d.stored_name, d.uploaded_at, COALESCE(dr.renew, 'once') renew FROM documents d
            LEFT JOIN document_rules dr ON dr.type_code = d.type_code WHERE d.student_id = ? AND d.type_code = ?`, [req.user.id, t.code]);
        if (old && old.status === 'approved' && app.locals.isFresh(old, await app.locals.validSince())) {
            return res.status(409).json({ error: 'This document is already approved.' });
        }
        const name = crypto.randomBytes(12).toString('hex') + ext;
        const out = fs.createWriteStream(path.join(DIR, name));
        let got = 0;
        req.on('data', c => {
            if ((got += c.length) > MAX) {
                req.destroy();
                out.destroy();
            }
        });
        req.pipe(out);
        out.on('error', () => res.status(500).json({ error: 'Upload failed.' }));
        out.on('finish', async () => {
            try {
                const orig = decodeURIComponent(req.headers['x-filename'] || 'document').slice(0, 150);
                await db.query(`INSERT INTO documents (student_id, type_code, original_name, stored_name) VALUES (?,?,?,?)
                    ON DUPLICATE KEY UPDATE original_name = VALUES(original_name), stored_name = VALUES(stored_name),
                    status = 'pending', remarks = NULL, reviewed_by = NULL, reviewed_at = NULL, uploaded_at = NOW()`, [req.user.id, t.code, orig, name]);
                if (old) {
                    fs.unlink(path.join(DIR, old.stored_name), () => {
                    });
                }
                res.json({ ok: true });
            } catch (e) {
                console.error(e);
                res.status(500).json({ error: 'Upload failed.' });
            }
        });
    }));
    app.get('/api/staff/overview', auth, staffOnly, wrap(async (_, res) => res.json({
        students: (await q('SELECT COUNT(*) n FROM students'))[0].n,
        docs: await q('SELECT status, COUNT(*) n FROM documents GROUP BY status'),
        seats: await q(`SELECT c.code course, s.code section, s.capacity, COUNT(en.section_id) taken FROM sections s
            JOIN courses c ON c.id = s.course_id LEFT JOIN enrollments en ON en.section_id = s.id
                        WHERE s.term = ? GROUP BY s.id, c.code, s.code, s.capacity ORDER BY c.code, s.code`, [term()]),
        byProgram: await q(`SELECT p.code program, COUNT(DISTINCT st.user_id) students, COUNT(DISTINCT a.student_id) reserved, COUNT(DISTINCT pay.student_id) paid
                            FROM programs p LEFT JOIN students st ON st.program_id = p.id
                                            LEFT JOIN applications a ON a.student_id = st.user_id AND a.term = ? AND EXISTS (SELECT 1 FROM enrollments e WHERE e.application_id = a.id)
                                            LEFT JOIN payments pay ON pay.student_id = st.user_id AND pay.status = 'paid' AND pay.term = ? GROUP BY p.id, p.code ORDER BY p.code`, [term(), term()]),
        byType: await q('SELECT student_type type, COUNT(*) n FROM students GROUP BY student_type'),
        audit: await q('SELECT a.action, a.detail, a.created_at, u.full_name FROM audit_log a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100')
    })));
    app.get('/api/staff/documents', auth, staffOnly, wrap(async (_, res) => {
        const fresh = await app.locals.freshSql(); // old documents that must be sent again are not in the queue
        res.json(await q(`SELECT d.id, d.student_id, d.original_name, d.uploaded_at, dt.label, u.full_name, p.code program, st.student_type type
            FROM documents d JOIN document_types dt ON dt.code = d.type_code JOIN users u ON u.id = d.student_id
            JOIN students st ON st.user_id = d.student_id JOIN programs p ON p.id = st.program_id
            LEFT JOIN document_rules dr ON dr.type_code = d.type_code
            WHERE d.status = 'pending' AND ${fresh.sql} ORDER BY d.uploaded_at LIMIT 200`, fresh.params));
    }));
    app.get('/api/staff/documents/:id/file', auth, staffOnly, wrap(async (req, res) => {
        const [d] = await q('SELECT stored_name FROM documents WHERE id = ?', [req.params.id]);
        d ? res.sendFile(path.join(DIR, d.stored_name)) : res.status(404).json({ error: 'File not found.' });
    }));
    // One endpoint for single and batch decisions; every decision is written to the audit log.
    app.post('/api/staff/review', auth, staffOnly, wrap(async (req, res) => {
        const { ids, decision, remarks } = req.body;
        const why = (remarks || '').trim().slice(0, 150);
        if (!Array.isArray(ids) || !ids.length || !['approved', 'rejected'].includes(decision)) {
            return res.status(400).json({ error: 'Select documents and a decision.' });
        }
        if (decision === 'rejected' && !why) {
            return res.status(400).json({ error: 'Add a reason so the student knows what to fix.' });
        }
        const rows = await q(`SELECT d.id, d.student_id, dt.label, u.full_name FROM documents d JOIN document_types dt ON dt.code = d.type_code
                                                                                                JOIN users u ON u.id = d.student_id WHERE d.id IN (?) AND d.status = 'pending'`, [ids]);
        if (!rows.length) {
            return res.status(409).json({ error: 'Those documents were already reviewed.' });
        }
        await db.query("UPDATE documents SET status = ?, remarks = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id IN (?) AND status = 'pending'", [decision, decision === 'rejected' ? why : null, req.user.id, rows.map(r => r.id)]);
        await db.query('INSERT INTO audit_log (user_id, action, document_id, detail) VALUES ?', [rows.map(r => [req.user.id, decision, r.id, `${r.label} of ${r.full_name}`.slice(0, 200)])]);
        rows.forEach(r => notify(db, r.student_id, `Document ${decision}`, decision === 'approved' ? `Your ${r.label} was approved.` : `Your ${r.label} needs changes: ${why}\n\nLog in to PTC Fast-Enroll and upload a new file.`));
        if (decision === 'approved') {
            for (const sid of new Set(rows.map(r => r.student_id))) {
                if ((await stageFor(sid)) === 4) {
                    notify(db, sid, 'Documents complete', 'All your documents were approved. Log in to PTC Fast-Enroll and choose your sections.');
                }
            }
        }
        res.json({ updated: rows.length });
    }));
};
