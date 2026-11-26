// =====================================================================
// Number cards and small charts (plain HTML and SVG, no library)
// =====================================================================

const PALETTE = ['#2fa760', '#f4c20d', '#3b82f6', '#a855f7', '#ef4444', '#14b8a6'];

function kpi(label, value, note, tone) {
    return `
        <div class="kpi ${tone || ''}">
            <span>${esc(label)}</span>
            <b>${value}</b>
            ${note ? `<small>${esc(note)}</small>` : ''}
        </div>`;
}

// Horizontal bars. Each row: { label, value, max?, text?, color? }
function hbars(rows, options) {
    const opts = options || {};
    const biggest = opts.max || Math.max(1, ...rows.map((r) => r.value));
    return rows
        .map((r) => {
            const top = r.max || biggest;
            const width = Math.min(100, (r.value / top) * 100);
            const color = r.color ? `background:${r.color}` : '';
            return `
            <div class="hbar">
                <span title="${esc(r.label)}">${esc(r.label)}</span>
                <div class="t"><i style="width:${width}%;${color}"></i></div>
                <em>${r.text != null ? r.text : r.value}</em>
            </div>`;
        })
        .join('');
}

function donut(parts, centerLabel) {
    const total = parts.reduce((a, p) => a + p.value, 0);
    let running = 0;
    const stops = parts
        .map((p, i) => {
            const from = total ? (running / total) * 100 : 0;
            running += p.value;
            const to = total ? (running / total) * 100 : 0;
            return `${p.color || PALETTE[i % PALETTE.length]} ${from}% ${to}%`;
        })
        .join(',');
    const background = total ? `conic-gradient(${stops})` : 'var(--bd)';
    return `
        <div class="donutwrap">
            <div class="donut" style="background:${background}">
                <span><b>${total}</b><small>${esc(centerLabel || '')}</small></span>
            </div>
            <ul class="legend">
                ${parts
                    .map(
                        (p, i) => `
                    <li>
                        <i style="background:${p.color || PALETTE[i % PALETTE.length]}"></i>
                        ${esc(p.label)} <b>${p.value}</b>
                    </li>`,
                    )
                    .join('')}
            </ul>
        </div>`;
}

function columns(values, labels, color) {
    const biggest = Math.max(1, ...values);
    return `
        <div class="cols2">
            ${values
                .map(
                    (v, i) => `
                <div class="col2" title="${esc(labels[i])}: ${v}">
                    <em>${v}</em>
                    <div class="bar2"><i style="height:${(v / biggest) * 100}%;${color ? `background:${color}` : ''}"></i></div>
                    <small>${esc(labels[i])}</small>
                </div>`,
                )
                .join('')}
        </div>`;
}

function spark(values, color) {
    const biggest = Math.max(1, ...values);
    const step = 100 / Math.max(1, values.length - 1);
    const points = values.map((v, i) => `${(i * step).toFixed(1)},${(30 - (v / biggest) * 26).toFixed(1)}`).join(' ');
    return `
        <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
            <polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>
        </svg>`;
}
