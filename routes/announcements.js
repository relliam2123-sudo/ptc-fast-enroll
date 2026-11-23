// =====================================================================
// Announcements for the front page, students and staff
// =====================================================================
const sqlDate = (v) => (v ? String(v).replace('T', ' ').slice(0, 16) + ':00' : null);

module.exports = async function (app, db, { auth, wrap }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);
    const any = require('../lib/access')(db);

    const MANAGE = any('review', 'admin');
    // ---------- Announcements ----------
    const LIVE = 'AND (expires_at IS NULL OR expires_at > NOW())';
    app.get('/api/announcements', wrap(async (_, res) => {
        res.json(await q(`SELECT id, title, body, pinned, created_at FROM announcements
      WHERE audience = 'all' ${LIVE} ORDER BY pinned DESC, created_at DESC LIMIT 10`));
    }));
    app.get('/api/announcements/mine', auth, wrap(async (req, res) => {
        const audience = req.user.role === 'student' ? 'students' : 'staff';
        res.json(await q(`SELECT id, title, body, pinned, created_at FROM announcements
      WHERE audience IN ('all', ?) ${LIVE} ORDER BY pinned DESC, created_at DESC LIMIT 20`, [audience]));
    }));
    app.get('/api/staff/announcements', auth, MANAGE, wrap(async (_, res) => {
        res.json(await q(`SELECT a.id, a.title, a.body, a.audience, a.pinned, a.created_at, a.expires_at, u.full_name AS author
      FROM announcements a LEFT JOIN users u ON u.id = a.created_by ORDER BY a.pinned DESC, a.created_at DESC LIMIT 100`));
    }));
    const announcementBody = (b) => {
        const title = String(b.title || '').trim().slice(0, 120);
        const body = String(b.body || '').trim().slice(0, 2000);
        const audience = ['all', 'students', 'staff'].includes(b.audience) ? b.audience : 'all';
        if (title.length < 3 || body.length < 3) {
            return null;
        }
        return {
            title,
            body,
            audience,
            pinned: b.pinned ? 1 : 0,
            expires: sqlDate(b.expires_at)
        };
    };
    app.post('/api/staff/announcements', auth, MANAGE, wrap(async (req, res) => {
        const a = announcementBody(req.body);
        if (!a) {
            return res.status(400).json({ error: 'Add a title and a message.' });
        }
        await db.query('INSERT INTO announcements (title, body, audience, pinned, created_by, expires_at) VALUES (?,?,?,?,?,?)', [a.title, a.body, a.audience, a.pinned, req.user.id, a.expires]);
        await log(req.user.id, 'posted notice', a.title);
        res.json({ ok: true });
    }));
    app.put('/api/staff/announcements/:id', auth, MANAGE, wrap(async (req, res) => {
        const a = announcementBody(req.body);
        if (!a) {
            return res.status(400).json({ error: 'Add a title and a message.' });
        }
        await db.query('UPDATE announcements SET title = ?, body = ?, audience = ?, pinned = ?, expires_at = ? WHERE id = ?', [a.title, a.body, a.audience, a.pinned, a.expires, req.params.id]);
        await log(req.user.id, 'edited notice', a.title);
        res.json({ ok: true });
    }));
    app.delete('/api/staff/announcements/:id', auth, MANAGE, wrap(async (req, res) => {
        await db.query('DELETE FROM announcements WHERE id = ?', [req.params.id]);
        await log(req.user.id, 'removed notice', 'id ' + req.params.id);
        res.json({ ok: true });
    }));
};
