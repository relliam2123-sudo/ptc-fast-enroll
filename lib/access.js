// =====================================================================
// Permission check: allows the Super Admin, or anyone holding at least one of the listed permissions.
// Use it like:  const MANAGE = any('review', 'admin');
// =====================================================================
module.exports = (db) => (...names) => async (req, res, next) => {
    try {
        if (req.user.role === 'super_admin') {
            return next();
        }
        const [rows] = await db.query(
            'SELECT 1 FROM staff_permissions p JOIN users u ON u.id = p.user_id WHERE p.user_id = ? AND p.perm IN (?) AND u.password_hash NOT LIKE ? LIMIT 1',
            [req.user.id, names, '!%'],
        );
        rows.length ? next() : res.status(403).json({ error: 'You do not have access to that.' });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Server error. Try again.' });
    }
};
