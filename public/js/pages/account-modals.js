// =====================================================================
// Privacy notice and profile windows
// =====================================================================

// ---------- Privacy, profile, footer ----------
function privacyModal() {
    const I = p => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    const rows = [
        [
            "Data we collect",
            "Your name, email, program, student type, optional backup contact, admission documents, and your enrollment, payment and sign-in records.",
            I('<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>')
        ],
        [
            "Why we need it",
            "To check your documents, place you in sections, record your cash payment, issue your Certificate of Registration and contact you about your enrollment.",
            I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')
        ],
        [
            "Who can see it",
            "Only staff whose work needs it: the Registrar for documents and payments, the Program Head or Super Admin for accounts and sections. Nothing is sold or shared outside the college.",
            I('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>')
        ],
        [
            "How it is protected",
            "Passwords are one-way hashed, uploaded files are private, staff sign in with a one-time code, and staff actions are logged.",
            I('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>')
        ],
        [
            "Your rights",
            "See and correct your data in Profile settings, object to its use, delete your account, or complain to the National Privacy Commission.",
            I('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>')
        ]
    ];
    popup(`<div class="box wide priv"><div class="pimg"><img src="${PRIVIMG}" alt="A golden padlock resting on a keyboard" onerror="this.parentNode.classList.add('noimg');this.remove()"><span>Photo: Towfiqu barbhuiya on Unsplash</span></div>
  <div class="phead"><div class="shield">${I('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>')}</div><div><h2>Privacy Notice</h2><small>How PTC Fast-Enroll handles your personal data (Data Privacy Act of 2012, RA 10173)</small></div><button class="x" data-do="close" aria-label="Close">&times;</button></div>
  <div class="pgrid">${rows.map(r => `<div class="pcard"><div class="pic">${r[2]}</div><div class="ptext"><h3>${r[0]}</h3><p>${r[1]}</p></div></div>`).join('')}</div>
  <div class="mf"><button class="btn" data-do="close">I understand</button></div></div>`);
}

async function profileModal() {
    let p;
    try {
        p = await api('profile');
    } catch (e) {
        return toast(e.message, 1);
    }
    const st = !me.staff;
    const el = popup(`<div class="box wide"><div class="mh"><div><h2>Profile settings</h2><small>${esc(p.full_name)}${me.staff ? ', ' + ROLE[me.role] : ''}</small></div><button class="x" data-do="close" aria-label="Close">&times;</button></div>
  <form data-f="info"><h3>Personal information</h3><label>Full name<input name="full_name" value="${esc(p.full_name)}" required></label>
  <label>Email${me.staff ? ' (your login codes are sent here)' : ''}<input name="email" type="email" value="${esc(p.email)}" required></label>
  <label>Current password <small>(only needed to change your email)</small><input name="current" type="password" autocomplete="current-password"></label><button class="btn">Save profile</button></form>
  ${st ? `<form data-f="backup"><h3>Backup contact</h3><label>Backup email<input name="be" type="email" value="${esc(p.backup_email || '')}"></label><label>Backup mobile number<input name="bm" inputmode="numeric" maxlength="11" placeholder="09XXXXXXXXX" value="${esc(p.backup_mobile || '')}"></label><button class="btn">Save backup contact</button></form>` : ''}
  <form data-f="pw"><h3>Change password</h3><label>Current password<input name="cur" type="password" autocomplete="current-password" required></label><label>New password (8+ characters)<input name="nw" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn">Save password</button></form>
  ${st ? '<div class="c danger-zone" style="margin-top:18px"><h3>Delete my account</h3><p><small>This removes your account, documents, sections and payments.</small></p><button class="btn danger" data-do="delme">Delete my account</button></div>' : ''}</div>`);
    el.addEventListener('submit', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        const f = Object.fromEntries(new FormData(ev.target));
        const k = ev.target.dataset.f;
        busy(ev.submitter || ev.target.querySelector('.btn'), async () => {
            if (k === 'info') {
                await api('profile', { method: 'PUT', body: {
                        full_name: f.full_name,
                        email: f.email,
                        current: f.current
                    } });
            }
            if (k === 'backup') {
                await api('backup-contact', { method: 'PUT', body: { backup_email: f.be, backup_mobile: f.bm } });
            }
            if (k === 'pw') {
                await api('password', { method: 'POST', body: { current: f.cur, next: f.nw } });
                ev.target.reset();
            }
            toast('Saved.');
            if (k === 'info') {
                me = await api('me');
                if (!me.staff) {
                    await reload();
                }
            }
        });
    });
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

    if (a === 'delme') {
        if (!confirm('Delete your account and everything you uploaded? This cannot be undone.')) {
            return;
        }
        const pw = prompt('Type your password to confirm');
        if (!pw) {
            return;
        }
        return run(async () => {
            await api('delete-me', { method: 'POST', body: { password: pw } });
            document.querySelectorAll('.modal').forEach(m => m.remove());
            toast('Your account was deleted.');
            logout();
        });
    }
});
