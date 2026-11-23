// Email. Uses PHPMailer (through XAMPP's PHP) when it is set up, otherwise Nodemailer. Without SMTP settings it only logs.
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const cfg = require('./config');
const s = cfg.smtp || {};
const phpDir = path.join(__dirname, '..', 'php-mail');
const smtpOn = !!(s.host && s.user);
const usePhp = smtpOn && fs.existsSync(path.join(phpDir, 'PHPMailer', 'src', 'PHPMailer.php')) && fs.existsSync(cfg.phpPath);
const transport = smtpOn && !usePhp ? nodemailer.createTransport({
    host: s.host,
    port: s.port || 465,
    secure: (s.port || 465) === 465,
    auth: { user: s.user, pass: s.pass }
}) : null;
const mode = () => usePhp ? 'PHPMailer through XAMPP PHP' : transport ? 'Nodemailer SMTP' : 'not set up (codes and links are printed here)';
const viaPhp = msg => new Promise((resolve, reject) => {
    const p = spawn(cfg.phpPath, [path.join(phpDir, 'send.php')]);
    let out = '';
    p.stdout.on('data', d => out += d);
    p.stderr.on('data', d => out += d);
    p.on('error', reject);
    p.on('close', c => c === 0 ? resolve() : reject(new Error(out.trim() || 'php exited with code ' + c)));
    p.stdin.end(JSON.stringify(msg));
});
async function send(to, subject, text) {
    console.log(`[mail] to ${to}: ${subject} (${mode()})`);
    if (!usePhp && !transport) {
        return;
    }
    try {
        if (usePhp) {
            await viaPhp({
                host: s.host,
                port: s.port || 465,
                user: s.user,
                pass: s.pass,
                from_name: 'PTC Fast-Enroll',
                to,
                subject: 'PTC Fast-Enroll: ' + subject,
                text
            });
        } else {
            await transport.sendMail({
                from: s.from || `PTC Fast-Enroll <${s.user}>`,
                to,
                subject: `PTC Fast-Enroll: ${subject}`,
                text
            });
        }
    } catch (e) {
        console.error('[mail] failed:', e.message);
    }
}
const notify = (db, userId, subject, text) => db.query('SELECT email FROM users WHERE id = ?', [userId])
    .then(([[u]]) => u && send(u.email, subject, text)).catch(e => console.error('[mail]', e.message));
module.exports = {
    send,
    notify,
    mode
};
