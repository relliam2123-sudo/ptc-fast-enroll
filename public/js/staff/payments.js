// =====================================================================
// Staff Payments tab (cash codes)
// =====================================================================

async function payTab() {
    const d = await api('staff/payments');
    const row = (p, btn) => `<tr><td>${esc(p.full_name)}<br><small>${esc(p.program)}</small></td><td><span class="ref">${esc(p.reference)}</span></td><td>${php(p.amount)}</td><td>${btn ? `<button class="btn" data-do="confirm" data-id="${p.id}">Mark as paid</button>` : 'cash'}</td></tr>`;
    $('#spanel').innerHTML = `<div class="tiles"><div class="tile"><b>${php(d.collected)}</b><span>Collected</span></div><div class="tile"><b>${d.paid}</b><span>Paid students</span></div><div class="tile"><b>${d.pending.length}</b><span>Waiting for cash</span></div></div>
  <div class="c" style="margin-bottom:12px"><h3>Waiting for cash payment</h3>${d.pending.length ? `<div class="tools"><input id="find" placeholder="Search name or reference"></div><div class="scroll"><table id="pend"><thead><tr><th>Student</th><th>Reference</th><th>Amount</th><th></th></tr></thead><tbody>${d.pending.map(p => row(p, 1)).join('')}</tbody></table></div>` : '<p>No one is waiting. Students who ask for a payment code appear here.</p>'}</div>
  <div class="c"><h3>Recent payments</h3>${d.recent.length ? `<div class="scroll"><table><tbody>${d.recent.map(p => row(p, 0)).join('')}</tbody></table></div>` : '<p>No payments yet.</p>'}</div>`;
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

    if (a === 'confirm') {
        return run(async () => {
            await api('staff/payments/' + id + '/confirm', { method: 'POST' });
            toast('Payment confirmed. The student is now officially enrolled.');
            await payTab();
        });
    }
});
