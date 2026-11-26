// =====================================================================
// Small form pieces used by several pages
// =====================================================================

function typeChecks(selected, names) {
    return names
        .map(
            (t) => `
        <label class="inl chk">
            <input type="checkbox" class="tk" value="${t}" ${selected.includes(t) ? 'checked' : ''}> ${typeName(t)}
        </label>`,
        )
        .join('');
}

// <option> list for a course that has 1 to 5 years.
function yearOptions(years, selected) {
    return Array.from({ length: years }, (_, i) => i + 1)
        .map((i) => `<option value="${i}" ${i === selected ? 'selected' : ''}>${YR[i]}</option>`)
        .join('');
}
