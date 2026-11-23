// =====================================================================
// Server console for the Super Admin (same commands as the terminal)
// =====================================================================
const { run: runCommand, finish } = require('../lib/commands');

module.exports = async function (app, db, { auth, wrap, perm }) {

    // Server console for the Super Admin: the same commands as the terminal (the 'console' permission is never handed out).
    app.post('/api/staff/console', auth, perm('console'), wrap(async (req, res) => {
        const r = await runCommand(String(req.body.command || ''), {
            db,
            app,
            server: app.locals.server,
            confirm: req.body.confirm,
            via: 'web'
        });
        res.json({
            out: r.out || '',
            needConfirm: !!r.needConfirm,
            exiting: r.exit !== undefined
        });
        if (r.exit !== undefined) {
            setTimeout(() => finish(app, db, r.exit), 500);
        }
    }));
};
