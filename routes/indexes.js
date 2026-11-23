// =====================================================================
// Database indexes for the queries that run all the time
// =====================================================================
const INDEXES = [
    ['sections', 'ix_sections_term', 'term, course_id'],
    ['applications', 'ix_applications_term', 'term, student_id'],
    ['documents', 'ix_documents_status', 'status, uploaded_at'],
    ['documents', 'ix_documents_uploaded', 'uploaded_at'],
    ['payments', 'ix_payments_status', 'status, term'],
    ['payments', 'ix_payments_confirmed', 'confirmed_at'],
    ['users', 'ix_users_created', 'created_at'],
    ['receipts', 'ix_receipts_status', 'term, status'],
    ['account_requests', 'ix_requests_status', 'status, created_at']
];

module.exports = async function (app, db) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    for (const [table, name, columns] of INDEXES) {
        try {
            if (!(await q('SHOW INDEX FROM ?? WHERE Key_name = ?', [table, name])).length) {
                await db.query(`ALTER TABLE ?? ADD INDEX ?? (${columns})`, [table, name]);
            }
        } catch (e) {
            console.error('[index] could not add', name + ':', e.message);
        }
    }
};
