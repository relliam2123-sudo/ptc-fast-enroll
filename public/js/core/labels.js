// =====================================================================
// Names, labels and fixed texts used on many pages
// =====================================================================

const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TYPES = {
    new: 'New student',
    transferee: 'Transferee',
    returnee: 'Returnee',
    irregular: 'Irregular student',
    regular: 'Regular student'
};

const typeName = t => TYPES[t] || 'Returnee';

const YR = ['', '1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'];

const SEM = ['', '1st Semester', '2nd Semester', 'Summer'];

const ROLE = {
    registrar: 'Registrar',
    cashier: 'Cashier',
    program_head: 'Program Head',
    super_admin: 'Super Admin'
};

const HINT = [
    "Upload your required documents to get started.",
    "All documents are in. The registrar will review them next.",
    "The registrar is reviewing. Replace any file marked \"Needs changes\".",
    "Documents approved. Choose your sections and reserve them.",
    "Sections reserved. Get your payment code in the Payment tab, then pay in cash at the registrar.",
    "You are officially enrolled. See everything in My enrollment."
];

const CHIP = {
    undefined: ['Not uploaded', 'mute'],
    null: ['Not uploaded', 'mute'],
    expired: ['Upload again', 'warn'],
    pending: ['Under review', 'warn'],
    approved: ['Approved', 'ok'],
    rejected: ['Needs changes', 'bad']
};

const PERM = {
    review: ['Review documents and records', 'Review uploaded documents, record passed or failed subjects, and move students up a year.'],
    sections: ['Manage sections', 'Add sections, change seats and schedules, and see who is enrolled in each one.'],
    payments: ['Confirm cash payments', 'See payment codes and mark a cash payment as received, which makes the student officially enrolled.'],
    fees: ['Edit fees', 'Change tuition per unit and the other enrollment fees.']
};

const REQS = { new: [
        "F138 B (SHS Grade 12 card)",
        "F137",
        "PSA Birth Certificate (photocopy)",
        "Certificate of Good Moral Character (original)",
        "Recent 2x2 picture (white background)",
        "Long folder with plastic jacket"
    ], regular: [
        "Your PTC student number",
        "Photo or scan of your school ID or latest Certificate of Registration (uploaded on this site)",
        "Receipt, if you already paid this semester"
    ], transferee: [
        "Transcript of Records",
        "Honorable Dismissal / Transfer Credentials",
        "PSA Birth Certificate (photocopy)",
        "Recent 2x2 picture (white background)",
        "Long folder with plastic jacket"
    ] };

const FLOW = [
    ['Incoming new regular students', [
            ['Office of the College Registrar', 'Submission of requirements. Documents must be enclosed in a closed white long folder with plastic cover'],
            ['Assessment Office', 'Applicable fees will be assessed'],
            ['Cash Office', 'Payment of LMS (P500), Tuition, Miscellaneous, and other applicable fees'],
            ['MIS Office (Room 301-A)', 'Obtaining of PTC institutional Email and Printing of School ID'],
            ['CESJS Office (Room 301-B)', 'Submission of Student Commitment Form']
        ]],
    ['Old regular students', [
            ['Assessment Office', 'Applicable fees will be assessed'],
            ['Cash Office', 'Payment of LMS (P500), Tuition, Miscellaneous, and other applicable fees'],
            ['MIS Office (Room 301-A)', 'Validation of School ID'],
            ['CESJS Office (Room 301-B)', 'Submission of Student Commitment Form'],
            ['Office of the College Registrar', 'Claiming of Certificate of Registration (COR)']
        ]],
    ['Irregular students', [
            ['Advising Area', 'Evaluation and advising of courses/subjects'],
            ['Assessment Office', 'Applicable fees will be assessed'],
            ['Cash Office', 'Payment of LMS (P500), Tuition, Miscellaneous, and other applicable fees'],
            ['MIS Office (Room 301-A)', 'Obtaining of PTC institutional Email and Printing of School ID'],
            ['CESJS Office (Room 301-B)', 'Submission of Student Commitment Form']
        ]]
];

const PRIVIMG = 'https://images.unsplash.com/photo-1633265486064-086b219458ec?auto=format&fit=crop&w=1200&q=70';

const RENEW_TEXT = {
    once: 'Only once',
    semester: 'Every semester',
    year: 'Every school year',
};

const FREQ_TEXT = {
    semester: 'Every semester',
    year: 'Once a school year',
    once: 'One time only',
};

const FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

const LEVEL_TEXT = {
    certificate: 'Short course or certificate (about 1 year)',
    diploma: 'Associate or technical diploma (about 2 years)',
    technologist: 'Technologist or ladder track (about 3 years)',
    bachelor: "Bachelor's degree (about 4 years)",
};

const LEVEL_YEARS = { certificate: 1, diploma: 2, technologist: 3, bachelor: 4 };
