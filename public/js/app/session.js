// =====================================================================
// Log out, choose what to show, load the logged in user, reload
// =====================================================================

function logout() {
    localStorage.removeItem('t');
    token = null;
    me = null;
    mode = 'home';
    tab = 'home';
    stab = 'overview';
    render();
}

function render() {
    removeBottomNav();
    $('#out').hidden = $('#acct').hidden = !token;
    $('#hl').hidden = !!token;
    if (token) {
        return load();
    }
    mode === 'home' ? homeView() : authView();
}

async function load() {
    try {
        me = await api('me');
        if (me.staff) {
            return staffView();
        }
        docs = await api('documents');
        secs = await api('sections');
        pick = new Set(me.section_ids);
        studentView();
    } catch (e) {
        if (token) {
            toast(e.message, 1);
        }
    }
}

// Refresh without a full page reload; used after actions and by the automatic refresh below.
async function reload() {
    const prev = me ? me.stage : 0;
    me = await api('me');
    docs = await api('documents');
    secs = await api('sections');
    if (!(tab === 'sections' && me.stage === prev)) {
        pick = new Set(me.section_ids);
    }
    if ($('#hero')) {
        $('#hero').innerHTML = heroHTML();
    } else {
        studentView();
    }
    panel();
    if (prev && me.stage !== prev) {
        toast('Your enrollment is now: ' + me.stages[me.stage - 1]);
    }
}
