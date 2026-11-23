// =====================================================================
// Staff Console tab (Super Admin)
// =====================================================================

function consoleTab() {
    const quick = ['help', 'info', 'urls', 'students', 'staff', 'semester', 'pending', 'logs', 'check', 'cleanup', 'backup', 'cache clear', 'public', 'public stop', 'clear'];
    $('#spanel').innerHTML = `<div class="c"><div class="chead"><div><h3>Server console</h3><p class="mutedp">The same commands as the server terminal. Click one or type it, then press Enter.</p></div></div>
  <div class="chips">${quick.map(c => `<button class="chipbtn" data-do="ccmd" data-c="${c}">${c}</button>`).join('')}</div>
  <pre class="term" id="tout">Type a command or click one above. Type help to see everything.</pre>
  <div class="cmdrow"><span class="prompt">ptc&gt;</span><input id="tcmd" placeholder="For example: info" autocomplete="off" aria-label="Command"><button class="btn" data-do="trun">Run</button></div>
  <p class="mutedp" style="margin-top:12px">Also available: restart, shutdown and reset-data (they ask first). <b>setpass</b> works only in the server terminal.</p></div>`;
}

function termOut(t) {
    const o = $('#tout');
    if (!o) {
        return;
    }
    o.textContent += '\n' + t;
    o.scrollTop = o.scrollHeight;
}

// Clicks on the buttons of this screen.
document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-tab],[data-stab],[data-act],[data-view],[data-do],#swap,#out,#theme');
    if (!t) {
        return;
    }
    if (t.tagName === 'A') {
        e.preventDefault();
    }
    const a = t.dataset.do;
    const run = (fn) => busy(t, fn);

    if (a === 'trun') {
        const inp = $('#tcmd');
        const cmd = inp.value.trim();
        if (!cmd) {
            return;
        }
        if (cmd.toLowerCase() === 'clear') {
            $('#tout').textContent = 'Cleared.';
            inp.value = '';
            return;
        }
        if (['shutdown', 'restart'].includes(cmd.toLowerCase()) && !confirm('Run "' + cmd + '"? The site will go offline' + (cmd.toLowerCase() === 'shutdown' ? ' until you start it again on the computer.' : ' for a few seconds.'))) {
            return;
        }
        return run(async () => {
            let r;
            try {
                r = await api('staff/console', { method: 'POST', body: { command: cmd } });
            } catch (x) {
                termOut('ptc> ' + cmd + '\nError: ' + x.message + (x.message === 'Something went wrong.' ? ' (the server may be running old files: replace routes/server-console.js and lib/commands.js, then restart)' : ''));
                return;
            }
            termOut('ptc> ' + cmd + '\n' + r.out);
            if (r.needConfirm) {
                const w = prompt('Type RESET (capitals) to delete ALL student accounts and enrollments');
                if (w) {
                    r = await api('staff/console', { method: 'POST', body: { command: cmd, confirm: w } });
                    termOut(r.out);
                } else {
                    termOut('Cancelled.');
                }
            }
            if (r.exiting) {
                termOut(cmd.toLowerCase() === 'shutdown' ? 'The server is off. Start it again with npm start.' : 'The server is restarting. Reload this page in a few seconds.');
            }
            inp.value = '';
        });
    }
});
