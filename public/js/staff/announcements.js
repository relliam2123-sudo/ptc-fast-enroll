// =====================================================================
// Staff Announcements tab
// =====================================================================

async function announcementsTab() {
    const list = await api('staff/announcements');
    const audience = { all: 'Everyone', students: 'Students', staff: 'Staff' };
    window.noticeCache = list;
    $('#spanel').innerHTML = `
        <div class="c">
            <div class="chead">
                <div>
                    <h3>Announcements</h3>
                    <p class="mutedp">Post enrollment dates, reminders and news. Notices for everyone also show on the front page.</p>
                </div>
                <button class="btn sm" data-do="nnew">+ New announcement</button>
            </div>
            ${
                list.length
                    ? `<div class="rows">
                        ${list
                            .map(
                                (n) => `
                            <div class="listrow">
                                <div>
                                    <b>${n.pinned ? '<span class="pin">Pinned</span> ' : ''}${esc(n.title)}</b>
                                    <small>${esc(audience[n.audience])} &middot; by ${esc(n.author || 'staff')} &middot; ${dt(n.created_at)}${n.expires_at ? ' &middot; until ' + dt(n.expires_at) : ''}</small>
                                    <p>${esc(n.body).slice(0, 180)}${n.body.length > 180 ? '...' : ''}</p>
                                </div>
                                <div class="rowtools">
                                    <button class="btn2 sm" data-do="nedit" data-id="${n.id}">Edit</button>
                                    <button class="btn2 sm dangerline" data-do="ndel" data-id="${n.id}">Delete</button>
                                </div>
                            </div>`,
                            )
                            .join('')}
                    </div>`
                    : '<p class="empty">No announcements yet. Press New announcement.</p>'
            }
        </div>`;
}

function noticeModal(n) {
    const item = n || { title: '', body: '', audience: 'all', pinned: 0, expires_at: '' };
    popup(`
        <div class="box wide" data-id="${n ? n.id : ''}">
            <div class="mh">
                <div><h2>${n ? 'Edit announcement' : 'New announcement'}</h2></div>
                <button class="x" data-do="close" aria-label="Close">&times;</button>
            </div>
            <label>Title<input class="nt" maxlength="120" value="${esc(item.title)}"></label>
            <label>Message<textarea class="nb" rows="5" maxlength="2000">${esc(item.body)}</textarea></label>
            <div class="grid2">
                <label>Who sees it
                    <select class="na">
                        <option value="all" ${item.audience === 'all' ? 'selected' : ''}>Everyone (also the front page)</option>
                        <option value="students" ${item.audience === 'students' ? 'selected' : ''}>Students only</option>
                        <option value="staff" ${item.audience === 'staff' ? 'selected' : ''}>Staff only</option>
                    </select>
                </label>
                <label>Hide after <small>(optional)</small>
                    <input class="ne" type="datetime-local" value="${localInput(item.expires_at)}">
                </label>
            </div>
            <label class="inl"><input type="checkbox" class="np" ${item.pinned ? 'checked' : ''}> Pin to the top</label>
            <div class="mf">
                <button class="btn" data-do="nsave">${n ? 'Save announcement' : 'Post announcement'}</button>
                <button class="link" data-do="close">Cancel</button>
            </div>
        </div>`);
}

// Clicks on the buttons of this screen.
document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-do]');
    if (!t) {
        return;
    }
    const a = t.dataset.do;
    const id = t.dataset.id;
    const run = (fn) => busy(t, fn);
    const box = () => t.closest('.box');
    const closeBox = () => box().closest('.modal').remove();

    // ----- Announcements
    if (a === 'nnew') {
        return noticeModal(null);
    }

    if (a === 'nedit') {
        return noticeModal(window.noticeCache.find((n) => String(n.id) === id));
    }

    if (a === 'ndel' && confirm('Delete this announcement?')) {
        return run(async () => {
            await api('staff/announcements/' + id, { method: 'DELETE' });
            toast('Announcement deleted.');
            await announcementsTab();
        });
    }

    if (a === 'nsave') {
        const b = box();
        return run(async () => {
            const body = {
                title: b.querySelector('.nt').value,
                body: b.querySelector('.nb').value,
                audience: b.querySelector('.na').value,
                pinned: b.querySelector('.np').checked,
                expires_at: b.querySelector('.ne').value,
            };
            const existing = b.dataset.id;
            await api('staff/announcements' + (existing ? '/' + existing : ''), {
                method: existing ? 'PUT' : 'POST',
                body,
            });
            closeBox();
            toast('Announcement saved.');
            await announcementsTab();
        });
    }
});
