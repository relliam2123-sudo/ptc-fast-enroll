// =====================================================================
// Footer with the college address and links
// =====================================================================

function renderFooter() {
    const s = {
        address: '205 College Street, Sto. Rosario-Kanluran, Pateros, Metro Manila',
        email: 'ptc@paterostechnologicalcollege.edu.ph',
        website: '',
        social: {},
        ...site
    };
    const soc = Object.entries(s.social || {}).filter(([, u]) => u);
    $('#foot').innerHTML = `<div class="ft"><div class="ftmain"><div class="fbrand2"><img src="logo.png" alt="PTC seal" width="56" height="56"><div><h3>PATEROS TECHNOLOGICAL COLLEGE</h3><p>${esc(s.address)}</p></div></div>
  <div class="fcontact2"><h4>Contact Us</h4><a href="mailto:${esc(s.email)}">${esc(s.email)}</a>${soc.length ? `<div class="fsoc2">${soc.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" title="${esc(n)}" aria-label="${esc(n)}">${esc(n[0].toUpperCase())}</a>`).join('')}</div>` : ''}</div></div>
  <div class="fbottom2"><span>Copyright &copy; ${new Date().getFullYear()} Pateros Technological College. All rights reserved.</span><span class="flk"><a href="#" data-do="privacy">Privacy Policy</a>${s.website ? `<a href="${esc(s.website)}" target="_blank" rel="noopener">Website</a>` : ''}</span></div></div>`;
}

fetch('/api/site').then(r => r.json()).then(j => {
    site = j;
}).catch(() => {
}).finally(renderFooter);
