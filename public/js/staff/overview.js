// =====================================================================
// Staff Overview tab: numbers, charts and recent activity
// =====================================================================

async function overviewTab() {
    const isAdmin = me.perms.includes('admin');
    const canSeeLog = isAdmin || me.perms.includes('review');

    const [notices, counts, stats, audit] = await Promise.all([
        api('announcements/mine').catch(() => []),
        api('staff/counts').catch(() => ({ review: 0, payments: 0 })),
        isAdmin ? api('staff/analytics') : Promise.resolve(null),
        canSeeLog ? api('staff/audit').catch(() => []) : Promise.resolve(null),
    ]);

    const cards = [];
    if (isAdmin || me.perms.includes('review')) {
        cards.push(kpi('Documents waiting', counts.review, 'to review', counts.review ? 'warn' : ''));
    }
    if (isAdmin || me.perms.includes('payments')) {
        cards.push(kpi('Cash payment codes', counts.payments, 'waiting for cash', counts.payments ? 'warn' : ''));
    }
    if (stats) {
        const seatsTaken = stats.seats.reduce((a, r) => a + +r.taken, 0);
        const seatsTotal = stats.seats.reduce((a, r) => a + +r.capacity, 0);
        cards.push(kpi('Students', stats.totals.students, 'registered'));
        cards.push(kpi('Collected', php(stats.totals.collected), stats.totals.paid + ' paid this semester', 'ok'));
        cards.push(kpi('Seats filled', seatsTaken + '/' + seatsTotal, seatsTotal ? Math.round((seatsTaken / seatsTotal) * 100) + '% of all seats' : 'No sections yet'));
    }

    const links = [
        ['review', 'Review documents'],
        ['payments', 'Confirm cash payments'],
        ['sections', 'Manage sections'],
        ['requirements', 'Documents and fees'],
        ['announcements', 'Post an announcement'],
    ].filter(([key]) => tabAllowed(key));

    let html = cards.length ? `<div class="kpis">${cards.join('')}</div>` : '';

    if (links.length) {
        html += `
            <div class="c quick">
                <div class="chead"><div><h3>Go to</h3><p class="mutedp">The things you do most.</p></div></div>
                <div class="row left">
                    ${links.map(([key, label]) => `<button class="btn2" data-stab="${key}">${esc(label)}</button>`).join('')}
                </div>
            </div>`;
    }

    if (stats) {
        html += analyticsHTML(stats);
    }

    html += `
        <div class="cols">
            <div class="c">
                <div class="chead"><div><h3>Announcements</h3><p class="mutedp">What students and staff see.</p></div></div>
                ${noticesHTML(notices)}
            </div>
            ${audit ? activityCard(audit) : ''}
        </div>`;

    $('#spanel').innerHTML = html;
}

function analyticsHTML(s) {
    const t = s.totals;
    const funnel = [
        { label: 'Registered', value: t.students, color: PALETTE[2] },
        { label: 'Reserved sections', value: t.reserved, color: PALETTE[1] },
        { label: 'Paid and enrolled', value: t.paid, color: PALETTE[0] },
    ];
    const docColors = { approved: 'var(--ok)', pending: 'var(--warn)', rejected: 'var(--bad)' };
    const docNames = { approved: 'Approved', pending: 'Waiting', rejected: 'Rejected' };

    const typeParts = s.byType.map((x, i) => ({ label: typeName(x.type), value: x.n, color: PALETTE[i % PALETTE.length] }));
    const docParts = s.docs.map((x) => ({ label: docNames[x.status] || x.status, value: x.n, color: docColors[x.status] }));
    const years = [1, 2, 3, 4].map((y) => (s.byYear.find((r) => r.year_level === y) || { n: 0 }).n);

    const seatRows = s.seats.map((r) => ({
        label: r.course,
        value: +r.taken,
        max: Math.max(1, +r.capacity),
        text: `${r.taken}/${r.capacity}`,
        color: +r.taken >= +r.capacity ? 'var(--bad)' : '',
    }));
    const shortDays = s.days.map((d) => d.slice(5));
    const sum = (list) => list.reduce((a, b) => a + b, 0);

    return `
        <div class="cols">
            <div class="c">
                <div class="chead"><div><h3>Enrollment progress</h3><p class="mutedp">${esc(s.term)}</p></div></div>
                ${hbars(funnel, { max: Math.max(1, t.students) })}
            </div>
            <div class="c">
                <div class="chead"><div><h3>Students by year level</h3></div></div>
                ${columns(years, ['1st', '2nd', '3rd', '4th'], PALETTE[0])}
            </div>
        </div>

        <div class="c">
            <div class="chead">
                <div><h3>Enrollment by program</h3><p class="mutedp">Green is paid, yellow is reserved but not paid yet.</p></div>
            </div>
            <div class="progtable">
                ${s.byProgram
                    .map((p) => {
                        const paidWidth = p.students ? (p.paid / p.students) * 100 : 0;
                        const reservedWidth = p.students ? (Math.max(0, p.reserved - p.paid) / p.students) * 100 : 0;
                        return `
                    <div class="progrow">
                        <b>${esc(p.program)}</b>
                        <div class="stackbar">
                            <i style="width:${paidWidth}%;background:${PALETTE[0]}" title="Paid"></i>
                            <i style="width:${reservedWidth}%;background:${PALETTE[1]}" title="Reserved"></i>
                        </div>
                        <small>${p.students} registered, ${p.reserved} reserved, ${p.paid} paid</small>
                    </div>`;
                    })
                    .join('')}
            </div>
        </div>

        <div class="cols">
            <div class="c">
                <div class="chead"><div><h3>Student types</h3></div></div>
                ${donut(typeParts, 'students')}
            </div>
            <div class="c">
                <div class="chead"><div><h3>Documents</h3></div></div>
                ${donut(docParts, 'documents')}
            </div>
        </div>

        <div class="cols">
            <div class="c">
                <div class="chead"><div><h3>Section seats</h3><p class="mutedp">Seats taken per subject. Red means full.</p></div></div>
                <div class="scrollbox">${hbars(seatRows)}</div>
            </div>
            <div class="c">
                <div class="chead">
                    <div><h3>Last 14 days</h3><p class="mutedp">${esc(shortDays[0])} to ${esc(shortDays[shortDays.length - 1])}</p></div>
                </div>
                <div class="trend"><span>New accounts</span>${spark(s.activity.signups, PALETTE[2])}<b>${sum(s.activity.signups)}</b></div>
                <div class="trend"><span>Documents uploaded</span>${spark(s.activity.uploads, PALETTE[1])}<b>${sum(s.activity.uploads)}</b></div>
                <div class="trend"><span>Payments confirmed</span>${spark(s.activity.payments, PALETTE[0])}<b>${sum(s.activity.payments)}</b></div>
            </div>
        </div>`;
}

function activityCard(list) {
    return `
        <div class="c log">
            <div class="chead">
                <div><h3>Recent activity</h3><p class="mutedp">The latest ${list.length} actions.</p></div>
                <div class="rowtools">
                    <button class="btn2 sm" data-do="expact">Export CSV</button>
                    ${me.role === 'super_admin' ? '<button class="btn2 sm dangerline" data-do="clog">Clear history</button>' : ''}
                </div>
            </div>
            <div class="actlist">
                ${
                    list.length
                        ? list
                              .map(
                                  (a) => `
                    <div class="actrow">
                        <i class="dot"></i>
                        <div><b>${esc(a.full_name)}</b> ${esc(a.action)} ${esc(a.detail)}<small>${dt(a.created_at)}</small></div>
                    </div>`,
                              )
                              .join('')
                        : '<p class="empty">No activity yet.</p>'
                }
            </div>
        </div>`;
}

async function exportActivity() {
    const res = await fetch('/api/staff/audit/export', { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) {
        throw Error('Could not export the activity log.');
    }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'activity-log.csv';
    link.click();
    URL.revokeObjectURL(url);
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

    if (a === 'clog' && confirm('Clear the whole activity history? This cannot be undone.')) {
        return run(async () => {
            await api('staff/audit', { method: 'DELETE' });
            toast('History cleared. A copy was saved in the backups folder.');
            await TABS()[stab]();
        });
    }

    if (a === 'expact') {
        return run(exportActivity);
    }
});
