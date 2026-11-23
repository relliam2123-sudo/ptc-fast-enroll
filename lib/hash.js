// Password hashing. Uses the native "bcrypt" package when it is installed (several times faster and it runs
// on a background thread, so a login rush does not freeze the site). Otherwise it uses "bcryptjs".
// Both make the same hashes, so every existing password keeps working.
let impl, name;
try {
    impl = require('bcrypt');
    name = 'bcrypt (native)';
} catch {
    impl = require('bcryptjs');
    name = 'bcryptjs';
}
module.exports = {
    hash: (password, rounds = 10) => impl.hash(password, rounds),
    compare: (password, hash) => impl.compare(password, hash),
    name,
};
