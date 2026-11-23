// =====================================================================
// Start the page
// =====================================================================

if (location.hash.startsWith('#reset=')) {
    resetTok = location.hash.slice(7);
    mode = 'reset';
    token = null;
}

render();
