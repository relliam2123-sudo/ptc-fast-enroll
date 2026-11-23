// =====================================================================
// Clear the activity history, backups and "delete all students" used by the server terminal
// =====================================================================
const fs = require('fs');
const path = require('path');

module.exports = async function (app, db, { auth, wrap }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    // ---- Recent activity: only the Super Admin can clear it ----
    app.delete('/api/staff/audit', auth, (req, res, next) => req.user.role === 'super_admin' ? next() : res.status(403).json({ error: 'Only the Super Admin can clear the history.' }), wrap(async (req, res) => {
        if (app.locals.exportAudit) {
            await app.locals.exportAudit();
        } // save a CSV copy in the backups folder first
        await db.query('DELETE FROM audit_log');
        await log(req.user.id, 'cleared history', 'Activity history was cleared');
        res.json({ ok: true });
    }));
    // ---- Used by the server terminal ----
    app.locals.backup = async () => {
        const dir = path.join(__dirname, '..', 'backups');
        fs.mkdirSync(dir, { recursive: true });
        const tables = (await q('SHOW TABLES')).map(r => Object.values(r)[0]);
        const out = { created: new Date().toISOString(), tables: {} };
        for (const t of tables) {
            out.tables[t] = await q('SELECT * FROM ??', [t]);
        }
        const file = path.join(dir, `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        fs.writeFileSync(file, JSON.stringify(out));
        return { file, tables: tables.length };
    };
    app.locals.resetAll = async () => app.locals.wipe((await q('SELECT user_id FROM students')).map(r => r.user_id), true);
};
