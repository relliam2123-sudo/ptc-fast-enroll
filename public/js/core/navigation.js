// =====================================================================
// Top buttons and tabs: dark mode, log out, student tabs, staff menu, privacy, close window
// =====================================================================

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

    if (t.id === 'theme') {
        return setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    }

    if (t.id === 'out') {
        return logout();
    }

    if (t.dataset.tab) {
        tab = t.dataset.tab;
        enter($('#panel'));
        return panel();
    }

    if (t.dataset.stab) {
        stab = t.dataset.stab;
        lastSig = null;
        return staffView();
    }

    if (a === 'acct') {
        return profileModal();
    }

    if (a === 'close') {
        return t.closest('.modal').remove();
    }

    if (a === 'privacy') {
        return privacyModal();
    }
});
