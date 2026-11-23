// =====================================================================
// Activity log: latest actions, CSV export, automatic copy before clearing
// =====================================================================
const fs = require('fs');
const path = require('path');

module.exports = async function (app, db, { auth, wrap }) {
    const any = require('../lib/access')(db);
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const MANAGE = any('review', 'admin');
    // ---------- Activity log: the latest actions, a CSV export, and an automatic CSV copy before it is cleared ----------
    app.get('/api/staff/audit', auth, MANAGE, wrap(async (_, res) => {
        res.json(await q(`SELECT a.action, a.detail, a.created_at, u.full_name
      FROM audit_log a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100`));
    }));
    const auditCsv = async () => {
        const rows = await q(`SELECT a.created_at, u.full_name, a.action, a.detail
      FROM audit_log a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC`);
        const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        const lines = rows.map((r) => [new Date(r.created_at).toISOString(), r.full_name, r.action, r.detail].map(cell).join(','));
        return '\ufeff' + ['Date,Staff,Action,Detail', ...lines].join('\r\n');
    };
    app.get('/api/staff/audit/export', auth, MANAGE, wrap(async (_, res) => {
        res.set({
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="activity-log.csv"',
        });
        res.send(await auditCsv());
    }));
    // Used by routes/maintenance.js: when the Super Admin clears the history, a copy is saved in the backups folder first.
    app.locals.exportAudit = async () => {
        const dir = path.join(__dirname, '..', 'backups');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, 'activity-log-' + new Date().toISOString().replace(/[:.]/g, '-') + '.csv');
        fs.writeFileSync(file, await auditCsv());
        return file;
    };
};
