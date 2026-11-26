// =====================================================================
// How an announcement is shown
// =====================================================================

function noticesHTML(list, empty) {
    if (!list.length) {
        return `<p class="empty">${esc(empty || 'No announcements right now.')}</p>`;
    }
    return `
        <div class="notices">
            ${list
                .map(
                    (n) => `
                <article class="notice ${n.pinned ? 'pinned' : ''}">
                    <h4>${n.pinned ? '<span class="pin">Pinned</span>' : ''}${esc(n.title)}</h4>
                    <p>${esc(n.body).replace(/\n/g, '<br>')}</p>
                    <small>${dt(n.created_at)}</small>
                </article>`,
                )
                .join('')}
        </div>`;
}
