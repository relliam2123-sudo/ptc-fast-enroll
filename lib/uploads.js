// =====================================================================
// Saving uploaded files (student ID proofs and payment receipts)
// The browser sends the raw file as the request body; it is streamed to disk so memory stays flat.
// =====================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'uploads');
const MAX = 5 * 1024 * 1024;
const FILE_TYPES = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };
fs.mkdirSync(DIR, { recursive: true });

// ---------- Saves an uploaded file (raw body) into the uploads folder ----------
// Resolves with { name, orig } or with null after the error answer was already sent.
const saveUpload = (req, res) => new Promise((resolve) => {
    const ext = FILE_TYPES[req.headers['content-type']];
    const size = +req.headers['content-length'];
    if (!ext) {
        res.status(400).json({ error: 'Upload a PDF, JPG or PNG file.' });
        return resolve(null);
    }
    if (!size || size > MAX) {
        res.status(413).json({ error: 'File must be 5 MB or smaller.' });
        return resolve(null);
    }
    const name = crypto.randomBytes(12).toString('hex') + ext;
    const file = path.join(DIR, name);
    const out = fs.createWriteStream(file);
    let got = 0;
    let failed = false;
    const fail = (code, message) => {
        if (failed) {
            return;
        }
        failed = true;
        out.destroy();
        fs.unlink(file, () => {
        });
        if (!res.headersSent) {
            res.status(code).json({ error: message });
        }
        resolve(null);
    };
    req.on('data', (chunk) => {
        got += chunk.length;
        if (got > MAX) {
            fail(413, 'File must be 5 MB or smaller.');
            req.destroy();
        }
    });
    req.on('error', () => fail(400, 'Upload failed.'));
    out.on('error', () => fail(500, 'Upload failed.'));
    out.on('finish', () => {
        if (failed) {
            return;
        }
        let orig = 'file';
        try {
            orig = decodeURIComponent(req.headers['x-filename'] || 'file').slice(0, 150);
        } catch {
        }
        resolve({ name, orig });
    });
    req.pipe(out);
});
const header = (req, key, max) => {
    try {
        return decodeURIComponent(req.headers[key] || '').trim().slice(0, max);
    } catch {
        return '';
    }
};
const removeFile = (name) => name && fs.unlink(path.join(DIR, name), () => {
});

module.exports = { saveUpload, header, removeFile };
