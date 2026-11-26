// =====================================================================
// Student Sections tab
// =====================================================================

function secsPanel() {
    const closed = !!(me.enrollment && !me.enrollment.open);
    const locked = me.stage < 4 || me.stage === 6 || closed;
    const chosen = secs.filter(s => pick.has(s.id));
    const units = chosen.reduce((a, s) => a + s.units, 0);
    const groups = [];
    secs.forEach(s => {
        let g = groups.find(x => x.course_id === s.course_id);
        if (!g) {
            groups.push(g = {
                course_id: s.course_id,
                code: s.course_code,
                title: s.title,
                units: s.units,
                tag: s.tag,
                list: []
            });
        }
        g.list.push(s);
    });
    $('#panel').innerHTML = `${locked ? `<p class="note">${me.stage === 6 ? 'You are officially enrolled, so your sections are locked.' : closed ? esc(me.enrollment.message) : 'Sections open once the registrar approves all your documents. You can look around in the meantime.'}</p>` : ''}
  <p>${units} of ${me.max_units} units${me.semester ? ` &middot; ${esc(me.semester)}` : ''}</p><div class="meter"><i style="width:${Math.min(100, units / me.max_units * 100)}%"></i></div>
  ${groups.length ? '' : '<p class="note">No subjects are open to you yet. The Program Head sets the subjects for your program, year and semester.</p>'}<div class="subjlist">${groups.map(g => {
        const sel = g.list.find(s => pick.has(s.id));
        return `<div class="c subj"><div class="docH"><div><b>${esc(g.code)}</b> <span class="mutedp">${esc(g.title)}</span></div>${g.tag === 'retake' ? '<span class="chip bad">Retake</span> ' : g.tag === 'advance' ? '<span class="chip warn">Next year</span> ' : ''}<span class="chip ${sel ? 'ok' : 'mute'}">${g.units} units</span></div>
    <div class="opts">${g.list.map(s => {
            const on = pick.has(s.id);
            const mine = me.section_ids.includes(s.id);
            const left = s.capacity - s.taken + (mine ? 1 : 0);
            const why = on ? '' : s.missing ? 'Prerequisite not completed' : left <= 0 ? 'Section full' : chosen.some(c => c.course_id !== s.course_id && clash(c, s)) ? 'Schedule conflict' : !sel && units + s.units > me.max_units ? 'Unit limit reached' : '';
            return `<label class="opt ${on ? 'on' : ''} ${why || locked ? 'off' : ''}"><input type="radio" name="g${g.course_id}" data-id="${s.id}" ${on ? 'checked' : ''} ${why || locked ? 'disabled' : ''}>
      <div><b>Section ${esc(s.code)}</b><small>${s.meetings.map(span).join(', ')}</small><small>${Math.max(left, 0)} seats left</small>${why && !locked ? `<em>${why}</em>` : ''}</div></label>`;
        }).join('')}</div>
    ${sel && !locked ? `<button class="link" data-do="unpick" data-id="${g.course_id}">Remove this subject</button>` : ''}</div>`;
    }).join('')}</div>
  <div class="c reservebar"><span><b>${chosen.length}</b> subjects, <b>${units}</b> units</span><div class="tools">${me.section_ids.length ? '<button class="btn2" data-do="print">Print schedule</button>' : ''}<button class="btn" id="save" ${locked ? 'disabled' : ''}>Reserve sections</button></div></div>`;
}

// Clicks on the buttons of this screen.
document.addEventListener('click', async (e) => {
    const saveBtn = e.target.closest('#save');
    if (saveBtn) {
        if (saveBtn.disabled) return;
        if (!pick.size) {
            toast('Pick at least one section first.', true);
            return;
        }
        await busy(saveBtn, async () => {
            try {
                await api('enroll', { method: 'POST', body: { section_ids: [...pick] } });
                toast('Sections reserved.');
                await reload();
            } catch (err) {
                toast(err && err.message ? err.message : 'Could not reserve sections.', true);
            }
        });
        return;
    }

    const t = e.target.closest('[data-tab],[data-stab],[data-act],[data-view],[data-do],#swap,#out,#theme');
    if (!t) {
        return;
    }
    if (t.tagName === 'A') {
        e.preventDefault();
    }
    const a = t.dataset.do;
    const id = t.dataset.id;

    if (a === 'unpick') {
        secs.filter(s => s.course_id == id).forEach(s => pick.delete(s.id));
        return secsPanel();
    }
});

document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('.opt input')) {
        const s = secs.find(x => x.id == t.dataset.id);
        secs.filter(x => x.course_id === s.course_id).forEach(x => pick.delete(x.id));
        pick.add(s.id);
        secsPanel();
    }
});