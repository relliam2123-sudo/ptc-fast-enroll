// Optional settings. Copy config.example.json to config.local.json and fill in what you use.
const fs = require('fs');
const path = require('path');
let f = {};
try {
    f = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.local.json'), 'utf8'));
} catch {
}
module.exports = {
    smtp: f.smtp || {},
    redisUrl: process.env.REDIS_URL || f.redisUrl || 'redis://127.0.0.1:6379',
    baseUrl: f.baseUrl || '',
    phpPath: f.phpPath || 'C:\\xampp\\php\\php.exe',
    cloudflaredPath: f.cloudflaredPath || 'cloudflared',
    site: Object.assign({
        address: '205 College Street, Sto. Rosario-Kanluran, Pateros, Metro Manila',
        email: 'ptc@paterostechnologicalcollege.edu.ph',
        website: '',
        social: {}
    }, f.site || {})
};
