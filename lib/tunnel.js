// Temporary public link with a Cloudflare quick tunnel (no account needed). Install once: winget install Cloudflare.cloudflared
const { spawn } = require('child_process');
const cfg = require('./config');
let proc = null;
function start(app, port) {
    return new Promise((resolve, reject) => {
        if (proc) {
            return resolve(app.locals.publicUrl);
        }
        proc = spawn(cfg.cloudflaredPath, ['tunnel', '--url', 'http://localhost:' + port, '--no-autoupdate']);
        const look = d => {
            const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(d));
            if (m) {
                app.locals.publicUrl = m[0];
                resolve(m[0]);
            }
        };
        proc.stdout.on('data', look);
        proc.stderr.on('data', look);
        proc.on('error', () => {
            proc = null;
            reject(new Error('cloudflared was not found. Install it with: winget install Cloudflare.cloudflared (then open a new terminal)'));
        });
        proc.on('exit', () => {
            proc = null;
            app.locals.publicUrl = '';
        });
        setTimeout(() => reject(new Error('The tunnel did not start within 30 seconds.')), 30000).unref();
    });
}
function stop(app) {
    if (proc) {
        proc.kill();
    }
    proc = null;
    app.locals.publicUrl = '';
}
module.exports = {
    start,
    stop,
    running: () => !!proc
};
