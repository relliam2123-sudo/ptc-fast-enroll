// =====================================================================
// Student "My enrollment" tab and the printable schedule
// =====================================================================

async function dashPanel() {
    let d;
    let rs;
    try {
        [d, rs] = await Promise.all([api('my-enrollment'), api('my-results')]);
    } catch (e) {
        return toast(e.message, 1);
    }
    if (tab !== 'dash') {
        return;
    }
    const p = d.profile;
    const done = d.stage === 6;
    const pay = d.payment;
    $('#panel').innerHTML = `<div class="dgrid"><div class="c"><h3>Personal information</h3><dl class="kv"><dt>Name</dt><dd>${esc(p.full_name)}</dd><dt>Email</dt><dd>${esc(p.email)}</dd><dt>Program</dt><dd>${esc(p.program)}</dd><dt>Student type</dt><dd>${typeName(p.student_type)}</dd><dt>Year and semester</dt><dd>${YR[p.year_level] || '1st Year'}, ${SEM[p.sem] || '1st Semester'}</dd><dt>Backup email</dt><dd>${esc(p.backup_email || 'Not set')}</dd><dt>Backup mobile</dt><dd>${esc(p.backup_mobile || 'Not set')}</dd><dt>Account created</dt><dd>${dt(p.created_at)}</dd></dl><button class="btn2" data-do="acct">Edit in profile settings</button></div>
  <div class="c"><h3>Enrollment</h3><dl class="kv"><dt>Semester</dt><dd>${esc(d.semester)}</dd><dt>Status</dt><dd><span class="chip ${done ? 'ok' : 'warn'}">${me.stages[d.stage - 1]}</span></dd><dt>Subjects</dt><dd>${d.subjects.length}</dd><dt>Total units</dt><dd>${d.subjects.reduce((a, s) => a + s.units, 0)}</dd>${pay ? `<dt>Payment</dt><dd>${php(pay.amount)}, ${pay.status === 'paid' ? (pay.method === 'receipt' ? 'paid (receipt accepted)' : 'paid in cash') : 'waiting for cash'}</dd><dt>Reference</dt><dd><span class="ref">${esc(pay.reference)}</span></dd>` : ''}</dl>
  ${done ? '<div class="tools"><button class="btn" data-do="cor">Certificate of Registration</button><button class="btn2" data-do="print">Print schedule</button></div>' : '<p class="mutedp">Your certificate and full schedule are available once you are officially enrolled.</p>'}</div></div>
  <div class="c" style="margin-top:12px"><h3>Subjects and schedule</h3>${d.subjects.length ? `<div class="scroll"><table><thead><tr><th>Subject</th><th>Section</th><th>Units</th><th>Schedule</th><th>Room</th></tr></thead><tbody>${d.subjects.map(s => `<tr><td><b>${esc(s.code)}</b><br><small>${esc(s.title)}</small></td><td>${esc(s.section)}</td><td>${s.units}</td><td>${s.meetings.map(span).join('<br>')}</td><td>${esc((s.meetings[0] || {}).room || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p>You have not reserved sections yet.</p>'}</div>
  <div class="c" style="margin-top:12px"><h3>Subject results</h3>${rs.length ? `<div class="dl">${rs.map(x => `<div class="drow"><span><b>${esc(x.code)}</b> <small>${esc(x.title)}, ${esc(x.term)}</small></span><span class="chip ${x.result === 'passed' ? 'ok' : 'bad'}">${x.result === 'passed' ? 'Passed' : 'Failed'}</span></div>`).join('')}</div>` : '<p class="mutedp">No results have been recorded yet.</p>'}</div>
  <div class="c" style="margin-top:12px"><h3>Documents</h3><div class="dl">${d.documents.map(x => {
        const [c, k] = CHIP[x.status];
        return `<div class="drow"><span>${esc(x.label)}</span><span class="chip ${k}">${c}</span></div>`;
    }).join('')}</div></div>`;
}

function printSchedule() {
    const rows = [];
    secs.filter(s => me.section_ids.includes(s.id)).forEach(s => s.meetings.forEach(m => rows.push({ ...m, s })));
    rows.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    popup(`<div class="box wide"><div class="mh noprint"><div><h2>My class schedule</h2><small>Check it, then press Print.</small></div><button class="x" data-do="close" aria-label="Close">&times;</button></div>
  <div class="sheet"><div class="sheethead"><img src="logo.png" alt="" width="54" height="54"><div><h2>My class schedule</h2><p>${esc(me.full_name)}, ${esc(me.program)}</p><p>${YR[me.year_level] || '1st Year'}, ${SEM[me.sem] || '1st Semester'}${me.semester ? ' &middot; ' + esc(me.semester) : ''}</p></div></div>
  ${rows.length ? `<table><thead><tr><th>Day</th><th>Time</th><th>Subject</th><th>Section</th></tr></thead><tbody>${rows.map(r => `<tr><td>${DAYS[r.day]}</td><td>${t12(r.start)} - ${t12(r.end)}</td><td>${esc(r.s.course_code)} ${esc(r.s.title)}</td><td>${esc(r.s.code)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">You have no reserved sections yet.</p>'}</div>
  <div class="mf noprint"><button class="btn" data-do="doprint">Print</button><button class="link" data-do="close">Close</button></div></div>`).classList.add('printable');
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

    if (a === 'cor') {
        const w = window.open('', '_blank');
        return run(async () => {
            try {
                const r = await fetch('/api/cor', { headers: { Authorization: 'Bearer ' + token } });
                if (!r.ok) {
                    throw Error((await r.json()).error);
                }
                w.location = URL.createObjectURL(await r.blob());
            } catch (x) {
                w && w.close();
                throw x;
            }
        });
    }

    if (a === 'doprint') {
        return window.print();
    }

    if (a === 'print') {
        return printSchedule();
    }
});
