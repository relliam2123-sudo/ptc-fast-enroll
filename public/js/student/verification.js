// =====================================================================
// ID check card for regular students
// =====================================================================

function verifyCardHTML() {
    const v = typeof me !== 'undefined' && me ? me.verification : null;
    if (!v || v.status === 'approved') {
        return '';
    }
    const state = v.status === 'rejected' ? ['Needs changes', 'bad'] : v.has_id ? ['Under review', 'warn'] : ['Not uploaded', 'mute'];
    return `
        <div class="c vcard">
            <div class="chead">
                <div>
                    <h3>Verify that you are enrolled at PTC</h3>
                    <p class="mutedp">You signed up as a regular student, so the registrar checks your ID once. After it is approved you can choose your sections.</p>
                </div>
                <span class="chip ${state[1]}">${state[0]}</span>
            </div>
            <dl class="kv"><dt>Student number</dt><dd>${esc(v.student_no)}</dd></dl>
            ${v.status === 'rejected' && v.remarks ? `<p class="rem">${esc(v.remarks)}</p>` : ''}
            <p>Upload a clear photo or scan of your <b>school ID</b> or your <b>latest Certificate of Registration</b> (PDF, JPG or PNG, up to 5 MB).</p>
            <label class="btn filebtn">${v.has_id ? 'Replace file' : 'Choose file'}<input type="file" class="vfile" accept="${FILE_ACCEPT}" hidden></label>
            <p class="mutedp">Already paid this semester? Open the Payment tab and upload your receipt there.</p>
        </div>`;
}

document.addEventListener('change', (e) => {
    const input = e.target;
    if (input.matches('.vfile') && input.files[0]) {
        const file = input.files[0];
        uploading(input.closest('label'), async () => {
            await sendFile('verification/id', file);
            toast('ID sent. The registrar will check it.');
            await reload();
        });
    }
});
