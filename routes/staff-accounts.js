// =====================================================================
// Staff accounts and what each person is allowed to do
// =====================================================================
const fs = require('fs');
const path = require('path');
const bcrypt = require('../lib/hash');
const DEFAULTS = {
    registrar: ['review', 'sections', 'payments'],
    cashier: ['payments', 'fees'],
    program_head: ['sections', 'fees', 'admin', 'staff']
};
const ASSIGN = ['review', 'sections', 'payments', 'fees'];

module.exports = async function (app, db, { auth, wrap, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'accounts.sql'), 'utf8'));
    // First run: give the demo staff their default permissions.
    if (!(await q('SELECT COUNT(*) n FROM staff_permissions'))[0].n) {
        for (const u of await q("SELECT id, role FROM users WHERE role IN ('registrar','cashier','program_head')")) {
            for (const p of DEFAULTS[u.role]) {
                await db.query('INSERT IGNORE INTO staff_permissions (user_id, perm) VALUES (?,?)', [u.id, p]);
            }
        }
    }
    // ---- Staff accounts: Program Head and Super Admin create Cashier/Registrar accounts and set what they may do ----
    const STAFF = perm('staff');
    const target = async (id) => (await q("SELECT id, full_name, role FROM users WHERE id = ? AND role IN ('registrar','cashier') AND password_hash NOT LIKE '!%'", [id]))[0];
    app.get('/api/staff/accounts', auth, STAFF, wrap(async (_, res) => {
        const accounts = await q("SELECT id, full_name, email, role FROM users WHERE role IN ('registrar','cashier') AND password_hash NOT LIKE '!%' ORDER BY id");
        const perms = await q('SELECT user_id, perm FROM staff_permissions');
        res.json({ assignable: ASSIGN, accounts: accounts.map(a => ({ ...a, perms: perms.filter(p => p.user_id === a.id).map(p => p.perm) })) });
    }));
    app.post('/api/staff/accounts', auth, STAFF, wrap(async (req, res) => {
        const { name, password, role } = req.body;
        const email = String(req.body.email || '').toLowerCase().trim();
        if (!['registrar', 'cashier'].includes(role)) {
            return res.status(400).json({ error: 'Choose Registrar or Cashier.' });
        }
        if (String(name || '').trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email) || String(password || '').length < 8) {
            return res.status(400).json({ error: 'Enter a name, a valid email and a password of 8+ characters.' });
        }
        try {
            const [r] = await db.query('INSERT INTO users (full_name, email, password_hash, role) VALUES (?,?,?,?)', [name.trim().slice(0, 100), email, await bcrypt.hash(password, 10), role]);
            for (const p of DEFAULTS[role]) {
                await db.query('INSERT INTO staff_permissions (user_id, perm) VALUES (?,?)', [r.insertId, p]);
            }
            await log(req.user.id, 'created account', `${role} ${name.trim()}`);
            res.json({ ok: true });
        } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'That email is already used.' });
            }
            throw e;
        }
    }));
    app.put('/api/staff/accounts/:id/permissions', auth, STAFF, wrap(async (req, res) => {
        const t = await target(req.params.id);
        if (!t) {
            return res.status(404).json({ error: 'Account not found.' });
        }
        const perms = [...new Set((req.body.perms || []).filter(p => ASSIGN.includes(p)))];
        await db.query('DELETE FROM staff_permissions WHERE user_id = ?', [t.id]);
        for (const p of perms) {
            await db.query('INSERT INTO staff_permissions (user_id, perm) VALUES (?,?)', [t.id, p]);
        }
        await log(req.user.id, 'changed access', `${t.full_name}: ${perms.join(', ') || 'no access'}`);
        res.json({ ok: true });
    }));
    app.delete('/api/staff/accounts/:id', auth, STAFF, wrap(async (req, res) => {
        const t = await target(req.params.id);
        if (!t) {
            return res.status(404).json({ error: 'Account not found.' });
        }
        // Kept as a locked row so old audit entries and reviews stay intact; the email is freed and the password can never match.
        await db.query("UPDATE users SET email = CONCAT('removed-', id, '@ptc.invalid'), password_hash = '!removed' WHERE id = ?", [t.id]);
        await db.query('DELETE FROM staff_permissions WHERE user_id = ?', [t.id]);
        await log(req.user.id, 'removed account', t.full_name);
        res.json({ ok: true });
    }));
};
