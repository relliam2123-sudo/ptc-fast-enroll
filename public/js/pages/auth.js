// =====================================================================
// Log in, register, forgot password and lost account
// =====================================================================

async function authView(hint) {
    if (!progs.length) {
        progs = await fetch('/api/programs').then(r => r.json()).catch(() => []);
    }
    const reg = mode === 'register';
    const M = {
        login: ['Log in', 'Log in'],
        register: ['Create your account', 'Create account'],
        otp: ['Enter your code', 'Verify'],
        forgot: ['Reset your password', 'Send reset link'],
        reset: ['Choose a new password', 'Save password']
    }[mode];
    $('#main').innerHTML = `<div class="auth"><section class="pitch"><i class="pitchbg" aria-hidden="true"></i><img class="pitchlogo" src="logo.png" alt="" width="64" height="64"><small class="pitchtag">Pateros Technological College</small><h1>Enroll from your devices.<br>No lines. No paper.</h1><p>Upload your documents, reserve your sections and watch your enrollment move forward.</p><ul class="pitchlist"><li>Upload your requirements from your phone</li><li>Pick sections with no schedule conflicts</li><li>Pay at the Registrar Office and download your certificate</li></ul><a href="#" class="backbtn" data-do="gohome"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back to home</a></section>
  <form class="box"><h2>${M[0]}</h2>
  ${mode === 'otp' ? `<p class="note">A 6-digit code was sent${hint ? ' to ' + esc(hint) : ''}. If email is not set up yet, it is printed in the server window.</p><label>Code<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required></label>` : ''}
  ${mode === 'forgot' ? '<p class="note">Enter your account email and we will send a reset link.</p>' : ''}
  ${reg ? '<label>Full name<input name="name" autocomplete="name" required></label>' : ''}
  ${['login', 'register', 'forgot'].includes(mode) ? '<label>Email<input name="email" type="email" required autocomplete="email"></label>' : ''}
  ${['login', 'register', 'reset'].includes(mode) ? `<label>${mode === 'reset' ? 'New password' : 'Password'}<input name="password" type="password" required minlength="8" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></label>` : ''}
  ${reg ? `<label>Program<select name="program_id">${progs.map(p => `<option value="${p.id}">${esc(p.code)}: ${esc(p.name)}${p.years !== 4 ? ` (${p.years} year${p.years === 1 ? '' : 's'})` : ''}</option>`).join('')}</select></label>
  <label>Student type<select name="student_type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${k === 'regular' ? 'Regular student (already enrolled at PTC)' : v}</option>`).join('')}</select></label>
  <div class="standing" hidden><label>Year level<select name="year_level" disabled>${yearOptions(progs[0] ? progs[0].years : 4)}</select></label><label>Semester<select name="sem" disabled>${[1, 2, 3].map(i => `<option value="${i}">${SEM[i]}</option>`).join('')}</select></label><small>Tell us which year and semester you are in now.</small></div>
  <div class="stno" hidden><label>PTC student number<input name="student_no" maxlength="20" autocomplete="off" placeholder="For example 2023-00123" disabled></label><small>For students who are already enrolled at PTC. After you sign up you upload a photo of your school ID and the registrar checks it. If you already paid this semester you can show your receipt too.</small></div>
  <label>Backup email (optional, for password recovery)<input name="backup_email" type="email" autocomplete="off"></label>
  <label>Backup mobile number (optional)<input name="backup_mobile" inputmode="numeric" maxlength="11" placeholder="09XXXXXXXXX"></label>
  <label class="consent"><input type="checkbox" name="consent" required><span>I have read the <a href="#" data-do="privacy">Privacy Notice</a> and agree that PTC may collect and use my personal data for enrollment.</span></label>` : ''}
  <button class="btn" id="go">${M[1]}</button>
  <p>${mode === 'login' ? '<a href="#" id="swap">New here? Create an account</a><br><a href="#" data-do="forgot">Forgot your password?</a><br><a href="#" data-do="lost">Lost access to your account?</a>' : `<a href="#" id="swap">${reg ? 'Already have an account? Log in' : 'Back to log in'}</a>`}</p></form></div>`;
}

// ---------- Events ----------
const signIn = async (t) => {
    token = t;
    localStorage.setItem('t', t);
    mode = 'login';
    render();
};

document.addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    busy($('#go'), async () => {
        if (mode === 'forgot') {
            await api('forgot', { method: 'POST', body: { email: f.email } });
            toast('If that email has an account, a reset link is on its way.');
            mode = 'login';
            return authView();
        }
        if (mode === 'reset') {
            await api('reset', { method: 'POST', body: { token: resetTok, password: f.password } });
            toast('Password changed. Log in with it.');
            resetTok = null;
            history.replaceState(null, '', location.pathname);
            mode = 'login';
            return authView();
        }
        if (mode === 'otp') {
            const r = await api('login/otp', { method: 'POST', body: { challenge, code: f.code } });
            return signIn(r.token);
        }
        const r = await api(mode, { method: 'POST', body: mode === 'login' ? { email: f.email, password: f.password } : f });
        if (r.otp) {
            challenge = r.challenge;
            mode = 'otp';
            return authView(r.hint);
        }
        signIn(r.token);
    });
});

// Shows the year and semester boxes (not for new students) and the student number (regular students).
function toggleStanding(type) {
    const standing = document.querySelector('.standing');
    if (standing) {
        standing.hidden = type === 'new';
        standing.querySelectorAll('select').forEach((s) => (s.disabled = type === 'new'));
    }
    const number = document.querySelector('.stno');
    if (number) {
        number.hidden = type !== 'regular';
        number.querySelectorAll('input').forEach((input) => {
            input.disabled = type !== 'regular';
            input.required = type === 'regular';
        });
    }
}

// The year list follows the length of the chosen course.
function rebuildYears(programId) {
    const select = document.querySelector('select[name=year_level]');
    const program = progs.find((p) => String(p.id) === String(programId));
    if (!select || !program) {
        return;
    }
    const keep = +select.value;
    select.innerHTML = yearOptions(program.years, keep <= program.years ? keep : 1);
}

function lostModal() {
    popup(`
        <div class="box wide">
            <div class="mh">
                <div>
                    <h2>Lost access to your account?</h2>
                    <small>The registrar checks who you are, then sends a link to set a new password.</small>
                </div>
                <button class="x" data-do="close" aria-label="Close">&times;</button>
            </div>
            <p class="note">Bring your school ID to the Registrar Office. Sending this form first makes it faster.</p>
            <label>Full name<input class="lf-name" maxlength="100" autocomplete="name"></label>
            <div class="grid2">
                <label>PTC student number <small>(if you know it)</small><input class="lf-no" maxlength="20" autocomplete="off"></label>
                <label>Course
                    <select class="lf-prog">
                        <option value="">Not sure</option>
                        ${progs.map((p) => `<option value="${p.id}">${esc(p.code)}</option>`).join('')}
                    </select>
                </label>
            </div>
            <label>Old email you used <small>(if you remember it)</small><input class="lf-old" type="email" autocomplete="off"></label>
            <div class="grid2">
                <label>Email where we can reach you<input class="lf-mail" type="email" autocomplete="email"></label>
                <label>Mobile number <small>(optional)</small><input class="lf-mob" inputmode="numeric" maxlength="11" placeholder="09XXXXXXXXX"></label>
            </div>
            <label>Anything else we should know <small>(optional)</small><textarea class="lf-note" rows="3" maxlength="300"></textarea></label>
            <div class="mf">
                <button class="btn" data-do="lostsend">Send request</button>
                <button class="link" data-do="close">Cancel</button>
            </div>
        </div>`);
}

document.addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    busy($('#go'), async () => {
        if (mode === 'forgot') {
            await api('forgot', { method: 'POST', body: { email: f.email } });
            toast('If that email has an account, a reset link is on its way.');
            mode = 'login';
            return authView();
        }
        if (mode === 'reset') {
            await api('reset', { method: 'POST', body: { token: resetTok, password: f.password } });
            toast('Password changed. Log in with it.');
            resetTok = null;
            history.replaceState(null, '', location.pathname);
            mode = 'login';
            return authView();
        }
        if (mode === 'otp') {
            const r = await api('login/otp', { method: 'POST', body: { challenge, code: f.code } });
            return signIn(r.token);
        }
        const r = await api(mode, { method: 'POST', body: mode === 'login' ? { email: f.email, password: f.password } : f });
        if (r.otp) {
            challenge = r.challenge;
            mode = 'otp';
            return authView(r.hint);
        }
        signIn(r.token);
    });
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

    if (t.id === 'swap') {
        mode = mode === 'login' ? 'register' : 'login';
        return authView();
    }

    if (a === 'gologin') {
        mode = 'login';
        return authView();
    }

    if (a === 'goreg') {
        mode = 'register';
        return authView();
    }

    if (a === 'gohome') {
        mode = 'home';
        return homeView();
    }

    if (a === 'forgot') {
        mode = 'forgot';
        return authView();
    }

    // ----- Log in page
    if (a === 'lost') {
        return lostModal();
    }

    if (a === 'lostsend') {
        const b = box();
        return run(async () => {
            await api('account-help', {
                method: 'POST',
                body: {
                    name: b.querySelector('.lf-name').value,
                    student_no: b.querySelector('.lf-no').value,
                    program_id: b.querySelector('.lf-prog').value,
                    old_email: b.querySelector('.lf-old').value,
                    contact_email: b.querySelector('.lf-mail').value,
                    contact_mobile: b.querySelector('.lf-mob').value,
                    note: b.querySelector('.lf-note').value,
                },
            });
            closeBox();
            toast('Request sent. The registrar will contact you.');
        });
    }
});

document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'student_type') {
        toggleStanding(t.value);
    }
});

document.addEventListener('change', (e) => {
    const input = e.target;
    if (input.name === 'program_id') {
        rebuildYears(input.value);
    }
});
