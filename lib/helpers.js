// =====================================================================
// Small helpers that almost every route file uses
//   q       run a query and return only the rows
//   log     write one line to the activity log
//   origin  the web address of the site (public link, config, or the address the browser used)
// =====================================================================
const cfg = require('./config');

module.exports = (app, db) => ({
    q: (sql, params) => db.query(sql, params).then((result) => result[0]),

    log: (userId, action, detail) =>
        db.query('INSERT INTO audit_log (user_id, action, detail) VALUES (?,?,?)', [userId, action, String(detail).slice(0, 200)]),

    origin: (req) => app.locals.publicUrl || cfg.baseUrl || `${req.protocol}://${req.headers.host}`,
});
