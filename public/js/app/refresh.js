// =====================================================================
// Automatic refresh: the page updates by itself when something changes
// =====================================================================

setInterval(async () => {
    if (!token || !me || document.hidden || ticking || document.querySelector('.modal')) {
        return;
    }
    ticking = true;
    try {
        if (me.staff) {
            refreshBadges();
            if (['review', 'payments'].includes(stab) && !$('.pk:checked') && !document.activeElement.matches('input,select,textarea') && !($('#rq') && $('#rq').value)) {
                const sig = JSON.stringify(stab === 'review' ? await Promise.all([api('staff/overview'), api('staff/documents')]) : await api('staff/payments'));
                if (lastSig !== null && sig !== lastSig) {
                    await TABS()[stab]();
                }
                lastSig = sig;
            }
        } else if (++pulseTick % 3 === 0) {
            const p = await api('pulse');
            if (me.pulse && p.sig !== me.pulse) {
                await reload();
            }
        }
    } catch {
    } finally {
        ticking = false;
    }
}, 8000);
