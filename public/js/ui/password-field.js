// =====================================================================
// The Show / Hide button on password boxes
// =====================================================================

function enhancePw() {
    document.querySelectorAll('input[type=password]:not([data-pw])').forEach(i => {
        i.dataset.pw = 1;
        const w = document.createElement('span');
        w.className = 'pwwrap';
        i.parentNode.insertBefore(w, i);
        w.append(i);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pwtoggle';
        b.textContent = 'Show';
        b.setAttribute('aria-label', 'Show password');
        b.addEventListener('click', () => {
            const s = i.type === 'password';
            i.type = s ? 'text' : 'password';
            b.textContent = s ? 'Hide' : 'Show';
            b.setAttribute('aria-label', s ? 'Hide password' : 'Show password');
        });
        w.append(b);
    });
}

new MutationObserver(enhancePw).observe(document.body, { childList: true, subtree: true });
