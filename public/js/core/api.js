// =====================================================================
// Talking to the server: normal requests and file uploads
// =====================================================================

async function api(p, o = {}) {
    const r = await fetch('/api/' + p, {
        method: o.method || 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: o.body && JSON.stringify(o.body)
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && token) {
        logout();
        throw Error(j.error || 'Please log in again.');
    }
    if (!r.ok) {
        throw Error(j.error || 'Something went wrong.');
    }
    return j;
}

async function sendFile(path, file, headers) {
    if (file.size > 5 * 1024 * 1024) {
        throw Error('File must be 5 MB or smaller.');
    }
    const res = await fetch('/api/' + path, {
        method: 'PUT',
        headers: {
            'Content-Type': file.type,
            'X-Filename': encodeURIComponent(file.name),
            Authorization: 'Bearer ' + token,
            ...(headers || {}),
        },
        body: file,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw Error(json.error || 'Upload failed.');
    }
    return json;
}
