// =====================================================================
// Front page: requirements, steps, enrollment status and announcements
// =====================================================================

// ---------- Public pages ----------
const reqHTML = () => `<div class="reqs">${[['Requirements for new students', REQS.new], ['Requirements for transferee students', REQS.transferee], ['Old students who are new to this site', REQS.regular]].map(([t, l]) => `<div class="c reqcard"><h3>${t}</h3><p class="mutedp">Remember and take note of these requirements for your application.</p><ul class="checks">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>`;

const processHTML = () => `<div class="flow">${FLOW.map(([t, s], i) => `<details ${i ? '' : 'open'}><summary>${t}</summary><ol class="stp">${s.map(([o, d]) => `<li><b>${o}:</b> ${d}</li>`).join('')}</ol></details>`).join('')}<p class="mutedp">Fast-Enroll takes care of sending your documents, fee assessment, your cash payment code and your Certificate of Registration online. The other offices are visited in person.</p></div>`;

function homeView() {
    homeViewBase();
    loadPublicInfo();
}

function homeViewBase() {
    const steps = [
        ['Create your account', 'Choose your student type and accept the Privacy Notice.'],
        ['Upload your requirements', 'Photos or PDFs, 5 MB each. The registrar reviews them.'],
        ['Reserve your sections', 'Pick one section per subject. Conflicts are blocked for you.'],
        ['Pay in cash', 'Get a payment code and pay at the Registrar Office.'],
        ['Get your certificate', 'Download your Certificate of Registration with a QR code.']
    ];
    $('#main').innerHTML = `<section class="home"><img class="bannerimg" src="banner.jpg" alt="Pateros Technological College building" width="1400" height="615" decoding="async" onerror="this.hidden=true">
  <div class="intro"><h1>Enroll from your devices.</h1><p>Send your requirements, choose your sections and follow your enrollment from your phone, tablet or computer. No paper forms.</p><div class="row"><button class="btn" data-do="goreg">Create account</button><button class="btn2" data-do="gologin">Log in</button></div></div>
  <div id="pubwin"></div><div id="pubnotes"></div>
  <section class="hsec"><div class="hhead"><h2>How Fast-Enroll works</h2><p>Five steps from sign-up to your certificate.</p></div><ol class="how5">${steps.map(([t, d], i) => `<li><span class="num">${i + 1}</span><b>${t}</b><small>${d}</small></li>`).join('')}</ol></section>
  <section class="hsec"><div class="hhead"><h2>Requirements</h2><p>Prepare these before you start.</p></div>${reqHTML()}</section>
  <section class="hsec"><div class="hhead"><h2>Step-by-step enrollment process</h2><p>The offices you visit, in order, for each type of student.</p></div>${processHTML()}</section></section>`;
}

// Front page: the enrollment status and the public announcements.
async function loadPublicInfo() {
    const winBox = $('#pubwin');
    const noteBox = $('#pubnotes');
    if (!winBox || !noteBox) {
        return;
    }
    try {
        const info = await fetch('/api/public/enrollment').then((r) => r.json());
        if (info && info.semester && $('#pubwin')) {
            const dates = [];
            if (info.opens) {
                dates.push('Opens ' + dt(info.opens));
            }
            if (info.closes) {
                dates.push('Closes ' + dt(info.closes));
            }
            $('#pubwin').innerHTML = `
                <div class="c wininfo ${info.open ? 'isopen' : 'isclosed'}">
                    <div>
                        <small>Now enrolling</small>
                        <h3>${esc(info.semester)}</h3>
                        <p>${dates.length ? dates.join(' &middot; ') : 'No enrollment dates have been set.'}</p>
                    </div>
                    <span class="chip ${info.open ? 'ok' : 'bad'}">${info.open ? 'Enrollment is open' : 'Enrollment is closed'}</span>
                </div>`;
        }
    } catch (e) {
        // The front page works without it.
    }
    try {
        const list = await fetch('/api/announcements').then((r) => r.json());
        if (Array.isArray(list) && list.length && $('#pubnotes')) {
            $('#pubnotes').innerHTML = `
                <section class="hsec">
                    <div class="hhead"><h2>Announcements</h2><p>The latest from the registrar.</p></div>
                    ${noticesHTML(list)}
                </section>`;
        }
    } catch (e) {
        // The front page works without it.
    }
}
