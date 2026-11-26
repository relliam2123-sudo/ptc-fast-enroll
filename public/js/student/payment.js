// =====================================================================
// Student Payment tab and receipt upload
// =====================================================================

async function payPanel() {
    let d;
    try {
        d = await api('payment');
    } catch (e) {
        return toast(e.message, 1);
    }
    if (tab !== 'pay') {
        return;
    }
    const b = d.bill;
    const p = d.payment;
    const paid = p && p.status === 'paid';
    $('#panel').innerHTML = `${me.stage < 5 ? '<p class="note">Payment opens after you reserve your sections.</p>' : ''}
  <div class="c"><h3>Fees for ${b.units} units</h3><table><tbody>${b.lines.map(l => `<tr><td>${esc(l.label)}${l.qty > 1 ? ` <small>x ${l.qty}</small>` : ''}</td><td style="text-align:right">${php(l.amount)}</td></tr>`).join('')}
  <tr><th>Total</th><th style="text-align:right">${php(b.total)}</th></tr></tbody></table></div>
  ${paid ? `<div class="c receipt"><h3>${me.stage === 6 ? 'Paid. You are officially enrolled.' : 'Your payment is recorded.'}</h3><p>Reference <span class="ref">${esc(p.reference)}</span>, ${php(p.amount)} ${p.method === 'receipt' ? 'by receipt accepted by the registrar' : 'in cash'}, ${dt(p.created_at)}</p>${me.stage === 6 ? '<button class="btn" data-do="cor">Download Certificate of Registration</button>' : '<p class="mutedp">Choose your sections to become officially enrolled.</p>'}</div>`
        : me.stage === 5 ? `<div class="c" style="margin-top:12px"><h3>Pay in cash at the Registrar Office</h3>${p ? `<p>Show this code to the registrar:</p><p><span class="ref big">${esc(p.reference)}</span></p><p><small>Amount due ${php(p.amount)}. Your enrollment becomes official once the registrar confirms your cash payment.</small></p>`
            : `<p>Online payment is not offered. Get a payment code, then pay the exact amount in cash at the Registrar Office.</p><button class="btn" data-do="pay">Get my payment code</button>`}</div>` : ''}`;
    if (!paid) {
        renderReceiptCard();
    }
}

async function renderReceiptCard() {
    let receipt = null;
    try {
        receipt = await api('receipt');
    } catch (e) {
        return;
    }
    if (tab !== 'pay' || !$('#panel')) {
        return;
    }
    const states = { pending: ['Under review', 'warn'], rejected: ['Needs changes', 'bad'], accepted: ['Accepted', 'ok'] };
    const state = receipt ? states[receipt.status] : null;
    $('#panel').insertAdjacentHTML('beforeend', `
        <div class="c vcard" id="rcard" style="margin-top:12px">
            <div class="chead">
                <div>
                    <h3>Already paid? Show your receipt</h3>
                    <p class="mutedp">If you already paid this semester, upload your official receipt. The registrar checks it and records your payment, so you do not pay twice.</p>
                </div>
                ${state ? `<span class="chip ${state[1]}">${state[0]}</span>` : ''}
            </div>
            ${
                receipt
                    ? `<dl class="kv">
                        <dt>Receipt number</dt><dd>${esc(receipt.ref_no || '-')}</dd>
                        <dt>Amount</dt><dd>${php(receipt.amount)}</dd>
                        <dt>File</dt><dd>${esc(receipt.original_name || '')}</dd>
                    </dl>`
                    : ''
            }
            ${receipt && receipt.status === 'rejected' && receipt.remarks ? `<p class="rem">${esc(receipt.remarks)}</p>` : ''}
            ${receipt && receipt.status === 'pending' ? '<p class="mutedp">Waiting for the registrar. You can send a different receipt if you made a mistake.</p>' : ''}
            <div class="grid2">
                <label>Receipt number<input class="rc-ref" maxlength="40" value="${esc(receipt ? receipt.ref_no || '' : '')}"></label>
                <label>Amount paid (PHP)<input class="rc-amt" type="number" min="1" step="0.01" value="${receipt ? receipt.amount : ''}"></label>
            </div>
            <label class="btn2 filebtn">${receipt ? 'Send a new receipt' : 'Choose receipt photo or PDF'}<input type="file" class="rfile" accept="${FILE_ACCEPT}" hidden></label>
        </div>`);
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

    if (a === 'pay') {
        return run(async () => {
            await api('payment', { method: 'POST', body: { method: 'cashier' } });
            toast('Take your code to the Registrar Office.');
            await payPanel();
        });
    }
});

document.addEventListener('change', (e) => {
    const input = e.target;
    if (input.matches('.rfile') && input.files[0]) {
        const file = input.files[0];
        const card = input.closest('#rcard');
        const amount = card.querySelector('.rc-amt').value;
        if (!(+amount > 0)) {
            input.value = '';
            return toast('Enter the amount shown on your receipt first.', 1);
        }
        uploading(input.closest('label'), async () => {
            await sendFile('receipt', file, {
                'X-Amount': amount,
                'X-Ref': encodeURIComponent(card.querySelector('.rc-ref').value),
            });
            toast('Receipt sent. The registrar will check it.');
            await payPanel();
        });
    }
});
