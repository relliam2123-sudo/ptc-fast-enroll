// =====================================================================
// The things the page remembers while it is open (who is logged in, the open tab, lists loaded from the server)
// =====================================================================

let token = localStorage.getItem('t');

let me;

let secs = [];

let docs = [];

let progs = [];

let site = {};

let pick = new Set();

let tab = 'home';

let mode = 'home';

let stab = 'overview';

let secData = [];

let acctData = [];

let challenge;

let resetTok;

let tt;

let ticking = false;

// Automatic refresh: the page updates by itself when the registrar or cashier acts, so nobody has to reload.
// Students ask one tiny "pulse" question about every 24 seconds (each browser starts at a different moment, so the server load is spread out).
let pulseTick = Math.floor(Math.random() * 3);

// ---------- Review search, console output, password show/hide ----------
let rqTimer;

// ---------- Records, grading, promotion and curriculum ----------
let rsTimer;

let lastSig = null;

let curData = null;

let curYear = 1;
