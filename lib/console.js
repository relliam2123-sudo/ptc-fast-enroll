// Server terminal: type commands in the window where "npm start" is running.
const readline = require('readline');
const { run, finish } = require('./commands');
const tunnel = require('./tunnel');
module.exports = function ({ db, app, server }) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        prompt: 'ptc> '
    });
    let confirming = false;
    process.on('exit', () => tunnel.stop(app));
    rl.on('line', async (raw) => {
        const line = raw.trim();
        const ctx = {
            db,
            app,
            server,
            via: 'terminal'
        };
        let r;
        if (confirming) {
            confirming = false;
            r = line === 'RESET' ? await run('reset-data', { ...ctx, confirm: 'RESET' }) : { out: 'Cancelled.' };
        } else {
            r = await run(line, ctx);
            if (r.needConfirm) {
                confirming = true;
            }
        }
        if (r.clear) {
            console.clear();
        }
        if (r.out) {
            console.log(r.out);
        }
        if (r.exit !== undefined) {
            return finish(app, db, r.exit);
        }
        rl.prompt();
    });
    console.log('Type "help" for the list of server commands (info, urls, pending, students, logs, check, backup, public, restart, shutdown).');
    rl.prompt();
};
