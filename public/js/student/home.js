// =====================================================================
// Student Home tab
// =====================================================================

async function homeTab() {
    let notices = [];
    try {
        notices = await api('announcements/mine');
    } catch (e) {
        // Announcements are optional.
    }
    if (tab !== 'home') {
        return;
    }

    const nextStep = [
        ['docs', 'Go to Documents'],
        ['docs', 'Check Documents'],
        ['docs', 'Check Documents'],
        ['sections', 'Choose sections'],
        ['pay', 'Get payment code'],
        ['dash', 'See my enrollment'],
    ][me.stage - 1];

    const units = secs.filter((s) => me.section_ids.includes(s.id)).reduce((a, s) => a + s.units, 0);
    const win = me.enrollment || {};
    const renew = docs.filter((d) => d.status === 'expired');

    $('#panel').innerHTML = `
        ${verifyCardHTML()}
        <div class="hometop">
            <div class="c nextcard">
                <h3>Your next step</h3>
                <p>${esc(stageHint())}</p>
                ${
                    renew.length
                        ? `<p class="note">A new semester or school year started. Upload these again: ${renew.map((d) => esc(d.label)).join(', ')}.</p>`
                        : ''
                }
                <button class="btn auto" data-tab="${nextStep[0]}">${nextStep[1]}</button>
            </div>
            <div class="kpis">
                ${kpi('Progress', me.stage + ' of 6', me.stages[me.stage - 1])}
                ${kpi('Units reserved', units, 'of ' + me.max_units + ' allowed')}
                ${kpi('Semester', esc((me.semester || '-').split(',')[0]), YR[me.year_level] + ', ' + SEM[me.sem])}
            </div>
        </div>
        ${
            win.opens || win.closes
                ? `<div class="c datesbar">
                        <h3>Enrollment dates</h3>
                        <p>${win.opens ? 'Opens ' + dt(win.opens) : ''}${win.opens && win.closes ? ' &middot; ' : ''}${win.closes ? 'Closes ' + dt(win.closes) : ''}</p>
                        ${win.message ? `<p class="rem">${esc(win.message)}</p>` : '<p class="mutedp">Enrollment is open now.</p>'}
                    </div>`
                : ''
        }
        <div class="c">
            <div class="chead">
                <div><h3>Announcements</h3><p class="mutedp">News for students.</p></div>
            </div>
            ${noticesHTML(notices)}
        </div>
        <div class="c" style="margin-top:12px">
            <div class="chead">
                <div><h3>New here?</h3><p class="mutedp">See the requirements and the step-by-step process for your student type.</p></div>
                <button class="btn2 sm" data-tab="guide">Open the guide</button>
            </div>
        </div>`;
}
