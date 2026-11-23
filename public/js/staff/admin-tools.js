// =====================================================================
// Staff Admin tools tab: semesters, enrollment dates, student accounts, reset
// =====================================================================

async function adminTab() {
    const terms = await api('terms');
    $('#spanel').innerHTML = `<div class="c" style="margin-bottom:12px"><h3>Semester</h3><p><small>Students enroll in the open semester. Opening a semester that has no sections copies the current sections into it.</small></p>
  ${terms.map(t => `<div class="trow"><span><b>${esc(t.label)}</b> <small>${esc(t.code)}</small></span>${t.active ? '<span class="chip ok">Open for enrollment</span>' : `<button class="btn2" data-do="tset" data-id="${esc(t.code)}">Open this semester</button>`}</div>`).join('')}
  <div class="tools" style="margin-top:10px"><input id="tm-c" placeholder="Code, for example 2027-1"><input id="tm-l" placeholder="Name, for example 1st Semester, A.Y. 2027-2028"><button class="btn" data-do="tadd">Add semester</button></div></div>
  <div class="c" style="margin-bottom:12px"><h3>Student accounts</h3><div id="ufilters"></div><div id="ulist"></div></div>
  <div class="c danger-zone"><h3>Reset data</h3><p><small>This cannot be undone. Staff accounts, subjects and sections are kept.</small></p>
  <div class="tools"><input id="rc" placeholder="Type RESET to confirm"></div>
  <div class="tools"><button class="btn danger" data-do="reset" data-scope="enrollments">Clear all enrollments, documents and payments</button><button class="btn danger" data-do="reset" data-scope="all">Delete ALL student accounts</button></div></div>`;
    await renderWindows();
    await renderUserFilters();
    return users();
}

async function renderWindows() {
    const list = await api('staff/windows');
    window.windowCache = list;
    const html = `
        <div class="c" id="windowsCard" style="margin-bottom:12px">
            <div class="chead">
                <div>
                    <h3>Enrollment dates</h3>
                    <p class="mutedp">Students can reserve sections only between these dates. Leave a date empty for no limit.</p>
                </div>
            </div>
            ${list
                .map(
                    (w) => `
                <div class="trow">
                    <span>
                        <b>${esc(w.label)}</b> ${w.active ? '<span class="chip ok">Open semester</span>' : ''}
                        <small class="block">${w.opens_at ? 'Opens ' + dt(w.opens_at) : 'No opening date'} &middot; ${w.closes_at ? 'Closes ' + dt(w.closes_at) : 'No closing date'}</small>
                    </span>
                    <button class="btn2 sm" data-do="wedit" data-id="${esc(w.code)}">Set dates</button>
                </div>`,
                )
                .join('')}
        </div>`;

    document.querySelector('#windowsCard')?.remove();
    const first = document.querySelector('#spanel > .c');
    if (first) {
        first.insertAdjacentHTML('afterend', html);
    } else {
        $('#spanel').insertAdjacentHTML('afterbegin', html);
    }
}

function windowModal(code) {
    const w = window.windowCache.find((x) => x.code === code);
    popup(`
        <div class="box wide" data-code="${esc(code)}">
            <div class="mh">
                <div><h2>Enrollment dates</h2><small>${esc(w.label)}</small></div>
                <button class="x" data-do="close" aria-label="Close">&times;</button>
            </div>
            <div class="grid2">
                <label>Opens<input class="wo" type="datetime-local" value="${localInput(w.opens_at)}"></label>
                <label>Closes<input class="wc" type="datetime-local" value="${localInput(w.closes_at)}"></label>
            </div>
            <div class="mf">
                <button class="btn" data-do="wsave">Save dates</button>
                <button class="link" data-do="close">Cancel</button>
            </div>
        </div>`);
}

async function renderUserFilters() {
    const meta = await api('staff/users/filters');
    window.userMeta = meta;
    const longest = Math.max(4, ...meta.programs.map((p) => p.years));
    const groups = [];
    meta.sections.forEach((s) => {
        let g = groups.find((x) => x.course === s.course);
        if (!g) {
            g = { course: s.course, list: [] };
            groups.push(g);
        }
        g.list.push(s);
    });
    $('#ufilters').innerHTML = `
        <div class="filterbar">
            <input id="uq" placeholder="Search name or email" autocomplete="off">
            <select id="uf-prog" class="ufilter" aria-label="Course">
                <option value="">All courses</option>
                ${meta.programs.map((p) => `<option value="${p.id}">${esc(p.code)}</option>`).join('')}
            </select>
            <select id="uf-year" class="ufilter" aria-label="Year level">
                <option value="">All years</option>
                ${Array.from({ length: longest }, (_, i) => `<option value="${i + 1}">${YR[i + 1]}</option>`).join('')}
            </select>
            <select id="uf-sec" class="ufilter" aria-label="Section">
                <option value="">All sections</option>
                ${groups.map((g) => `<optgroup label="${esc(g.course)}">${g.list.map((s) => `<option value="${s.id}">${esc(g.course)} section ${esc(s.code)}</option>`).join('')}</optgroup>`).join('')}
            </select>
            <select id="uf-type" class="ufilter" aria-label="Student type">
                <option value="">All types</option>
                ${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
            </select>
            <button class="btn" data-do="usearch">Search</button>
            <button class="btn2" data-do="uclear">Clear</button>
        </div>`;
}

function userQuery() {
    const params = new URLSearchParams();
    const add = (key, id) => {
        const el = document.getElementById(id);
        if (el && el.value) {
            params.set(key, el.value);
        }
    };
    add('q', 'uq');
    add('program_id', 'uf-prog');
    add('year', 'uf-year');
    add('section_id', 'uf-sec');
    add('type', 'uf-type');
    return params.toString();
}

async function users() {
    const list = await api('staff/users?' + userQuery());
    $('#ulist').innerHTML = list.length
        ? `<p class="mutedp">${list.length === 100 ? 'Showing the first 100 students. Use the filters to narrow the list.' : `${list.length} student${list.length === 1 ? '' : 's'}`}</p>
            <div class="scroll">
                <table>
                    <tbody>
                        ${list
                            .map(
                                (u) => `
                            <tr>
                                <td>${esc(u.full_name)}<br><small>${esc(u.email)}</small></td>
                                <td>${esc(u.program)}, ${YR[u.year_level] || ''}<br><small>${typeName(u.type)} &middot; ${SEM[u.sem] || ''}</small></td>
                                <td>
                                    <span class="rowtools">
                                        <button class="btn2 sm" data-do="sinfo" data-id="${u.id}">Info</button>
                                        <button class="btn2 sm" data-do="ureset" data-id="${u.id}">Reset enrollment</button>
                                        <button class="btn2 sm dangerline" data-do="udel" data-id="${u.id}" data-n="${esc(u.full_name)}">Delete</button>
                                    </span>
                                </td>
                            </tr>`,
                            )
                            .join('')}
                    </tbody>
                </table>
            </div>`
        : `<p class="empty">${userQuery() ? 'No students match these filters.' : 'There are no student accounts yet.'}</p>`;
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'uq') {
        users().catch((x) => toast(x.message, 1));
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'uq') {
        users().catch((x) => toast(x.message, 1));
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

    if (a === 'usearch') {
        return users().catch(x => toast(x.message, 1));
    }

    if (a === 'udel' && confirm('Delete ' + t.dataset.n + ' and everything they uploaded?')) {
        return run(async () => {
            await api('staff/users/' + id, { method: 'DELETE' });
            toast('Account deleted.');
            await users();
        });
    }

    if (a === 'ureset' && confirm("Clear this student's documents, sections and payment?")) {
        return run(async () => {
            await api('staff/users/' + id + '/reset', { method: 'POST' });
            toast('Enrollment reset.');
            await users();
        });
    }

    if (a === 'reset') {
        const sc = t.dataset.scope;
        if (!confirm(sc === 'all' ? 'Delete EVERY student account?' : 'Clear ALL enrollments, documents and payments?')) {
            return;
        }
        return run(async () => {
            const r = await api('staff/reset', { method: 'POST', body: { scope: sc, confirm: $('#rc').value } });
            toast('Done. ' + r.students + ' students affected.');
            await users();
        });
    }

    if (a === 'tset') {
        return run(async () => {
            const r = await api('staff/terms/active', { method: 'PUT', body: { code: id } });
            toast(r.copied ? `Semester opened. ${r.copied} sections were copied into it.` : 'Semester opened.');
            me = await api('me');
            await adminTab();
        });
    }

    if (a === 'tadd') {
        return run(async () => {
            await api('staff/terms', { method: 'POST', body: { code: $('#tm-c').value, label: $('#tm-l').value } });
            toast('Semester added.');
            await adminTab();
        });
    }

    // ----- Enrollment dates
    if (a === 'wedit') {
        return windowModal(id);
    }

    if (a === 'wsave') {
        const b = box();
        return run(async () => {
            await api('staff/windows/' + b.dataset.code, {
                method: 'PUT',
                body: { opens_at: b.querySelector('.wo').value, closes_at: b.querySelector('.wc').value },
            });
            closeBox();
            toast('Dates saved.');
            await renderWindows();
        });
    }

    // ----- Student accounts filters
    if (a === 'uclear') {
        document.querySelectorAll('#ufilters input, #ufilters select').forEach((el) => (el.value = ''));
        return users().catch((x) => toast(x.message, 1));
    }
});

document.addEventListener('change', (e) => {
    const input = e.target;
    if (input.matches('.ufilter')) {
        users().catch((x) => toast(x.message, 1));
    }
});
