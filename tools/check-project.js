// =====================================================================
// Checks that every file the project needs is there and that every path points to a real file.
//
//   node tools/check-project.js          shows the problems
//   node tools/check-project.js --fix    also repairs the paths it can repair
//
// Why it exists: when files are moved or pasted inside WebStorm, it can rewrite paths such as
// require('../lib/mail') into something like require('../../../Downloads/lib/mail').
// This tool finds those and puts the right path back.
// =====================================================================
const fs = require('fs');
const path = require('path');
const { builtinModules } = require('module');

const ROOT = path.resolve(__dirname, '..');
const FIX = process.argv.includes('--fix');
const SKIP = new Set(['node_modules', 'uploads', 'backups', '.idea', '.git', 'tools']);
const problems = [];
const fixed = [];

// ---------- every file of the project (so a wrong path can be matched to the right file) ----------
const allFiles = [];
(function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
        if (SKIP.has(name)) {
            continue;
        }
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) {
            walk(full);
        } else {
            allFiles.push(full);
        }
    }
})(ROOT);

const exists = (p) => fs.existsSync(p) && fs.statSync(p).isFile();
const asPosix = (p) => p.split(path.sep).join('/');
const rel = (p) => asPosix(path.relative(ROOT, p));

// Resolves a relative require the way Node does. Returns the real file or null.
function resolveRequire(fromFile, request) {
    const base = path.resolve(path.dirname(fromFile), request);
    for (const candidate of [base, base + '.js', base + '.json', path.join(base, 'index.js')]) {
        if (exists(candidate)) {
            return candidate;
        }
    }
    return null;
}

// Finds the one project file that matches the end of a wrong path, for example "lib/mail" or just "mail".
function findByTail(request, extensions) {
    const parts = request.split('/').filter((x) => x && x !== '.' && x !== '..');
    for (let take = Math.min(parts.length, 3); take >= 1; take--) {
        const tail = parts.slice(-take).join('/');
        const matches = allFiles.filter((f) => extensions.some((ext) => asPosix(f).endsWith('/' + tail + ext) || asPosix(f).endsWith('/' + tail)));
        if (matches.length === 1) {
            return matches[0];
        }
        if (matches.length > 1 && take === Math.min(parts.length, 3)) {
            continue;
        }
    }
    return null;
}

function relativeRequest(fromFile, target, keepExtension) {
    let r = asPosix(path.relative(path.dirname(fromFile), target));
    if (!keepExtension) {
        r = r.replace(/\.js$/, '');
    }
    return r.startsWith('.') ? r : './' + r;
}

// ---------- 1. require('...') in the JavaScript files of the server ----------
const serverFiles = allFiles.filter((f) => f.endsWith('.js') && !rel(f).startsWith('public/'));
const missingPackages = new Set();
for (const file of serverFiles) {
    let text = fs.readFileSync(file, 'utf8');
    let changed = false;
    const re = /require\(\s*(['"])([^'"]+)\1\s*\)/g;
    text = text.replace(re, (whole, quote, request) => {
        if (request.startsWith('.')) {
            if (resolveRequire(file, request)) {
                return whole;
            }
            const target = findByTail(request, ['.js', '.json']);
            if (target) {
                const better = relativeRequest(file, target, request.endsWith('.js'));
                problems.push(`${rel(file)}: wrong path ${request}  ->  should be ${better}`);
                if (FIX) {
                    changed = true;
                    fixed.push(`${rel(file)}: ${request} -> ${better}`);
                    return `require(${quote}${better}${quote})`;
                }
            } else {
                problems.push(`${rel(file)}: the file for ${request} does not exist (copy it from the zip)`);
            }
            return whole;
        }
        const pkg = request.startsWith('@') ? request.split('/').slice(0, 2).join('/') : request.split('/')[0];
        if (!builtinModules.includes(pkg) && !fs.existsSync(path.join(ROOT, 'node_modules', pkg))) {
            missingPackages.add(pkg);
        }
        return whole;
    });
    if (changed) {
        fs.writeFileSync(file, text);
    }
}
const optional = new Set(['bcrypt', 'compression', 'redis']);
for (const pkg of missingPackages) {
    problems.push(optional.has(pkg)
        ? `package "${pkg}" is not installed (optional, the site still works without it; run "npm install" to add it)`
        : `package "${pkg}" is not installed: run "npm install"`);
}

// ---------- 2. the files named in server.js (ROUTES) ----------
const serverJs = path.join(ROOT, 'server.js');
if (exists(serverJs)) {
    const text = fs.readFileSync(serverJs, 'utf8');
    const block = text.match(/const ROUTES = \[([\s\S]*?)\];/);
    if (block) {
        for (const m of block[1].matchAll(/'([a-z0-9-]+)'/g)) {
            if (!exists(path.join(ROOT, 'routes', m[1] + '.js'))) {
                problems.push(`routes/${m[1]}.js is missing (server.js loads it)`);
            }
        }
    } else {
        problems.push('server.js has no ROUTES list: it is an old version, replace it with the new server.js');
    }
}

// ---------- 3. the SQL files named inside the route files ----------
for (const file of allFiles.filter((f) => rel(f).startsWith('routes/') && f.endsWith('.js'))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/'database',\s*'([a-z0-9-]+\.sql)'/g)) {
        if (!exists(path.join(ROOT, 'database', m[1]))) {
            problems.push(`${rel(file)}: database/${m[1]} is missing`);
        }
    }
}

// ---------- 4. the scripts and style sheets named in public/index.html ----------
const indexHtml = path.join(ROOT, 'public', 'index.html');
if (exists(indexHtml)) {
    let html = fs.readFileSync(indexHtml, 'utf8');
    let changed = false;
    html = html.replace(/(src|href)="([^"]+)"/g, (whole, attr, url) => {
        if (/^(https?:|data:|#|\/)/.test(url)) {
            return whole;
        }
        const target = path.resolve(path.dirname(indexHtml), url);
        if (exists(target)) {
            return whole;
        }
        const found = findByTail(url, ['']);
        if (found && asPosix(found).startsWith(asPosix(path.join(ROOT, 'public')))) {
            const better = asPosix(path.relative(path.dirname(indexHtml), found));
            problems.push(`public/index.html: wrong path ${url}  ->  should be ${better}`);
            if (FIX) {
                changed = true;
                fixed.push(`public/index.html: ${url} -> ${better}`);
                return `${attr}="${better}"`;
            }
        } else {
            problems.push(`public/index.html: ${url} does not exist (copy it from the zip)`);
        }
        return whole;
    });
    if (changed) {
        fs.writeFileSync(indexHtml, html);
    }
} else {
    problems.push('public/index.html is missing');
}

// ---------- 5. old files that should have been deleted ----------
for (const file of allFiles) {
    const r = rel(file);
    if (/^routes\/phase\d+\.js$/.test(r) || /^database\/phase\d+\.sql$/.test(r) || r === 'public/app.js' || r === 'public/features.js' || r === 'public/app.css') {
        problems.push(`${r} is an old file, delete it`);
    }
}

// ---------- result ----------
if (fixed.length) {
    console.log('Repaired:');
    fixed.forEach((x) => console.log('  ' + x));
    console.log('');
}
const remaining = FIX ? problems.filter((p) => !fixed.some((f) => p.startsWith(f.split(':')[0] + ': wrong path') )) : problems;
if (!remaining.length) {
    console.log('ALL GOOD: every file is there and every path is right.');
} else {
    console.log(remaining.length + ' problem' + (remaining.length === 1 ? '' : 's') + ':');
    remaining.forEach((x) => console.log('  - ' + x));
    if (!FIX && remaining.some((x) => x.includes('->'))) {
        console.log('\nRun  node tools/check-project.js --fix  to repair the wrong paths.');
    }
}
process.exit(remaining.length ? 1 : 0);
