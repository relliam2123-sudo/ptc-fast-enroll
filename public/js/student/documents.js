// =====================================================================
// Student Documents tab
// =====================================================================

function docsPanelBase() {
    if (!docs.length) {
        $('#panel').innerHTML = '<p class="note">No documents are needed from you this semester. Your records are already on file.</p>';
        return;
    }
    $('#panel').innerHTML = `<p class="mutedp">Required for ${typeName(me.student_type).toLowerCase()}s: ${docs.length} documents. PDF, JPG or PNG, up to 5 MB each.</p><div class="docs">${docs.map(d => {
        const [c, k] = CHIP[d.status];
        return `<div class="doc" data-code="${d.code}">
    <div class="docH"><b>${esc(d.label)}</b><span class="chip ${k}">${c}</span></div>
    <p class="file">${d.status === 'expired' ? 'A new semester started. Upload this document again.' : d.original_name ? esc(d.original_name) : 'Not uploaded yet'}</p>${d.remarks ? `<p class="rem">${esc(d.remarks)}</p>` : ''}
    <div class="prog" hidden><i></i></div>
    ${d.status === 'approved' ? '' : `<label class="btn2">${d.status ? 'Replace file' : 'Choose file'}<input type="file" accept=".pdf,.jpg,.jpeg,.png" hidden></label>`}</div>`;
    }).join('')}</div>`;
}

function upload(code, file, card) {
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
        return toast('Upload a PDF, JPG or PNG file.', 1);
    }
    if (file.size > 5 * 1024 * 1024) {
        return toast('File must be 5 MB or smaller.', 1);
    }
    const x = new XMLHttpRequest();
    const bar = card.querySelector('.prog');
    bar.hidden = false;
    x.open('PUT', '/api/documents/' + code);
    x.setRequestHeader('Authorization', 'Bearer ' + token);
    x.setRequestHeader('Content-Type', file.type);
    x.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    x.upload.onprogress = e => bar.firstChild.style.width = e.loaded / e.total * 100 + '%';
    x.onload = async () => {
        let j = {};
        try {
            j = JSON.parse(x.responseText);
        } catch {
        }
        x.status < 300 ? toast('Uploaded. The registrar will review it.') : toast(j.error || 'Upload failed.', 1);
        await reload();
    };
    x.onerror = () => {
        toast('Network problem. Try again.', 1);
        bar.hidden = true;
    };
    x.send(file);
}

// The Documents tab: the same card on top for these students.
async function docsPanel() {
    docsPanelBase();
    if (tab === 'docs' && verifyCardHTML()) {
        $('#panel').insertAdjacentHTML('afterbegin', verifyCardHTML());
    }
}

document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('.doc input[type=file]') && t.files[0]) {
        upload(t.closest('.doc').dataset.code, t.files[0], t.closest('.doc'));
    }
});
