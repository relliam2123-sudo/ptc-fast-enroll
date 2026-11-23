// =====================================================================
// Staff Accounts tab: who may do what
// =====================================================================

async function staffTab() {
    const d = await api('staff/accounts');
    acctData = d.accounts;
    $('#spanel').innerHTML = `<div class="c" style="margin-bottom:12px"><div class="chead"><div><h3>Create a Cashier or Registrar account</h3><p class="mutedp">They log in with a code sent to this email. You can change what they may do afterwards.</p></div></div>
  <div class="formgrid"><label>Full name<input id="sa-n" autocomplete="off"></label><label>Email<input id="sa-e" type="email" autocomplete="off"></label><label>Password <small>(8+ characters)</small><input id="sa-p" type="password" autocomplete="new-password"></label><label>Role<select id="sa-r"><option value="registrar">Registrar</option><option value="cashier">Cashier</option></select></label></div>
  <button class="btn auto" data-do="sacreate">Create account</button></div>
  <div class="docs">${d.accounts.length ? d.accounts.map(a => `<div class="c acct"><div class="avatar">${esc((a.full_name || '?')[0].toUpperCase())}</div><div class="who">
  <div class="docH"><b>${esc(a.full_name)}</b><span class="chip mute">${ROLE[a.role]}</span></div><small>${esc(a.email)}</small>
  <p class="count">${a.perms.length} of ${Object.keys(PERM).length} permissions on</p>
  <div class="tools"><button class="btn2" data-do="saccess" data-id="${a.id}">Manage access</button><button class="link" data-do="sadel" data-id="${a.id}" data-n="${esc(a.full_name)}">Remove account</button></div></div></div>`).join('') : '<p>No Cashier or Registrar accounts yet.</p>'}</div>`;
}

function accessModal(id) {
    const a = acctData.find(x => x.id == id);
    popup(`<div class="box wide"><div class="mh"><div><h2>Access for ${esc(a.full_name)}</h2><small>${ROLE[a.role]}, ${esc(a.email)}</small></div><button class="x" data-do="close" aria-label="Close">&times;</button></div>
  <div class="plist">${Object.entries(PERM).map(([k, [n, desc]]) => `<label class="prow"><span class="ptxt"><b>${n}</b><small>${desc}</small></span><span class="sw"><input type="checkbox" class="pm" value="${k}" ${a.perms.includes(k) ? 'checked' : ''}><i></i></span></label>`).join('')}</div>
  <div class="mf"><button class="btn" data-do="sasave" data-id="${id}">Save access</button><button class="link" data-do="close">Cancel</button></div></div>`);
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
    const id = t.dataset.id;
    const run = (fn) => busy(t, fn);
    const box = () => t.closest('.box');

    if (a === 'sacreate') {
        return run(async () => {
            await api('staff/accounts', { method: 'POST', body: {
                    name: $('#sa-n').value,
                    email: $('#sa-e').value,
                    password: $('#sa-p').value,
                    role: $('#sa-r').value
                } });
            toast('Account created.');
            await staffTab();
        });
    }

    if (a === 'saccess') {
        return accessModal(id);
    }

    if (a === 'sasave') {
        return run(async () => {
            const b = t.closest('.box');
            await api('staff/accounts/' + id + '/permissions', { method: 'PUT', body: { perms: [...b.querySelectorAll('.pm:checked')].map(c => c.value) } });
            b.closest('.modal').remove();
            toast('Access saved.');
            await staffTab();
        });
    }

    if (a === 'sadel' && confirm('Remove ' + t.dataset.n + '? They will no longer be able to log in.')) {
        return run(async () => {
            await api('staff/accounts/' + id, { method: 'DELETE' });
            toast('Account removed.');
            await staffTab();
        });
    }
});
