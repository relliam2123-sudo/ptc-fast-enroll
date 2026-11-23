// =====================================================================
// Staff one-time code at log in, forgot password, reset password, change password
// =====================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('../lib/hash');
const jwt = require('jsonwebtoken');
const { send, notify } = require('../lib/mail');
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');

module.exports = async function (app, db, { auth, wrap, sign, SECRET }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'passwords.sql'), 'utf8'));
    // ---- OTP: staff must enter a 6-digit code after their password ----
    app.locals.startOtp = async (id) => {
        const [u] = await q('SELECT email FROM users WHERE id = ?', [id]);
        const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
        await db.query('REPLACE INTO otp_codes (user_id, code_hash, expires_at, attempts) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 5 MINUTE),0)', [id, sha(id + ':' + code)]);
        console.log(`[OTP] Login code for ${u.email}: ${code}`);
        send(u.email, 'Your login code', `Your PTC Fast-Enroll login code is ${code}. It expires in 5 minutes.`);
        const [name, host] = u.email.split('@');
        return {
            otp: true,
            challenge: jwt.sign({ id, step: 'otp' }, SECRET, { expiresIn: '5m' }),
            hint: name[0] + '***@' + host
        };
    };
    app.post('/api/login/otp', wrap(async (req, res) => {
        let id;
        try {
            const c = jwt.verify(req.body.challenge || '', SECRET);
            if (c.step !== 'otp') {
                throw 0;
            }
            id = c.id;
        } catch {
            return res.status(400).json({ error: 'Your login timed out. Log in again.' });
        }
        const [o] = await q('SELECT code_hash, attempts, expires_at > NOW() ok FROM otp_codes WHERE user_id = ?', [id]);
        if (!o || !o.ok || o.attempts >= 5) {
            return res.status(400).json({ error: 'That code expired. Log in again to get a new one.' });
        }
        if (o.code_hash !== sha(id + ':' + String(req.body.code || '').trim())) {
            await db.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE user_id = ?', [id]);
            return res.status(400).json({ error: 'Wrong code.' });
        }
        await db.query('DELETE FROM otp_codes WHERE user_id = ?', [id]);
        const [u] = await q('SELECT role FROM users WHERE id = ?', [id]);
        res.json({ token: sign(id, u.role) });
    }));
    // ---- Forgot / reset / change password ----
    const lastAsk = new Map();
    app.post('/api/forgot', wrap(async (req, res) => {
        const email = String(req.body.email || '').toLowerCase().trim();
        if (email && Date.now() - (lastAsk.get(email) || 0) > 60000) {
            lastAsk.set(email, Date.now());
            const [u] = await q('SELECT id FROM users WHERE email = ?', [email]);
            if (u) {
                const token = crypto.randomBytes(24).toString('hex');
                await db.query('REPLACE INTO password_resets (user_id, token_hash, expires_at) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 30 MINUTE))', [u.id, sha(token)]);
                const link = `${origin(req)}/#reset=${token}`;
                console.log(`[reset] Password reset link for ${email}: ${link}`);
                const [bc] = await q('SELECT backup_email FROM student_contacts WHERE user_id = ?', [u.id]);
                [email, bc && bc.backup_email].filter(Boolean).forEach(to => send(to, 'Reset your password', `Open this link within 30 minutes to choose a new password:\n${link}\n\nIf you did not ask for this, ignore this email.`));
            }
        }
        res.json({ ok: true }); // same answer whether or not the email exists
    }));
    app.post('/api/reset', wrap(async (req, res) => {
        const { token, password } = req.body;
        if (!token || !password || password.length < 8) {
            return res.status(400).json({ error: 'Use a password with 8 or more characters.' });
        }
        const [r] = await q('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > NOW()', [sha(token)]);
        if (!r) {
            return res.status(400).json({ error: 'That reset link is invalid or has expired.' });
        }
        await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(password, 10), r.user_id]);
        await db.query('DELETE FROM password_resets WHERE user_id = ?', [r.user_id]);
        res.json({ ok: true });
    }));
    app.post('/api/password', auth, wrap(async (req, res) => {
        const { current, next } = req.body;
        if (!next || next.length < 8) {
            return res.status(400).json({ error: 'Use a new password with 8 or more characters.' });
        }
        const [u] = await q('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
        if (!u || !(await bcrypt.compare(current || '', u.password_hash))) {
            return res.status(403).json({ error: 'Your current password is wrong.' });
        }
        await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(next, 10), req.user.id]);
        res.json({ ok: true });
    }));
};
