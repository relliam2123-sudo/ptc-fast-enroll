// Redis cache (Memurai on Windows) when it is running, otherwise a simple in-memory fallback.
const cfg = require('./config');
let client = null;
const mem = new Map();
const KEYS = new Set();
async function init() {
    try {
        const c = require('redis').createClient({ url: cfg.redisUrl, socket: { connectTimeout: 1500, reconnectStrategy: false } });
        c.on('error', () => {
        });
        await c.connect();
        client = c;
        console.log('Cache: Redis connected at ' + cfg.redisUrl);
    } catch {
        client = null;
        console.log('Cache: Redis not found, using the in-memory cache (install Memurai to use Redis)');
    }
}
async function cached(key, ttlMs, fn) {
    KEYS.add(key);
    if (client && client.isReady) {
        let hit = null;
        try {
            hit = await client.get('ptc:' + key);
        } catch {
        }
        if (hit) {
            return JSON.parse(hit);
        }
        const v = await fn();
        client.set('ptc:' + key, JSON.stringify(v), { PX: ttlMs }).catch(() => {
        });
        return v;
    }
    const h = mem.get(key);
    if (h && h.exp > Date.now()) {
        return h.v;
    }
    const v = await fn();
    mem.set(key, { v, exp: Date.now() + ttlMs });
    return v;
}
const cache = { clear() {
        mem.clear();
        if (client && client.isReady) {
            KEYS.forEach(k => client.del('ptc:' + k).catch(() => {
            }));
        }
    } };
const mode = () => client && client.isReady ? 'Redis' : 'in-memory';
module.exports = {
    init,
    cached,
    cache,
    mode
};
