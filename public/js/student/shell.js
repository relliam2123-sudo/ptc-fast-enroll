// =====================================================================
// Student page: progress bar, tabs, phone bottom menu
// =====================================================================

// ---------- Student ----------
const heroHTML = () => `<h1>Hi, ${esc(me.full_name.split(' ')[0])}</h1><p>${esc(me.program)}, ${typeName(me.student_type)} &middot; ${YR[me.year_level] || '1st Year'}, ${SEM[me.sem] || '1st Semester'}${me.semester ? ` &middot; Enrolling: ${esc(me.semester)}` : ''}</p>
  <ol class="steps" aria-label="Enrollment progress">${me.stages.map((s, i) => `<li class="${i + 1 < me.stage || me.stage === 6 ? 'done' : i + 1 === me.stage ? 'now' : ''}">${s}</li>`).join('')}</ol><p class="hint">${stageHint()}</p>${me.retakes && me.retakes.length ? `<p class="hint warnhint">You are an irregular student until you retake: ${me.retakes.map(r => esc(r.code)).join(', ')}. You cannot move up a year until you pass ${me.retakes.length > 1 ? 'them' : 'it'}.</p>` : ''}`;

function studentView() {
    $('#main').innerHTML = `<section class="hero" id="hero">${heroHTML()}</section>
  <div class="tabs" role="tablist">${studentTabs().map(([k, v]) => `<button role="tab" data-tab="${k}">${v}</button>`).join('')}</div><div class="panel" id="panel"></div>`;
    renderBottomNav();
    panel();
}

function panel() {
    document.querySelectorAll('.tabs button,.bottomnav button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    ({
        home: homeTab,
        docs: docsPanel,
        sections: secsPanel,
        pay: payPanel,
        dash: dashPanel,
        guide: guidePanel
    }[tab] || homeTab)();
}

function studentTabs() {
    return [
        ['home', 'Home'],
        ['docs', 'Documents'],
        ['sections', 'Sections'],
        ['pay', 'Payment'],
        ['dash', 'My enrollment'],
        ['guide', 'Guide'],
    ];
}

// The bottom menu is only visible on phones (see the CSS).
function renderBottomNav() {
    document.querySelector('.bottomnav')?.remove();
    const items = [
        ['home', 'Home'],
        ['docs', 'Documents'],
        ['sections', 'Sections'],
        ['pay', 'Payment'],
        ['dash', 'Me'],
    ];
    const nav = document.createElement('nav');
    nav.className = 'bottomnav';
    nav.setAttribute('aria-label', 'Student menu');
    nav.innerHTML = items
        .map(
            ([key, label]) => `
            <button data-tab="${key}" aria-selected="${key === tab}">
                ${navIcon(key)}<span>${label}</span>
            </button>`,
        )
        .join('');
    document.body.append(nav);
}

function removeBottomNav() {
    document.querySelector('.bottomnav')?.remove();
}

// The sentence under the progress bar. Regular students waiting for their ID check get their own message.
function stageHint() {
    const v = me.verification;
    if (v && v.status !== 'approved') {
        if (v.status === 'rejected') {
            return 'Your ID needs changes. Upload a clearer or correct file.';
        }
        return v.has_id
            ? 'The registrar is checking your ID. You can choose sections once it is approved.'
            : 'Upload your school ID or latest Certificate of Registration so the registrar can verify you.';
    }
    return HINT[me.stage - 1];
}
