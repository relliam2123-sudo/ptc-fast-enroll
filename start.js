// Starts the server and restarts it when you type "restart" in the terminal.
const { spawn } = require('child_process');
function run() {
    const p = spawn(process.execPath, ['server.js'], { stdio: 'inherit', env: { ...process.env, PTC_WRAPPED: '1' } });
    p.on('exit', code => {
        if (code === 75) {
            console.log('\nRestarting...\n');
            run();
        } else {
            process.exit(code || 0);
        }
    });
}
run();
