// =====================================================================
// Dark mode, toast message, popup window, busy buttons, Escape to close
// =====================================================================

const setTheme = t => {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('th', t);
    $('#theme').textContent = t === 'dark' ? 'Light mode' : 'Dark mode';
};

setTheme(localStorage.getItem('th') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'));

const toast = (m, err) => {
    const t = $('#toast');
    t.textContent = m;
    t.className = 'show' + (err ? ' err' : '');
    clearTimeout(tt);
    tt = setTimeout(() => t.className = '', 3500);
};

async function busy(b, fn) {
    const t = b.textContent;
    b.disabled = true;
    b.textContent = 'Please wait...';
    try {
        await fn();
    } catch (e) {
        toast(e.message, 1);
    } finally {
        b.disabled = false;
        b.textContent = t;
    }
}

const popup = html => {
    const el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = html;
    el.addEventListener('click', ev => {
        if (ev.target === el) {
            el.remove();
        }
    });
    document.body.append(el);
    return el;
};

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal').forEach(m => m.remove());
    }
    if (e.key === 'Enter' && e.target.id === 'tcmd') {
        e.preventDefault();
        document.querySelector('[data-do=trun]').click();
    }
});

// Like busy(), but safe for a <label> that holds a hidden file input.
async function uploading(el, fn) {
    el.classList.add('loading');
    try {
        await fn();
    } catch (e) {
        toast(e.message, 1);
    } finally {
        el.classList.remove('loading');
    }
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal').forEach(m => m.remove());
    }
    if (e.key === 'Enter' && e.target.id === 'tcmd') {
        e.preventDefault();
        document.querySelector('[data-do=trun]').click();
    }
});
