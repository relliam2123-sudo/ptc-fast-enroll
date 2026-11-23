// =====================================================================
// Staff Curriculum tab: courses, subjects by year and semester
// =====================================================================

async function curriculumTab(pid) {
    curData = await api('staff/curriculum' + (pid ? '?program_id=' + pid : ''));
    renderCur();
}

function renderCur() {
    const d = curData;
    const prog = d.programs.find(p => p.id === d.program_id) || { years: 4, name: '', code: '', level: 'bachelor' };
    if (curYear > prog.years) {
        curYear = 1;
    }
    const y = curYear;
    $('#spanel').innerHTML = `<div class="c"><div class="chead"><div><h3>Curriculum</h3><p class="mutedp">The subjects each program takes by year and semester. Students only see their own program, year and semester, plus any retakes.</p></div><div class="rowtools"><button class="btn2 sm" data-do="csubjects">Manage subjects</button><button class="btn sm" data-do="pnew">+ Add course</button></div></div>
  <div class="pills" role="group" aria-label="Program">${d.programs.map(p => `<button class="pill2 ${p.id === d.program_id ? 'on' : ''}" data-do="cprog" data-id="${p.id}" title="${esc(p.name)}">${esc(p.code)}</button>`).join('')}</div>
  <div class="pills" role="group" aria-label="Year level">${Array.from({ length: prog.years }, (_, k) => k + 1).map(i => `<button class="pill2 ${i === y ? 'on' : ''}" data-do="cyear" data-id="${i}">${YR[i]}</button>`).join('')}</div>
  <div class="proginfo"><span><b>${esc(prog.code)}</b> ${esc(prog.name)} &middot; ${prog.years} year${prog.years === 1 ? '' : 's'}</span><button class="btn2 sm" data-do="pedit" data-id="${prog.id}">Edit course</button></div></div>
  <div class="semgrid">${[1, 2, 3].map(m => {
        const rows = d.rows.filter(r => r.year_level === y && r.sem === m);
        const u = rows.reduce((s, r) => s + r.units, 0);
        return `<div class="c semcard"><div class="chead"><div><h3>${SEM[m]}</h3><small>${rows.length} subject${rows.length === 1 ? '' : 's'}, ${u} units</small></div><button class="btn2 sm" data-do="cadd3" data-id="${d.program_id}" data-y="${y}" data-m="${m}">+ Add</button></div>
    ${rows.length ? rows.map(r => `<div class="subrow"><div><b>${esc(r.code)}</b><small>${esc(r.title)}</small></div><span class="chip mute">${r.units} units</span><button class="btn2 sm" data-do="cedit" data-c="${r.course_id}">Edit</button><button class="x sm" data-do="cdel2" data-id="${d.program_id}" data-c="${r.course_id}" aria-label="Remove ${esc(r.code)}">&times;</button></div>`).join('') : '<p class="empty">No subjects yet.<br>Press Add.</p>'}</div>`;
    }).join('')}</div>`;
}

function curAddModal(pid, y, m) {
    const used = new Set(curData.rows.map(r => r.course_id));
    const opts = curData.courses.filter(c => !used.has(c.id));
    const prog = curData.programs.find(p => p.id === pid) || {};
    popup(`<div class="box wide" data-mode="exist"><div class="mh"><div><h2>Add a subject</h2><small>${esc(prog.code || '')}, ${YR[y]}, ${SEM[m]}</small></div><button class="x" data-do="close" aria-label="Close">&times;</button></div>
  <div class="pills"><button class="pill2 on" data-do="camode" data-id="exist">Existing subject</button><button class="pill2" data-do="camode" data-id="new">New subject</button></div>
  <div class="cam" data-m="exist"><label>Subject<select class="cs-sel">${opts.length ? opts.map(c => `<option value="${c.id}">${esc(c.code)}: ${esc(c.title)}</option>`).join('') : '<option value="">Every subject is already in this program</option>'}</select></label></div>
  <div class="cam" data-m="new" hidden><div class="grid2"><label>Code<input class="cn-c" placeholder="For example IT201" maxlength="12"></label><label>Units<input class="cn-u" type="number" min="1" max="9" value="3"></label></div><label>Title<input class="cn-t" maxlength="100" placeholder="Subject title"></label><small>The new subject is created and placed here.</small></div>
  <div class="mf"><button class="btn" data-do="casave" data-id="${pid}" data-y="${y}" data-m="${m}">Add subject</button><button class="link" data-do="close">Cancel</button></div></div>`);
}

function subjectEditModal(courseId) {
    const row = curData.rows.find((r) => r.course_id === courseId);
    popup(`
        <div class="box wide" data-course="${courseId}" data-program="${curData.program_id}">
            <div class="mh">
                <div><h2>Edit ${esc(row.code)}</h2><small>${esc(row.title)}</small></div>
                <button class="x" data-do="close" aria-label="Close">&times;</button>
            </div>
            <label>Subject title<input class="et" maxlength="100" value="${esc(row.title)}"></label>
            <div class="grid2">
                <label>Units<input class="eu2" type="number" min="1" max="9" value="${row.units}"></label>
                <label>Year level
                    <select class="ey">
                        ${[1, 2, 3, 4].map((i) => `<option value="${i}" ${i === row.year_level ? 'selected' : ''}>${YR[i]}</option>`).join('')}
                    </select>
                </label>
                <label>Semester
                    <select class="es2">
                        ${[1, 2, 3].map((i) => `<option value="${i}" ${i === row.sem ? 'selected' : ''}>${SEM[i]}</option>`).join('')}
                    </select>
                </label>
            </div>
            <div class="mf">
                <button class="btn" data-do="esave">Save changes</button>
                <button class="link" data-do="close">Cancel</button>
            </div>
        </div>`);
}

function programModal(id) {
    const editing = !!id;
    const p = editing ? curData.programs.find((x) => x.id === id) : { code: '', name: '', years: 4, level: 'bachelor' };
    popup(`
        <div class="box wide" data-id="${editing ? id : ''}">
            <div class="mh">
                <div><h2>${editing ? 'Edit ' + esc(p.code) : 'Add a course'}</h2><small>A course is a program like BSIT. Each one has its own number of years.</small></div>
                <button class="x" data-do="close" aria-label="Close">&times;</button>
            </div>
            <div class="grid2">
                <label>Code<input class="pl-code" maxlength="12" value="${esc(p.code)}" placeholder="For example BSIT" ${editing ? 'disabled' : ''}></label>
                <label>Name<input class="pl-name" maxlength="100" value="${esc(p.name)}" placeholder="BS Information Technology"></label>
                <label>Level
                    <select class="pl-level">
                        ${Object.entries(LEVEL_TEXT).map(([k, v]) => `<option value="${k}" ${p.level === k ? 'selected' : ''}>${v}</option>`).join('')}
                    </select>
                </label>
                <label>Number of years
                    <select class="pl-years">
                        ${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${p.years === n ? 'selected' : ''}>${n} year${n === 1 ? '' : 's'}</option>`).join('')}
                    </select>
                </label>
            </div>
            <p class="mutedp">Use the length your school is approved to offer. Students of this course only see year levels up to this number, and the last year graduates instead of moving up.</p>
            <div class="mf">
                <button class="btn" data-do="psave">${editing ? 'Save changes' : 'Add course'}</button>
                <button class="link" data-do="close">Cancel</button>
                ${editing ? '<button class="link dangertext" data-do="pdel">Delete course</button>' : ''}
            </div>
        </div>`);
}

async function subjectsModal() {
    try {
        window.subjectUsage = await api('staff/curriculum/usage');
    } catch (e) {
        return toast(e.message, 1);
    }
    const pid = curData.program_id;
    popup(`
        <div class="box wide" data-program="${pid}">
            <div class="mh">
                <div><h2>All subjects</h2><small>Add new subjects or delete ones nobody uses.</small></div>
                <button class="x" data-do="close" aria-label="Close">&times;</button>
            </div>
            <div class="formgrid">
                <label>Code<input class="sc" maxlength="12" placeholder="IT201"></label>
                <label>Title<input class="st" maxlength="100" placeholder="Subject title"></label>
                <label>Units<input class="su" type="number" min="1" max="9" value="3"></label>
            </div>
            <button class="btn auto" data-do="snew">Add subject</button>
            <label style="margin-top:16px">Show subjects of
                <select class="sfilter">
                    <option value="all">All courses</option>
                    ${curData.programs.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${esc(p.code)}</option>`).join('')}
                    <option value="none">Not in any course yet</option>
                </select>
            </label>
            <div class="rows scrollbox sublist" style="margin-top:8px"></div>
        </div>`);
    renderSubjectList();
}

function renderSubjectList() {
    const box = document.querySelector('.modal .sublist');
    const filter = document.querySelector('.modal .sfilter');
    if (!box || !filter) {
        return;
    }
    const usage = window.subjectUsage || [];
    const used = (courseId) => usage.filter((u) => u.course_id === courseId).map((u) => (curData.programs.find((p) => p.id === u.program_id) || {}).code).filter(Boolean);
    const f = filter.value;
    const list = curData.courses.filter((c) => {
        if (f === 'all') {
            return true;
        }
        if (f === 'none') {
            return !used(c.id).length;
        }
        return usage.some((u) => u.course_id === c.id && String(u.program_id) === f);
    });
    box.innerHTML = list.length
        ? list
              .map(
                  (c) => `
            <div class="listrow">
                <div>
                    <b>${esc(c.code)}</b>
                    <small>${esc(c.title)}${c.units == null ? '' : ' &middot; ' + c.units + ' units'}</small>
                    <small>${used(c.id).length ? 'Used by ' + used(c.id).map(esc).join(', ') : 'Not in any course yet'}</small>
                </div>
                <div class="rowtools">
                    <button class="btn2 sm dangerline" data-do="sdelsub" data-id="${c.id}" data-n="${esc(c.code)}">Delete</button>
                </div>
            </div>`,
              )
              .join('')
        : '<p class="empty">No subjects here.</p>';
}

document.addEventListener('change', (e) => {
    if (e.target.matches('.pl-level')) {
        e.target.closest('.box').querySelector('.pl-years').value = LEVEL_YEARS[e.target.value];
    }
});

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
    const closeBox = () => box().closest('.modal').remove();

    if (a === 'cadd') {
        return run(async () => {
            await api('staff/courses', { method: 'POST', body: {
                    code: $('#cs-c').value,
                    title: $('#cs-t').value,
                    units: $('#cs-u').value
                } });
            toast('Subject added. You can now open sections for it.');
            await sectionsTab();
        });
    }

    if (a === 'cdel' && confirm('Remove subject ' + t.dataset.n + ' and its empty sections? This cannot be undone.')) {
        return run(async () => {
            await api('staff/courses/' + id, { method: 'DELETE' });
            toast('Subject removed.');
            await sectionsTab();
        });
    }

    if (a === 'cdel2') {
        return run(async () => {
            await api('staff/curriculum', { method: 'DELETE', body: { program_id: +id, course_id: +t.dataset.c } });
            toast('Removed from the curriculum.');
            await curriculumTab(+id);
        });
    }

    if (a === 'cprog') {
        return curriculumTab(+id);
    }

    if (a === 'cyear') {
        curYear = +id;
        return renderCur();
    }

    if (a === 'cadd3') {
        return curAddModal(+id, +t.dataset.y, +t.dataset.m);
    }

    if (a === 'camode') {
        const b = t.closest('.box');
        b.querySelectorAll('.pill2').forEach(x => x.classList.toggle('on', x === t));
        b.querySelectorAll('.cam').forEach(x => x.hidden = x.dataset.m !== id);
        b.dataset.mode = id;
        return;
    }

    if (a === 'casave') {
        const b = t.closest('.box');
        const pid = +id;
        const y = +t.dataset.y;
        const m = +t.dataset.m;
        return run(async () => {
            let cid;
            if (b.dataset.mode === 'new') {
                const r = await api('staff/courses', { method: 'POST', body: {
                        code: b.querySelector('.cn-c').value,
                        title: b.querySelector('.cn-t').value,
                        units: b.querySelector('.cn-u').value
                    } });
                cid = r.id;
            } else {
                cid = +b.querySelector('.cs-sel').value;
                if (!cid) {
                    throw Error('Choose a subject.');
                }
            }
            await api('staff/curriculum', { method: 'POST', body: {
                    program_id: pid,
                    course_id: cid,
                    year_level: y,
                    sem: m
                } });
            b.closest('.modal').remove();
            toast('Subject added.');
            await curriculumTab(pid);
        });
    }

    if (a === 'vfs') {
        const v = t.closest('.box').querySelector('.vbox');
        return (v.requestFullscreen ? v.requestFullscreen() : Promise.reject()).catch(() => toast('Full screen is not available in this browser.', 1));
    }

    if (a === 'ccmd') {
        $('#tcmd').value = t.dataset.c;
        return document.querySelector('[data-do=trun]').click();
    }

    // ----- Curriculum subjects
    if (a === 'cedit') {
        return subjectEditModal(+t.dataset.c);
    }

    if (a === 'esave') {
        const b = box();
        return run(async () => {
            const courseId = +b.dataset.course;
            const programId = +b.dataset.program;
            await api('staff/courses/' + courseId, {
                method: 'PUT',
                body: { units: b.querySelector('.eu2').value, title: b.querySelector('.et').value },
            });
            await api('staff/curriculum', {
                method: 'POST',
                body: {
                    program_id: programId,
                    course_id: courseId,
                    year_level: +b.querySelector('.ey').value,
                    sem: +b.querySelector('.es2').value,
                },
            });
            closeBox();
            toast('Subject updated.');
            await curriculumTab(programId);
        });
    }

    if (a === 'csubjects') {
        return subjectsModal();
    }

    if (a === 'snew') {
        const b = box();
        return run(async () => {
            const programId = +b.dataset.program;
            await api('staff/courses', {
                method: 'POST',
                body: { code: b.querySelector('.sc').value, title: b.querySelector('.st').value, units: b.querySelector('.su').value },
            });
            closeBox();
            toast('Subject added. Place it in a semester with the + Add button.');
            await curriculumTab(programId);
            subjectsModal();
        });
    }

    if (a === 'sdelsub' && confirm('Delete subject ' + t.dataset.n + ' and its empty sections?')) {
        const b = box();
        return run(async () => {
            const programId = +b.dataset.program;
            await api('staff/courses/' + id, { method: 'DELETE' });
            closeBox();
            toast('Subject deleted.');
            await curriculumTab(programId);
            subjectsModal();
        });
    }

    // ----- Courses
    if (a === 'pnew') {
        return programModal(null);
    }

    if (a === 'pedit') {
        return programModal(+id);
    }

    if (a === 'psave') {
        const b = box();
        return run(async () => {
            const existing = b.dataset.id;
            const body = {
                code: b.querySelector('.pl-code').value,
                name: b.querySelector('.pl-name').value,
                level: b.querySelector('.pl-level').value,
                years: b.querySelector('.pl-years').value,
            };
            const r = await api('staff/programs' + (existing ? '/' + existing : ''), { method: existing ? 'PUT' : 'POST', body });
            closeBox();
            progs = [];   // the register form reloads the course list next time
            toast(existing ? 'Course saved.' : 'Course added. Now add its subjects year by year.');
            curYear = 1;
            await curriculumTab(existing ? +existing : r.id);
        });
    }

    if (a === 'pdel' && confirm('Delete this course and its curriculum? This cannot be undone.')) {
        const b = box();
        return run(async () => {
            await api('staff/programs/' + b.dataset.id, { method: 'DELETE' });
            closeBox();
            progs = [];
            toast('Course deleted.');
            curYear = 1;
            await curriculumTab();
        });
    }
});

document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'cp') {
        curriculumTab(+t.value);
    }
});

document.addEventListener('change', (e) => {
    const input = e.target;
    if (input.matches('.sfilter')) {
        renderSubjectList();
    }
});
