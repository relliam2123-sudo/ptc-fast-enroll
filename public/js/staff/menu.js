// =====================================================================
// Staff side menu, which tabs a person may open, and the numbers on the tabs
// =====================================================================

// ---------- Staff ----------
const STAB = {
    overview: 'Overview',
    review: 'Review',
    verify: 'Verification',
    records: 'Records',
    sections: 'Sections',
    payments: 'Payments',
    requirements: 'Requirements',
    curriculum: 'Curriculum',
    announcements: 'Announcements',
    admin: 'Admin tools',
    staff: 'Staff accounts',
    console: 'Console'
};

const TABS = () => ({
    overview: overviewTab,
    review: reviewTab,
    verify: verifyTab,
    records: recordsTab,
    sections: sectionsTab,
    payments: payTab,
    requirements: requirementsTab,
    curriculum: curriculumTab,
    announcements: announcementsTab,
    admin: adminTab,
    staff: staffTab,
    console: consoleTab
});

const BADGE_TABS = ['review', 'verify', 'payments'];

async function staffView() {
    removeBottomNav();
    if (!me.perms.length) {
        $('#main').innerHTML = '<div class="c"><h3>No access yet</h3><p>Your account has no permissions. Ask the Program Head or Super Admin.</p></div>';
        return;
    }
    const tabs = Object.entries(STAB).filter(([k]) => tabAllowed(k));
    if (!tabs.some(([k]) => k === stab)) {
        stab = tabs[0][0];
    }
    if (!$('#spanel')) {
        $('#main').innerHTML = `
            <section class="hero">
                <h1>Staff dashboard</h1>
                <p>${esc(me.full_name)}, ${ROLE[me.role]}${me.semester ? ` &middot; ${esc(me.semester)}` : ''}</p>
            </section>
            <div class="staffwrap">
                <nav class="sidenav" id="stabs" role="tablist" aria-label="Staff menu"></nav>
                <div class="panel" id="spanel"></div>
            </div>`;
    }
    $('#stabs').innerHTML = tabs
        .map(([k, v]) => `<button role="tab" data-stab="${k}" aria-selected="${k === stab}">${navIcon(k)}<span>${v}</span>${BADGE_TABS.includes(k) ? `<b class="badge" data-badge="${k}" hidden></b>` : ''}</button>`)
        .join('');
    refreshBadges();
    const p = $('#spanel');
    p.classList.add('busy');
    try {
        await TABS()[stab]();
    } catch (e) {
        toast(e.message, 1);
    } finally {
        p.classList.remove('busy');
        enter(p);
    }
}

const TAB_RULES = {
    overview: null,
    records: 'review',
    verify: ['review', 'payments'],
    curriculum: 'admin',
    requirements: ['review', 'fees', 'admin'],
    announcements: ['review', 'admin'],
};

function tabAllowed(key) {
    if (!(key in TAB_RULES)) {
        return me.perms.includes(key);
    }
    const rule = TAB_RULES[key];
    if (rule === null) {
        return true;
    }
    const needed = Array.isArray(rule) ? rule : [rule];
    return needed.some((p) => me.perms.includes(p));
}

// Small numbers on the Review and Payments tabs show what is waiting.
async function refreshBadges() {
    try {
        const counts = await api('staff/counts');
        document.querySelectorAll('[data-badge]').forEach((badge) => {
            const n = counts[badge.dataset.badge] || 0;
            badge.textContent = n > 99 ? '99+' : n;
            badge.hidden = n === 0;
        });
    } catch (e) {
        // Badges are optional. Ignore any problem.
    }
}
