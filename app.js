// ═══════════════════════════════════════════
// IPTVADARI — app.js
// ═══════════════════════════════════════════

// ══ BUILT-IN (DEFAULT) PLAYLISTS ══
const BUILTINS = [
  {id:'bs-sports', name:'BS - Sports', icon:'⚽', type:'m3u',
   url:'http://goat2027.alwanvipsaw.store:80/playlist/bmuser14414/C38WGv6DmJ/m3u_plus?output=hls'},
  {id:'all-packs', name:'All Packs', icon:'📦', type:'xtream',
   host:'http://tv.host-pro2.com:8789', user:'Testtt34', pass:'1663892'},
  {id:'ad-mar', name:'AD - Mar + Bein 🟢', icon:'📡', type:'xtream',
   host:'http://gby.espro.one', user:'Fehmi2-Fehmi2', pass:'nim55i5m5e'}
];

// ── STATE ──
let playlists = [];
let selectedPL = null;
let selectedPLIndex = -1;
let categories = [];
let allChannels = [];
let filteredChannels = [];
let currentCat = null;
let currentURL = '', currentName = '', currentEng = '', totalAttempts = 0;
let HLS_inst = null, DASH_inst = null;
let _autoRetryTimer = null;
let _stallTimer = null;
let _playActive = false;
let _currentPlaylistIdForPlayer = null;
let _lastChannelPerPlaylist = {};
const _plCache = {};

// ── LOAD ──
try { playlists = JSON.parse(localStorage.getItem('iptv_pls') || '[]'); } catch(e) {}
try { _lastChannelPerPlaylist = JSON.parse(localStorage.getItem('iptv_last_ch') || '{}'); } catch(e) {}

// Ensure builtins are present
BUILTINS.forEach(b => {
  if (!playlists.find(p => p.id === b.id)) playlists.unshift(b);
});
// bs-sports always index 0
const _bsI = playlists.findIndex(p => p.id === 'bs-sports');
if (_bsI > 0) { const [_bs] = playlists.splice(_bsI, 1); playlists.unshift(_bs); }
savePL();

// ── SAVE ──
function savePL() {
  try { localStorage.setItem('iptv_pls', JSON.stringify(playlists)); } catch(e) {}
}
function saveLastCh() {
  try { localStorage.setItem('iptv_last_ch', JSON.stringify(_lastChannelPerPlaylist)); } catch(e) {}
}

// ══════════════════════════════════════════
// THEME
// ══════════════════════════════════════════
function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  document.querySelectorAll('.theme-pill').forEach(p => {
    p.classList.toggle('active', p.id === 'theme-pill-' + t);
  });
  try { localStorage.setItem('iptv_theme', t); } catch(e) {}
}
(function loadTheme() {
  try { const t = localStorage.getItem('iptv_theme'); if(t) setTheme(t); else setTheme('dark'); } catch(e) {}
})();

// ══════════════════════════════════════════
// SIDEBAR
// ══════════════════════════════════════════
let navExpanded = false;

function toggleNav() {
  if (window.innerWidth <= 768) {
    const nav = document.getElementById('nav');
    const overlay = document.getElementById('nav-overlay');
    const open = nav.classList.contains('mobile-open');
    nav.classList.toggle('mobile-open', !open);
    if (overlay) overlay.classList.toggle('on', !open);
    return;
  }
  navExpanded = !navExpanded;
  const nav = document.getElementById('nav');
  nav.classList.toggle('collapsed', !navExpanded);
  nav.classList.toggle('expanded', navExpanded);
}

function closeMobileNav() {
  const nav = document.getElementById('nav');
  const overlay = document.getElementById('nav-overlay');
  nav.classList.remove('mobile-open');
  if (overlay) overlay.classList.remove('on');
}

// ══════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════
const PAGES = ['home','player','playlists','settings','logs','journalization'];

function goPage(id) {
  PAGES.forEach(p => {
    const el = document.getElementById('page-'+p);
    if (!el) return;
    el.style.display = '';
    el.classList.toggle('active', p === id);
  });
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const nb = document.getElementById('nav-'+id);
  if (nb) nb.classList.add('active');
  const titles = {home:'Dashboard',player:'TV en Direct',playlists:'Playlists',settings:'Paramètres',logs:'Journaux',journalization:'Journalisation'};
  document.getElementById('topbar-title').textContent = titles[id] || '';
  document.getElementById('topbar-sub').textContent = selectedPL ? selectedPL.name : 'IPTVADARI';
  if (id === 'playlists') renderPLPage();
  if (id === 'settings') renderSettings();
  if (id === 'player') {
    navExpanded = false;
    const nav = document.getElementById('nav');
    nav.classList.add('collapsed');
    nav.classList.remove('expanded');
  }
  // Stop player when leaving player page
  if (id !== 'player') stopPlayer();
  // Always close mobile nav on page change
  closeMobileNav();
}

function requirePlaylist(target) {
  if (!selectedPL) { goPage('playlists'); return; }
  loadPlayerPage(target);
}

function loadPlayerPage(type) {
  goPage('player');
  document.getElementById('topbar-title').textContent =
    type === 'movies' ? 'Films' : type === 'series' ? 'Séries' : 'TV en Direct';
  loadM3UChannels(selectedPL, type);
}

// ══════════════════════════════════════════
// MODAL
// ══════════════════════════════════════════
let _mTab = 'm3u';
function openAddModal() {
  document.getElementById('add-modal').classList.add('on');
  switchTab('m3u');
  ['m-name','m-url','x-name','x-host','x-user','x-pass'].forEach(id => {
    const el = document.getElementById(id); if(el) el.value = '';
  });
  hideNotice();
}
function closeModal() { document.getElementById('add-modal').classList.remove('on'); }
document.addEventListener('DOMContentLoaded', () => {
  const modal = document.getElementById('add-modal');
  if (modal) modal.addEventListener('click', e => { if(e.target === modal) closeModal(); });
});
function switchTab(t) {
  _mTab = t;
  ['m3u','xtream'].forEach(x => {
    document.getElementById('mt-'+x)?.classList.toggle('on', x === t);
    document.getElementById('mp-'+x)?.classList.toggle('on', x === t);
  });
  hideNotice();
}
function showNotice(msg, cls) {
  const n=document.getElementById('m-notice'), spin=document.getElementById('m-spin'), txt=document.getElementById('m-notice-txt');
  if(spin) spin.style.display = cls==='ld'?'block':'none';
  if(txt) txt.textContent = msg;
  if(n) n.className = 'modal-notice on '+cls;
}
function hideNotice() { const n=document.getElementById('m-notice'); if(n) n.className='modal-notice'; }

// ══════════════════════════════════════════
// EDIT TAB
// ══════════════════════════════════════════
function switchEditTab(t) {
  ['m3u','xtream'].forEach(x => {
    document.getElementById('edit-mt-'+x)?.classList.toggle('on', x===t);
    document.getElementById('edit-mp-'+x)?.classList.toggle('on', x===t);
  });
}

// ════════════������═════════════════════════════
// PLAYLIST MANAGER
// ══════════════════════════════════════════
async function addPlaylist() {
  if (_mTab === 'm3u') {
    const name = document.getElementById('m-name').value.trim();
    const url  = document.getElementById('m-url').value.trim();
    if (!name || !url) { showNotice('⚠ Remplissez le nom et l\'URL','er'); return; }
    showNotice('Vérification de l\'URL…','ld');
    playlists.push({id:'pl-'+Date.now(), name, icon:'📋', type:'m3u', url});
    showNotice('✓ Playlist ajoutée','ok');
  } else {
    const name = document.getElementById('x-name').value.trim();
    const host = (document.getElementById('x-host').value.trim()).replace(/\/+$/,'');
    const user = document.getElementById('x-user').value.trim();
    const pass = document.getElementById('x-pass').value.trim();
    if (!name||!host||!user||!pass) { showNotice('⚠ Remplissez tous les champs','er'); return; }
    showNotice('✓ Playlist ajoutée','ok');
    playlists.push({id:'pl-'+Date.now(), name, icon:'🔑', type:'xtream', host, user, pass});
  }
  savePL();
  if (playlists.length===1||!selectedPL) selectPlaylist(playlists.length-1);
  setTimeout(() => { closeModal(); renderPLPage(); renderPLSlider(); goPage('home'); }, 700);
}

function selectPlaylist(idx) {
  selectedPLIndex = idx;
  selectedPL = playlists[idx] || null;
  const btn = document.getElementById('selected-pl-btn');
  if (selectedPL) {
    btn.style.display = 'flex';
    document.getElementById('selected-pl-name').textContent = selectedPL.name;
  } else { btn.style.display = 'none'; }
  const cpl = document.getElementById('card-pl-count');
  if (cpl) cpl.textContent = playlists.length + ' liste(s)';
  renderPLSlider();
  renderPLPage();
}

function deletePlaylist(id, e) {
  if (e) e.stopPropagation();
  closePlaylistMenus();
  const idx = playlists.findIndex(p => p.id === id);
  if (idx === -1) return;
  
  if (!confirm('Êtes-vous sûr de vouloir supprimer cette playlist ?')) return;
  
  playlists.splice(idx, 1); savePL();
  if (selectedPLIndex === idx) { selectedPL = null; selectedPLIndex = -1; }
  else if (selectedPLIndex > idx) selectedPLIndex--;
  selectPlaylist(selectedPLIndex >= 0 && selectedPLIndex < playlists.length ? selectedPLIndex : -1);
  renderPLPage(); renderPLSlider();
  log('✓ Playlist supprimée', 'ok');
}

function deleteSelectedPlaylist() {
  if (!selectedPL) return;
  if (!confirm('Supprimer cette playlist ?')) return;
  deletePlaylist(selectedPL.id); goPage('home');
}

function saveEditPlaylist() {
  if (selectedPLIndex < 0 || !playlists[selectedPLIndex]) return;
  playlists[selectedPLIndex] = {
    ...playlists[selectedPLIndex],
    name: document.getElementById('edit-name').value.trim() || playlists[selectedPLIndex].name,
    url:  document.getElementById('edit-url').value.trim() || '',
    host: document.getElementById('edit-host').value.trim() || '',
    user: document.getElementById('edit-user').value.trim() || '',
    pass: document.getElementById('edit-pass').value.trim() || '',
  };
  savePL(); selectPlaylist(selectedPLIndex); alert('Playlist enregistrée !');
}

// ── RENDER: mini slider on home — bs-sports always first, add button always last ──
function renderPLSlider() {
  const slider = document.getElementById('pl-slider');
  const sub = document.getElementById('pl-count-sub');
  if (!slider) return;
  if (sub) sub.textContent = playlists.length + ' liste(s)';
  slider.innerHTML = '';

  // Sort bs-sports first
  const sorted = [...playlists].sort((a,b) => a.id==='bs-sports' ? -1 : b.id==='bs-sports' ? 1 : 0);
  sorted.forEach(pl => {
    const i = playlists.indexOf(pl);
    const el = document.createElement('div');
    el.className = 'pl-mini' + (i === selectedPLIndex ? ' selected-card' : '');
    el.innerHTML = `
      <div class="pl-mini-icon">${pl.icon||'📋'}</div>
      <div class="pl-mini-name">${esc(pl.name)}</div>
      <div class="pl-mini-url">${esc(pl.url||pl.host||'Xtream')}</div>
    `;
    el.onclick = () => { selectPlaylist(i); goPage('home'); };
    slider.appendChild(el);
  });

  const addBtn = document.createElement('div');
  addBtn.className = 'pl-add-mini';
  addBtn.onclick = () => openAddModal();
  addBtn.innerHTML = `<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" style="width:16px;height:16px"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Ajouter</span>`;
  slider.appendChild(addBtn);
}

// ── RENDER: playlists page ──
function formatDate(dateStr, label='') {
  if (!dateStr) return null;
  let d;
  if (/^\d{10}$/.test(String(dateStr))) d = new Date(parseInt(dateStr)*1000);
  else d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const formatted = d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric'});
  return { formatted, label };
}

function formatExpiry(dateStr) {
  if (!dateStr) return null;
  let d;
  if (/^\d{10}$/.test(String(dateStr))) d = new Date(parseInt(dateStr)*1000);
  else d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const now = new Date(), diff = d - now, days = Math.floor(diff/86400000);
  const formatted = d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric'});
  let cls='expiry-ok', label=formatted;
  if (diff < 0) { cls='expiry-warn'; label='Expiré le '+formatted; }
  else if (days < 30) { cls='expiry-warn'; label=formatted+' (dans '+days+'j)'; }
  return { formatted: label, cls };
}

function renderPLPage() {
  const grid = document.getElementById('pl-page-grid');
  if (!grid) return;
  grid.innerHTML = '';
  playlists.forEach((pl, i) => {
    const isBuiltin = !!BUILTINS.find(b => b.id === pl.id);
    const card = document.createElement('div');
    card.className = 'pl-card' + (i === selectedPLIndex ? ' active-pl' : '');
    
    const expiry = formatExpiry(pl.expiry||pl.exp||pl.expiration||pl.exp_date||null);
    const created = formatDate(pl.created_at||pl.created||null);
    
    let dateInfoHTML = '';
    if (created || expiry) {
      dateInfoHTML = '<div class="pl-card-dates">';
      if (created) {
        dateInfoHTML += `<div class="pl-card-date pl-date-created"><svg viewBox="0 0 24 24" width="10" height="10" stroke="currentColor" fill="none" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>Créé: ${esc(created.formatted)}</div>`;
      }
      if (expiry) {
        dateInfoHTML += `<div class="pl-card-date pl-date-expiry ${expiry.cls}"><svg viewBox="0 0 24 24" width="10" height="10" stroke="currentColor" fill="none" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>Exp: ${esc(expiry.formatted)}</div>`;
      } else {
        dateInfoHTML += `<div class="pl-card-date pl-date-expiry expiry-unknown"><svg viewBox="0 0 24 24" width="10" height="10" stroke="currentColor" fill="none" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>Expiration inconnue</div>`;
      }
      dateInfoHTML += '</div>';
    }
    
    card.innerHTML = `
      <div class="pl-card-glow"></div>
      <div class="pl-card-top">
        <div class="pl-card-icon-wrap">${pl.icon||'📋'}</div>
        <div class="pl-card-name">${esc(pl.name)}</div>
        <div class="pl-card-type">${pl.type==='xtream'?'Xtream Codes':'M3U Playlist'}</div>
      </div>
      <div class="pl-card-bottom">
        <div style="display:flex;flex-direction:column;gap:6px;flex:1">
          <div class="pl-card-live"><div class="pl-live-dot"></div>Live</div>
          ${dateInfoHTML}
        </div>
        ${i===selectedPLIndex?'<div class="pl-card-badge">Sélectionnée</div>':''}
      </div>
      <div class="pl-card-menu" onclick="togglePlaylistMenu(${i},event)">⋮</div>
    `;
    card.onclick = (e) => { if(e.target.closest('.pl-del-btn')) return; selectPlaylist(i); goPage('home'); };
    grid.appendChild(card);
  });
  const add = document.createElement('div');
  add.className = 'pl-add-card';
  add.innerHTML = `<div class="pl-add-icon">＋</div><div class="pl-add-label">Ajouter une playlist</div>`;
  add.onclick = openAddModal;
  grid.appendChild(add);
}

// ── RENDER: settings ──
function renderSettings() {
  const sec = document.getElementById('pl-edit-section');
  if (!sec) return;
  if (selectedPL && selectedPLIndex >= 0) {
    sec.style.display = 'block';
    const el = id => document.getElementById(id);
    if(el('edit-name')) el('edit-name').value = selectedPL.name||'';
    if(el('edit-url'))  el('edit-url').value  = selectedPL.url||'';
    if(el('edit-host')) el('edit-host').value = selectedPL.host||'';
    if(el('edit-user')) el('edit-user').value = selectedPL.user||'';
    if(el('edit-pass')) el('edit-pass').value = selectedPL.pass||'';
    if (selectedPL.type==='xtream') switchEditTab('xtream'); else switchEditTab('m3u');
  } else { sec.style.display = 'none'; }
  const theme = document.documentElement.getAttribute('data-theme')||'dark';
  document.querySelectorAll('.theme-pill').forEach(p => p.classList.toggle('active', p.id==='theme-pill-'+theme));
}

// ════════════════════════════════════════════
// M3U LOADER — Advanced multi-proxy fallback
// ════════════════════════════════════════════

// Log URL safely without truncation
function logURL(url, prefix='') {
  const safe = url.replace(/password[=&][^&]+/gi, 'password=***').replace(/pass[=&][^&]+/gi, 'pass=***');
  const display = safe.length > 100 ? safe.slice(0, 97) + '...' : safe;
  log(prefix + display, 'inf');
}

const FETCH_PROXIES = [
  u => u,
  u => 'https://corsproxy.io/?'+encodeURIComponent(u),
  u => 'https://api.allorigins.win/raw?url='+encodeURIComponent(u),
  u => 'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(u),
];

async function fetchM3U(url, timeout=18000) {
  for (const pf of FETCH_PROXIES) {
    try {
      const proxyUrl = pf(url);
      logURL(url, 'Trying direct: ');
      const r = await fetch(proxyUrl, {
        signal: AbortSignal.timeout(timeout),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/x-mpegURL, text/plain, application/json, */*'
        }
      });
      if (!r.ok) {
        log('Response: '+r.status+' '+r.statusText, 'wn');
        continue;
      }
      const t = await r.text();
      // Accept M3U, TS, JSON, or any playlist format
      if (t && (t.includes('#EXTM3U')||t.includes('#EXTINF')||t.includes('http://') || t.includes('https://') || t.includes('{') || t.trim().startsWith('['))) {
        log('✓ Data received successfully', 'ok');
        return t;
      }
    } catch(e) { 
      log('Fetch error: '+(e?.message||e), 'wn'); 
    }
  }
  return null;
}

// Force fetch with multiple strategies
async function fetchM3UForced(url, timeout=25000) {
  const strategies = [
    // Strategy 1: Direct fetch with headers
    async () => {
      logURL(url, '🔄 Strategy 1 (Direct): ');
      const r = await fetch(url, {
        signal: AbortSignal.timeout(timeout),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/x-mpegURL, text/plain, */*',
          'Cache-Control': 'no-cache'
        }
      });
      if (!r.ok) throw new Error('HTTP '+r.status);
      return await r.text();
    },
    // Strategy 2: CORS proxy - corsproxy.io
    async () => {
      logURL(url, '🔄 Strategy 2 (CORSProxy): ');
      const proxyUrl = 'https://corsproxy.io/?'+encodeURIComponent(url);
      const r = await fetch(proxyUrl, {signal: AbortSignal.timeout(timeout)});
      if (!r.ok) throw new Error('Proxy HTTP '+r.status);
      return await r.text();
    },
    // Strategy 3: AllOrigins proxy
    async () => {
      logURL(url, '🔄 Strategy 3 (AllOrigins): ');
      const proxyUrl = 'https://api.allorigins.win/raw?url='+encodeURIComponent(url);
      const r = await fetch(proxyUrl, {signal: AbortSignal.timeout(timeout)});
      if (!r.ok) throw new Error('AllOrigins HTTP '+r.status);
      return await r.text();
    },
    // Strategy 4: CodeTabs proxy
    async () => {
      logURL(url, '🔄 Strategy 4 (CodeTabs): ');
      const proxyUrl = 'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(url);
      const r = await fetch(proxyUrl, {signal: AbortSignal.timeout(timeout)});
      if (!r.ok) throw new Error('CodeTabs HTTP '+r.status);
      return await r.text();
    },
    // Strategy 5: No-cors mode (limited but works for CORS issues)
    async () => {
      logURL(url, '🔄 Strategy 5 (NoCORS): ');
      const r = await fetch(url, {
        signal: AbortSignal.timeout(timeout),
        mode: 'no-cors',
        headers: {'User-Agent': 'Mozilla/5.0'}
      });
      if (!r.ok && r.type !== 'opaque') throw new Error('NoCORS failed');
      return await r.text();
    }
  ];

  for (const strategy of strategies) {
    try {
      const text = await strategy();
      if (text && (text.includes('#EXTM3U')||text.includes('#EXTINF')||text.includes('http://') || text.includes('https://') || text.includes('{') || text.trim().startsWith('['))) {
        log('✓ Successfully loaded with this strategy', 'ok');
        return text;
      }
      log('⚠ Strategy returned but no valid playlist data', 'wn');
    } catch(e) {
      log('✗ '+e.message, 'wn');
    }
  }
  return null;
}

// Proxy-only fetch for mixed-content (http:// URLs on https:// pages)
async function fetchM3UProxyOnly(url, timeout=22000) {
  const proxies = [
    {name: 'CORSProxy', fn: u => 'https://corsproxy.io/?'+encodeURIComponent(u)},
    {name: 'AllOrigins', fn: u => 'https://api.allorigins.win/raw?url='+encodeURIComponent(u)},
    {name: 'CodeTabs', fn: u => 'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(u)},
  ];
  
  for (const proxy of proxies) {
    try {
      logURL(url, `  ${proxy.name}: `);
      const proxyUrl = proxy.fn(url);
      const r = await fetch(proxyUrl, {
        signal: AbortSignal.timeout(timeout),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
      if (!r.ok) { 
        log(`  ${proxy.name} resp ${r.status}`, 'wn'); 
        continue; 
      }
      const t = await r.text();
      // Accept multiple playlist formats via proxy
      if (t && (t.includes('#EXTM3U')||t.includes('#EXTINF')||t.includes('http://') || t.includes('https://') || t.includes('{') || t.trim().startsWith('['))) {
        log(`  ✓ ${proxy.name} success`, 'ok');
        return t;
      }
      log(`  ${proxy.name} returned non-playlist content`, 'wn');
    } catch(e) { 
      log(`  ${proxy.name} error: `+(e?.message||e), 'wn'); 
    }
  }
  return null;
}

function buildXtreamUrls(pl) {
  const h = (pl.host||'').replace(/\/+$/,'');
  const u = encodeURIComponent(pl.user||'');
  const p = encodeURIComponent(pl.pass||'');
  
  // Validate that credentials are properly encoded
  if (!u || !p) {
    log('⚠ Warning: Username or password is empty', 'wn');
  }
  
  return [
    // Primary variants with full parameters
    `${h}/get.php?username=${u}&password=${p}&type=m3u_plus&output=hls`,
    `${h}/get.php?username=${u}&password=${p}&type=m3u_plus&output=ts`,
    `${h}/get.php?username=${u}&password=${p}&type=m3u_plus`,
    `${h}/get.php?username=${u}&password=${p}&type=m3u`,
    
    // Alternative parameter names
    `${h}/get.php?user=${u}&pass=${p}&type=m3u_plus&output=hls`,
    `${h}/get.php?user=${u}&pass=${p}&type=m3u_plus`,
    `${h}/get.php?user=${u}&pass=${p}`,
    
    // Other common endpoints
    `${h}/playlist?username=${u}&password=${p}`,
    `${h}/playlist?user=${u}&pass=${p}`,
    `${h}/get.php?username=${u}&password=${p}`,
    
    // M3U endpoint variants
    `${h}/m3u/get?username=${u}&password=${p}`,
    `${h}/m3u?username=${u}&password=${p}`,
    
    // Player endpoint
    `${h}/player_api.php?username=${u}&password=${p}`,
  ];
}

// Build URLs for M3U with optional username/password parameters
function buildM3UUrls(pl) {
  const url = (pl.url||'').trim();
  if (!url) return [];
  
  const urls = [url];
  
  // If playlist has user/pass and URL is plain M3U, try adding them as params
  if (pl.user && pl.pass && !url.includes('username=') && !url.includes('user=')) {
    const u = encodeURIComponent(pl.user);
    const p = encodeURIComponent(pl.pass);
    
    // Try different parameter combinations
    const sep = url.includes('?') ? '&' : '?';
    urls.push(`${url}${sep}username=${u}&password=${p}`);
    urls.push(`${url}${sep}user=${u}&pass=${p}`);
  }
  
  return urls;
}

async function loadM3UChannels(pl, type) {
  if (!pl) return;
  _currentPlaylistIdForPlayer = pl.id;

  const catList = document.getElementById('cat-list');
  const chList  = document.getElementById('ch-list');
  if (catList) catList.innerHTML = '<div class="empty-hint"><div class="mini-spin"></div></div>';
  if (chList)  chList.innerHTML  = '<div class="empty-hint"><div class="mini-spin"></div></div>';

  const prog = document.getElementById('sb-prog');
  const progNum = document.getElementById('prog-num');
  const progLabel = document.getElementById('prog-label');
  const progCircle = document.querySelector('.progress-circle');
  
  if (prog) { 
    prog.classList.add('on'); 
    if (progCircle) progCircle.classList.add('animating');
  }
  let processedCount = 0;
  let totalEstimate = null;
  
  // Progress update function
  function updateProgress(current, total, label = 'Chargement...') {
    processedCount = Math.min(current, total || current);
    if (total) totalEstimate = total;
    if (progNum) {
      if (total) {
        progNum.textContent = `${Math.floor(current)}/${total}`;
      } else {
        progNum.textContent = `${Math.floor(current)}/...`;
      }
    }
    if (progLabel) progLabel.textContent = label;
    if (progCircle && total) {
      const percent = Math.min((current / total) * 100, 100);
      const circumference = 283;
      const offset = circumference - (percent / 100) * circumference;
      progCircle.style.strokeDashoffset = offset;
    }
  }
  
  // Start with estimation (shows unknown total)
  let estimatedCount = 0;
  const pi = setInterval(() => { 
    estimatedCount += Math.random() * 5;
    updateProgress(estimatedCount, null, 'Chargement des catégories...');
  }, 300);

  const plName = document.getElementById('cat-pl-name');
  if (plName) plName.textContent = pl.name;

  let text = null;
  let lastError = null;
  const isMixedContent = (url) => url && url.startsWith('http://') && location.protocol === 'https:';

  if (pl.type==='xtream'||pl.host) {
    const urls = buildXtreamUrls(pl);
    log('🔗 Xtream: Trying '+urls.length+' URL variants', 'inf');
    
    for (const url of urls) {
      logURL(url, '  Attempt: ');
      try {
        if (isMixedContent(url)) {
          log('  Mixed content detected - using proxies only', 'inf');
          text = await fetchM3UProxyOnly(url, 25000);
        } else {
          // Try forced fetch with multiple strategies
          text = await fetchM3UForced(url, 25000);
        }
        if (text) { 
          log('✅ Xtream playlist loaded successfully!', 'ok'); 
          break; 
        }
      } catch(e) { 
        lastError = e.message;
        log('❌ Failed: '+e.message, 'er');
      }
    }
  }

  if (!text && pl.url) {
    log('📋 M3U Playlist: Attempting to load', 'inf');
    const m3uUrls = buildM3UUrls(pl);
    
    for (const url of m3uUrls) {
      logURL(url, '  Attempt: ');
      try {
        if (isMixedContent(url)) {
          text = await fetchM3UProxyOnly(url, 22000);
        } else {
          text = await fetchM3UForced(url, 22000);
        }
        if (text) { 
          log('✅ M3U playlist loaded successfully!', 'ok'); 
          break; 
        }
      } catch(e) { 
        lastError = e.message;
        log('❌ Failed: '+e.message, 'er');
      }
    }
  }

  clearInterval(pi);
  if (prog) { 
    if (progCircle) {
      progCircle.classList.remove('animating');
      progCircle.style.strokeDashoffset = '0';
    }
    // Wait for final channel count before displaying completion
    setTimeout(() => {
      const totalCh = allChannels.length;
      const totalCat = categories.length;
      if (progNum) progNum.textContent = `${totalCh}/${totalCh}`;
      if (progLabel) progLabel.textContent = `${totalCat} catégories, ${totalCh} chaînes`;
      setTimeout(()=>prog.classList.remove('on'), 1500);
    }, 100);
  }

  if (!text) {
    log('Chargement échoué: '+pl.name, 'er');
    const errorMsg = lastError ? `Erreur: ${lastError}` : 'Impossible de charger la playlist. Vérifiez l\'URL ou la connexion.';
    if (catList) catList.innerHTML = `<div class="empty-hint"><div class="eh-ico">⚠️</div><div class="eh-ttl">Chargement échoué</div><div style="font-size:12px;color:#999;margin-top:8px;text-align:center">${esc(errorMsg)}</div></div>`;
    if (chList)  chList.innerHTML = '';
    return;
  }

  allChannels = [];
  
  // Try to parse as JSON first (modern format)
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      // Array of channels
      parsed.forEach(ch => {
        if (ch.name && ch.url) {
          allChannels.push({
            name: ch.name || ch.title || 'Channel',
            group: ch.group || ch.category || ch.type || 'Général',
            logo: ch.logo || ch.icon || ch.thumbnail || '',
            url: ch.url || ch.stream || '',
          });
        }
      });
      log('Chargé (JSON): '+allChannels.length+' chaînes', 'ok');
    } else if (parsed.channels && Array.isArray(parsed.channels)) {
      // JSON with channels array
      parsed.channels.forEach(ch => {
        if (ch.name && ch.url) {
          allChannels.push({
            name: ch.name || ch.title || 'Channel',
            group: ch.group || ch.category || 'Général',
            logo: ch.logo || ch.icon || '',
            url: ch.url || ch.stream || '',
          });
        }
      });
      log('Chargé (JSON): '+allChannels.length+' chaînes', 'ok');
    }
  } catch(e) {}
  
  // If no JSON parsed, try M3U/TS format
  if (allChannels.length === 0) {
    const lines = text.split('\n');
    totalEstimate = lines.length;
    updateProgress(0, totalEstimate, 'Parsing M3U...');
    
    // Extract expiry from header
    const headerLine = lines.find(l=>l.startsWith('#EXTM3U'))||'';
    const expiryMatch = headerLine.match(/url-tvg-expiry="([^"]+)"|expiry="([^"]+)"|exp="([^"]+)"|x-tvg-url-expire="([^"]+)"/i);
    if (expiryMatch) {
      const ev = expiryMatch[1]||expiryMatch[2]||expiryMatch[3]||expiryMatch[4];
      if (ev && !pl.expiry) { pl.expiry = ev; savePL(); }
    }

    // Parse M3U/TS with support for nested structures, direct channels
    const categoryStack = [];
    for (let i=0; i<lines.length; i++) {
      // Update progress every 50 lines
      if (i % 50 === 0) {
        updateProgress(i, lines.length, `Parsing: ${allChannels.length} chaînes trouvées...`);
      }
      const line = lines[i].trim();
      
      // Handle category headers
      if (line.startsWith('#EXTCAT:') || line.startsWith('#CATEGORY:')) {
        const catName = line.replace(/^#(EXTCAT|CATEGORY):/, '').trim();
        if (catName) categoryStack.push(catName);
        continue;
      }
      
      // Handle nested category section markers
      if (line.match(/^#.*(START|BEGIN).*CATEGORY/i)) {
        const match = line.match(/['"](.*)['"]/);
        if (match && match[1]) categoryStack.push(match[1]);
        continue;
      }
      
      if (line.startsWith('#EXTINF') || line.match(/^#EXT[A-Z]*INF/)) {
        const streamUrl = (lines[i+1]||'').trim();
        if (!streamUrl||streamUrl.startsWith('#')) continue;
        const nameMatch  = line.match(/,(.+)$/);
        const groupMatch = line.match(/group-title="([^"]*)"/i);
        const logoMatch  = line.match(/tvg-logo="([^"]+)"/i)||line.match(/logo="([^"]+)"/i);
        
        // Determine group: explicit group-title, parent category from stack, or default
        let group = 'Général';
        if (groupMatch && groupMatch[1].trim()) {
          group = groupMatch[1].trim();
        } else if (categoryStack.length > 0) {
          group = categoryStack[categoryStack.length - 1];
        }
        
        allChannels.push({
          name:  nameMatch  ? nameMatch[1].trim()  : 'Channel',
          group: group,
          logo:  logoMatch  ? logoMatch[1].trim()  : '',
          url:   streamUrl,
        });
      }
    }
    log('Chargé (M3U): '+allChannels.length+' chaînes', 'ok');
  }
  
  if (allChannels.length === 0) {
    log('Aucune chaîne trouvée dans la playlist', 'wn');
  }

  let filtered = allChannels;
  if (type==='movies') filtered = allChannels.filter(c=>/movie|film|cinema|vod/i.test(c.group));
  else if (type==='series') filtered = allChannels.filter(c=>/serie|show|episode|season|drama/i.test(c.group));
  if (!filtered.length) filtered = allChannels;

  // Build category map with both direct channels and nested categories
  const catMap = {};
  filtered.forEach(c => { if(!catMap[c.group]) catMap[c.group]=0; catMap[c.group]++; });
  categories = Object.entries(catMap).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);

  renderCats(filtered);
  if (categories.length) selectCat(categories[0].name, filtered);

  // Restore last channel highlight (no auto-play)
  const lastCh = _lastChannelPerPlaylist[pl.id];
  if (lastCh) {
    setTimeout(() => {
      document.querySelectorAll('.ch-item').forEach(el => {
        if (el.querySelector('.ch-name')?.textContent === lastCh.name) {
          el.classList.add('on');
          el.scrollIntoView({block:'nearest'});
        }
      });
    }, 400);
  }
}

function renderCats(channels) {
  const list = document.getElementById('cat-list');
  if (!list) return;
  list.innerHTML = '';
  const frag = document.createDocumentFragment();
  frag.appendChild(makeCatItem('ALL', guessCatIcon('ALL'), 'Toutes les chaînes', channels.length, channels));
  categories.forEach(cat => frag.appendChild(makeCatItem(cat.name, guessCatIcon(cat.name), cat.name, cat.count, channels)));
  list.appendChild(frag);
}

function makeCatItem(id, icon, label, count, channels) {
  const el = document.createElement('div');
  el.className = 'cat-item'+(id===currentCat||(currentCat===null&&id==='ALL')?' on':'');
  el.dataset.id = id;
  el.innerHTML = `<div class="cat-icon">${icon}</div><div class="cat-name">${esc(label)}</div><div class="cat-count">${count}</div>`;
  el.onclick = function() {
    const selectedId = this.dataset.id;
    const catList = document.getElementById('cat-list');
    
    // Batch DOM updates
    currentCat = selectedId;
    
    // Update active state efficiently
    const items = catList.querySelectorAll('.cat-item');
    for (let i = 0; i < items.length; i++) {
      items[i].classList.toggle('on', items[i].dataset.id === selectedId);
    }
    
    const catNameEl = document.getElementById('ch-cat-name'); 
    if (catNameEl) catNameEl.textContent = label;
    
    // Filter channels
    filteredChannels = selectedId === 'ALL' ? channels : channels.filter(c => c.group === selectedId);
    
    // Clear search and render
    const searchEl = document.getElementById('ch-srch');
    if (searchEl) searchEl.value = '';
    
    renderChannels(filteredChannels);
  };
  return el;
}

function guessCatIcon(g) {
  g = (g||'').toLowerCase();
  if (/foot|soccer|sport|football|ballon/.test(g)) return '⚽';
  if (/basket|nba/.test(g)) return '🏀';
  if (/tennis/.test(g)) return '🎾';
  if (/box|combat|ufc|mma/.test(g)) return '🥊';
  if (/motor|f1|formula|nascar/.test(g)) return '🏎️';
  if (/golf/.test(g)) return '⛳';
  if (/film|movie|cinema|vod/.test(g)) return '🎬';
  if (/serie|show|drama/.test(g)) return '📺';
  if (/news|actu|info/.test(g)) return '📰';
  if (/music|musique/.test(g)) return '🎵';
  if (/document/.test(g)) return '📚';
  if (/kids|enfant|junior|jeunesse/.test(g)) return '👶';
  if (/all|tout/.test(g)) return '🎯';
  return '📡';
}

let filterCatsTimer = null;

function filterCats(q) {
  if (filterCatsTimer) clearTimeout(filterCatsTimer);
  
  if (!q) {
    // Show all categories and direct channels if no search
    document.querySelectorAll('#cat-list .cat-item').forEach(el => {
      el.style.display = '';
    });
    return;
  }
  
  // Debounce category filtering
  filterCatsTimer = setTimeout(() => {
    const query = q.toLowerCase();
    document.querySelectorAll('#cat-list .cat-item').forEach(el => {
      const n = el.querySelector('.cat-name')?.textContent||'';
      const id = el.dataset.id||'';
      
      // Show category if name matches
      let show = n.toLowerCase().includes(query);
      
      // Also show if this category contains matching channels
      if (!show && id !== 'ALL') {
        const matchingChannels = filteredChannels.filter(c => 
          c.group === id && c.name.toLowerCase().includes(query)
        );
        show = matchingChannels.length > 0;
      }
      
      el.style.display = show ? '' : 'none';
    });
  }, 150);
}

function selectCat(name, channels) {
  currentCat = name;
  document.querySelectorAll('#cat-list .cat-item').forEach(el=>el.classList.toggle('on',el.dataset.id===name));
  filteredChannels = name==='ALL' ? channels : channels.filter(c=>c.group===name);
  renderChannels(filteredChannels);
}

// Virtual scrolling configuration
const CHANNELS_PER_PAGE = 50;
let currentChannelPage = 0;
let channelRenderTimer = null;
let scrollRAF = null;
let isRendering = false;

function renderChannels(chs) {
  const list = document.getElementById('ch-list');
  if (!list) return;
  
  if (!chs.length) {
    list.innerHTML = '<div class="empty-hint"><div class="eh-ico">📭</div><div class="eh-ttl">Aucune chaîne</div></div>';
    return;
  }
  
  // Clear and reset pagination for new data
  list.innerHTML = '';
  currentChannelPage = 0;
  clearTimeout(channelRenderTimer);
  if (scrollRAF) cancelAnimationFrame(scrollRAF);
  isRendering = false;
  
  // Render first page immediately
  renderChannelPage(chs, 0, list);
  
  // Setup optimized infinite scroll
  list.onscroll = () => {
    if (scrollRAF) cancelAnimationFrame(scrollRAF);
    if (isRendering) return;
    
    scrollRAF = requestAnimationFrame(() => {
      if (isRendering) return;
      
      const scrollPercentage = (list.scrollTop + list.clientHeight) / list.scrollHeight;
      if (scrollPercentage > 0.75) {
        const nextPage = currentChannelPage + 1;
        const startIdx = nextPage * CHANNELS_PER_PAGE;
        if (startIdx < chs.length) {
          isRendering = true;
          currentChannelPage = nextPage;
          renderChannelPage(chs, nextPage, list);
          
          // Reset rendering flag after paint
          if (channelRenderTimer) clearTimeout(channelRenderTimer);
          channelRenderTimer = setTimeout(() => {
            isRendering = false;
          }, 50);
        }
      }
    });
  };
}

function renderChannelPage(chs, pageNum, list) {
  const start = pageNum * CHANNELS_PER_PAGE;
  const end = Math.min(start + CHANNELS_PER_PAGE, chs.length);
  const page = chs.slice(start, end);
  
  const frag = document.createDocumentFragment();
  
  page.forEach(ch => {
    const el = document.createElement('div');
    el.className = 'ch-item';
    const logoHTML = ch.logo
      ? `<img src="${esc(ch.logo)}" alt="" crossorigin="anonymous"
             onerror="this.onerror=null;this.src='';this.style.display='none';this.nextElementSibling.style.display='flex'"
             loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:6px">
         <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.5" style="display:none;width:14px;height:14px"><rect x="2" y="4" width="20" height="13" rx="2"/></svg>`
      : `<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.5" style="width:14px;height:14px"><rect x="2" y="4" width="20" height="13" rx="2"/></svg>`;
    el.innerHTML = `
      <div class="ch-logo-wrap">${logoHTML}</div>
      <div class="ch-info">
        <div class="ch-name">${esc(ch.name)}</div>
        <div class="ch-group">${esc(ch.group)}</div>
      </div>
    `;
    el.onclick = () => {
      document.querySelectorAll('.ch-item').forEach(c=>c.classList.remove('on'));
      el.classList.add('on');
      const np = document.getElementById('now-playing'); if(np) np.textContent = ch.name;
      const ph = document.getElementById('ph-now'); if(ph) ph.textContent = ch.name;
      if (_currentPlaylistIdForPlayer) {
        _lastChannelPerPlaylist[_currentPlaylistIdForPlayer] = {name:ch.name, url:ch.url};
        saveLastCh();
      }
      smartPlay(ch.url, ch.name);
    };
    frag.appendChild(el);
  });
  
  list.appendChild(frag);
}

let filterChsTimer = null;

function filterChs(q) {
  if (filterChsTimer) clearTimeout(filterChsTimer);
  
  // Debounce filtering to avoid excessive re-renders
  filterChsTimer = setTimeout(() => {
    const query = q.toLowerCase();
    const results = query ? filteredChannels.filter(c=>c.name.toLowerCase().includes(query)||c.group.toLowerCase().includes(query)) : filteredChannels;
    renderChannels(results);
  }, 180);
}

// ══════════════════════════════════════════
// LOGGING
// ══════════════════════════════════════════
function log(m, t='dim') {
  const box = document.getElementById('logbox');
  if (!box) return;
  const ts = new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const d = document.createElement('div');
  d.className = 'l'+t; d.textContent = '['+ts+'] '+m;
  box.appendChild(d); box.scrollTop = box.scrollHeight;
  while (box.children.length > 300) box.removeChild(box.firstChild);
}

function ss(id, v, c) {
  [id, 'stat-'+id.replace('s-','')].forEach(xid => {
    const el = document.getElementById(xid); if(!el) return;
    el.textContent = v;
    el.className = (xid.startsWith('stat-')?'stat-v':'ic-v')+(c?' '+c:'');
  });
}

// ══════════════════════════════════════════
// PLAYER ENGINES
// ══════════════════════════════════════════
const vid = document.getElementById('vid');

function setEngBadge(e) {
  ['hls','dash','native'].forEach(x => {
    const el = document.getElementById('etag-'+x); if(el) el.className='etag'+(e===x?' lit':'');
    const ep = document.getElementById('ep-'+x); if(ep) ep.className='engp'+(e===x?' lit':'');
  });
  ss('s-engine', e?e.toUpperCase():'—', e?'ok':'');
  currentEng = e||'';
}

function showScr(id) {
  ['scr-idle','scr-load','scr-err'].forEach(s => {
    const el = document.getElementById(s); if(!el) return;
    el.className = 'scr'+(s===id?'':' off');
  });
}

function lt(t,s) {
  const a=document.getElementById('lt'),b=document.getElementById('ls');
  if(a) a.textContent=t; if(b) b.textContent=s||'';
}
function al(t) { const e=document.getElementById('al'); if(e) e.textContent+=(e.textContent?'\n':'')+t; }
function clral() { const e=document.getElementById('al'); if(e) e.textContent=''; }
function pinOvl(v) { const o=document.getElementById('ovl'); if(o) o.classList.toggle('ovl-pin',v); }

function destroyPlayer() {
  if (_autoRetryTimer) { clearTimeout(_autoRetryTimer); _autoRetryTimer=null; }
  if (_stallTimer) { clearTimeout(_stallTimer); _stallTimer=null; }
  if (HLS_inst) { try{HLS_inst.destroy();}catch(e){} HLS_inst=null; }
  if (DASH_inst) { try{DASH_inst.reset();}catch(e){} DASH_inst=null; }
  vid.pause();
  try { vid.src=''; vid.removeAttribute('src'); vid.load(); } catch(e) {}
}

function stopPlayer() {
  _playActive = false;
  destroyPlayer();
  showScr('scr-idle'); setEngBadge('');
  ss('s-status','Inactif',''); ss('s-engine','—',''); ss('s-quality','—',''); ss('s-buffer','—','');
  const ppbtn=document.getElementById('ppbtn'); if(ppbtn) ppbtn.textContent='▶';
  const lp=document.getElementById('livepill'); if(lp) lp.style.display='none';
  const np=document.getElementById('now-playing'); if(np) np.textContent='—';
  const ph=document.getElementById('ph-now'); if(ph) ph.textContent='Sélectionnez une chaîne';
}

function eHLS(url, mode='default') {
  return new Promise((ok, fail) => {
    if (typeof Hls==='undefined'||!Hls.isSupported()) { fail('HLS.js N/A'); return; }
    al('  → HLS.js ['+mode+']'); setEngBadge('hls'); lt('HLS.js','Chargement manifest…');
    const cfg = {
      enableWorker:true, startLevel:-1,
      lowLatencyMode: mode!=='frag',
      manifestLoadingMaxRetry:4, manifestLoadingTimeOut:14000, manifestLoadingRetryDelay:1000,
      levelLoadingMaxRetry:4,   levelLoadingTimeOut:14000,
      fragLoadingMaxRetry:6,    fragLoadingTimeOut:22000, fragLoadingRetryDelay:500,
      maxBufferLength: mode==='frag' ? 90 : 30,
      maxMaxBufferLength:120, maxBufferHole:1.5,
      highBufferWatchdogPeriod:3, nudgeMaxRetry:5,
      maxAudioFramesDrift:3,
    };
    const h = new Hls(cfg);
    HLS_inst=h; h.loadSource(url); h.attachMedia(vid);
    let d=false;
    h.on(Hls.Events.MANIFEST_PARSED,(e,data)=>{ if(d) return; d=true; if(data.levels) fillQ(data.levels); ok('hls'); });
    h.on(Hls.Events.LEVEL_SWITCHED,(e,dt)=>{ const l=h.levels[dt.level]; ss('s-quality',l&&l.height?l.height+'p':'Auto','ok'); });
    h.on(Hls.Events.ERROR,(e,dt)=>{
      if (dt.fatal&&!d) { d=true; try{h.destroy();}catch(x){} HLS_inst=null; fail('HLS:'+dt.type+'/'+dt.details); }
      else if (!dt.fatal) log('HLS warn: '+dt.details,'wn');
    });
    setTimeout(()=>{ if(!d){d=true;try{h.destroy();}catch(x){}HLS_inst=null;fail('HLS timeout');} },22000);
  });
}

function eDASH(url) {
  return new Promise((ok,fail) => {
    if (typeof dashjs==='undefined') { fail('dashjs N/A'); return; }
    al('  → DASH.js'); setEngBadge('dash'); lt('DASH.js','Chargement MPD…');
    let p; try{p=dashjs.MediaPlayer().create();}catch(e){fail('dashjs init');return;}
    DASH_inst=p; p.initialize(vid,url,true);
    try { p.updateSettings({streaming:{retryAttempts:{MPD:4,MediaSegment:6},retryIntervals:{MPD:1000,MediaSegment:500}}}); } catch(e) {}
    let d=false;
    const win=()=>{if(!d){d=true;ok('dash');}};
    p.on(dashjs.MediaPlayer.events.PLAYBACK_PLAYING,win);
    p.on(dashjs.MediaPlayer.events.PLAYBACK_STARTED,win);
    p.on(dashjs.MediaPlayer.events.ERROR,e=>{if(!d){d=true;try{p.reset();}catch(x){}DASH_inst=null;fail('DASH:'+(e?.error?.code||'?'));}});
    setTimeout(()=>{if(!d){d=true;try{p.reset();}catch(x){}DASH_inst=null;fail('DASH timeout');}},18000);
  });
}

function eNative(url, cors=false) {
  return new Promise((ok,fail) => {
    const lbl = cors?'HTML5+CORS':'HTML5';
    al('  → '+lbl); setEngBadge('native'); lt(lbl,'Lecture directe…');
    if(cors) vid.crossOrigin='anonymous'; else vid.removeAttribute('crossOrigin');
    vid.src=url;
    let d=false;
    const win=()=>{if(!d){d=true;rmEv();ok('native');}};
    const err=()=>{if(!d){d=true;rmEv();vid.src='';vid.removeAttribute('crossOrigin');fail(lbl+' err '+(vid.error?.code||'?'));}};
    function rmEv(){vid.removeEventListener('canplay',win);vid.removeEventListener('loadeddata',win);vid.removeEventListener('error',err);}
    vid.addEventListener('canplay',win); vid.addEventListener('loadeddata',win); vid.addEventListener('error',err);
    vid.load();
    setTimeout(()=>{if(!d){d=true;rmEv();vid.src='';fail(lbl+' timeout');}},16000);
  });
}

const PLAY_PROXIES = ['https://corsproxy.io/?','https://api.allorigins.win/raw?url='];

function detectType(url) {
  const u=url.toLowerCase().split('?')[0];
  if (/\.(m3u8|m3u)/.test(u)||/\/m3u8/.test(u)||/output=hls/.test(url)) return 'hls';
  if (/\.mpd/.test(u)||/\/dash\//.test(u)) return 'dash';
  if (/\.(mp4|mkv|webm|avi|mov|flv|ts)($|\?)/.test(u)) return 'direct';
  return 'unknown';
}

async function smartPlay(url, name) {
  if (!url?.trim()) return;
  url=url.trim(); destroyPlayer();
  _playActive=true;
  currentURL=url; currentName=name||'Stream';
  totalAttempts++;
  ss('s-attempts',totalAttempts); ss('s-status','Connexion','wn');
  setEngBadge(''); clral(); pinOvl(false); showScr('scr-load');
  const lp=document.getElementById('livepill'); if(lp) lp.style.display='none';
  const np=document.getElementById('now-playing'); if(np) np.textContent=currentName;
  const qs=document.getElementById('qsel'); if(qs) qs.innerHTML='<option value="-1">Auto</option>';

  log('═══ PLAY: '+url,'inf');
  const type=detectType(url);
  const P = [];
  if (type==='hls'||type==='unknown') {
    P.push(()=>eHLS(url,'default'),()=>eNative(url,false),()=>eNative(url,true),()=>eDASH(url),()=>eHLS(url,'frag'));
  } else if (type==='dash') {
    P.push(()=>eDASH(url),()=>eHLS(url,'default'),()=>eNative(url,false));
  } else {
    P.push(()=>eNative(url,false),()=>eNative(url,true),()=>eHLS(url,'default'));
  }
  PLAY_PROXIES.forEach(px => {
    const pu=px+encodeURIComponent(url);
    P.push(()=>{ al('  → Proxy '+px.slice(8,28)+'…'); return eHLS(pu,'default').catch(()=>{destroyPlayer();return eNative(pu,false);}); });
  });

  for (const attempt of P) {
    if (!_playActive) return;
    try {
      destroyPlayer();
      const r = await attempt();
      if (!_playActive) { destroyPlayer(); return; }
      log('✓ SUCCESS: '+r,'ok'); onWin(r); return;
    } catch(e) { log('✗ '+e,'er'); destroyPlayer(); }
  }

  if (!_playActive) return;
  showScr('scr-err');
  document.getElementById('et').textContent='Lecture échouée';
  const isHTTPmix = url.startsWith('http://')&&location.protocol==='https:';
  document.getElementById('es').textContent = isHTTPmix
    ? 'Flux HTTP sur page HTTPS. Ouvrez ce fichier localement.'
    : 'Flux hors ligne, géo-bloqué ou format non supporté.';
  ss('s-status','Échec','er');
  log('═══ TOUS MOTEURS ÉCHOUÉS','er');
  // Auto-retry after 8s
  _autoRetryTimer = setTimeout(()=>{ if(_playActive&&currentURL){log('↺ Auto-retry…','wn');smartPlay(currentURL,currentName);} },8000);
}

function onWin(eng) {
  setEngBadge(eng); vid.play().catch(()=>{});
  showScr(null); pinOvl(true); setTimeout(()=>pinOvl(false),4000);
  const ppbtn=document.getElementById('ppbtn'); if(ppbtn) ppbtn.textContent='⏸';
  const lp=document.getElementById('livepill'); if(lp) lp.style.display='flex';
  ss('s-status','Lecture','ok'); log('▶ Lecture via '+eng,'ok');
}

// ── VIDEO EVENTS ──
vid.addEventListener('waiting',()=>{ ss('s-status','Tampon','wn'); scheduleStallRecovery(); });
vid.addEventListener('playing',()=>{ ss('s-status','Lecture','ok'); cancelStallRecovery(); });
vid.addEventListener('pause',()=>ss('s-status','Pause',''));
vid.addEventListener('ended',()=>{ ss('s-status','Terminé',''); pinOvl(true); });
vid.addEventListener('loadedmetadata',()=>{ if(vid.videoWidth&&vid.videoHeight) ss('s-quality',vid.videoWidth+'×'+vid.videoHeight,'ok'); });
vid.addEventListener('timeupdate',()=>{
  if(!vid.duration||!isFinite(vid.duration)) return;
  const p=vid.currentTime/vid.duration;
  const ps=document.getElementById('pseek'); if(ps) ps.style.width=(p*100)+'%';
  const r=vid.duration-vid.currentTime, m=Math.floor(r/60), s=Math.floor(r%60);
  const tt=document.getElementById('ttxt'); if(tt) tt.textContent=m+':'+(s<10?'0':'')+s;
  updBuf();
});

function scheduleStallRecovery() {
  cancelStallRecovery();
  _stallTimer = setTimeout(()=>{
    if (!_playActive) return;
    if (vid.readyState<3 && currentURL) {
      log('Stall — récupération…','wn');
      if (HLS_inst) { try{HLS_inst.recoverMediaError();}catch(e){} }
      else { const t=vid.currentTime; vid.load(); vid.currentTime=t; vid.play().catch(()=>{}); }
    }
  }, 8000);
}
function cancelStallRecovery() { if(_stallTimer){clearTimeout(_stallTimer);_stallTimer=null;} }

function updBuf() {
  const b=vid.buffered; if(!b.length) return;
  const bv=b.end(b.length-1)-vid.currentTime;
  if(bv>=0) ss('s-buffer',bv.toFixed(1)+'s','ok');
  if(vid.duration&&isFinite(vid.duration)){const pb=document.getElementById('pbuf');if(pb)pb.style.width=(b.end(b.length-1)/vid.duration*100)+'%';}
}

// ── CONTROLS ──
function togglePlay(){if(vid.paused){vid.play();document.getElementById('ppbtn').textContent='⏸';}else{vid.pause();document.getElementById('ppbtn').textContent='▶';}}
function skip(s){vid.currentTime=Math.max(0,vid.currentTime+s);}
function toggleMute(){vid.muted=!vid.muted;document.getElementById('mbtn').textContent=vid.muted?'🔇':'🔊';}
function setVol(v){vid.volume=parseFloat(v);vid.muted=v==0;document.getElementById('mbtn').textContent=v==0?'🔇':'🔊';}
function seekClick(e){if(!vid.duration||!isFinite(vid.duration))return;const r=e.currentTarget.getBoundingClientRect();vid.currentTime=((e.clientX-r.left)/r.width)*vid.duration;}
function fillQ(levels){const s=document.getElementById('qsel');if(!s)return;s.innerHTML='<option value="-1">Auto</option>';levels.forEach((l,i)=>{const o=document.createElement('option');o.value=i;o.textContent=l.height?l.height+'p':(l.bitrate?Math.round(l.bitrate/1000)+'k':'L'+i);s.appendChild(o);});}
function setQ(v){if(HLS_inst)HLS_inst.currentLevel=parseInt(v);}
function toggleFS(){const c=document.getElementById('pbox');if(!document.fullscreenElement)c.requestFullscreen?.();else document.exitFullscreen?.();}
async function togglePiP(){if(document.pictureInPictureElement)await document.exitPictureInPicture();else await vid.requestPictureInPicture?.().catch(()=>{});}
function retry(){if(currentURL)smartPlay(currentURL,currentName);}
function copyURL(){navigator.clipboard?.writeText(currentURL).then(()=>log('URL copiée','ok'));}

// ── VLC OPENER ──
function openInVLC() {
  if (!currentURL) {
    log('Aucune chaîne sélectionnée', 'wn');
    return;
  }
  
  log('Ouverture du flux dans VLC...', 'ok');
  
  // Create a temporary link element
  const link = document.createElement('a');
  link.style.display = 'none';
  
  // Use vlc:// protocol with proper URL encoding
  const vlcProtocolUrl = 'vlc://' + currentURL;
  link.href = vlcProtocolUrl;
  link.target = '_blank';
  
  // Append and click
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  // Also copy URL for manual fallback
  navigator.clipboard?.writeText(currentURL).catch(() => {});
}

// ── KEYBOARD ──
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT') return;
  if(e.code==='Space'){e.preventDefault();togglePlay();}
  if(e.code==='ArrowLeft')skip(-10); if(e.code==='ArrowRight')skip(10);
  if(e.code==='ArrowUp'){const v=Math.min(1,vid.volume+.1);vid.volume=v;const s=document.getElementById('vsl');if(s)s.value=v;}
  if(e.code==='ArrowDown'){const v=Math.max(0,vid.volume-.1);vid.volume=v;const s=document.getElementById('vsl');if(s)s.value=v;}
  if(e.code==='KeyF')toggleFS(); if(e.code==='KeyM')toggleMute();
});

// ── UTILITIES ──
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}

// ══════════════════════════════════════════
// JOURNALIZATION — DIRECT CONTENT
// ══════════════════════════════════════════
let _rawAPIResponse = null;

async function loadAndDisplayDirectContent() {
  if (!selectedPL) {
    alert('Veuillez d\'abord sélectionner une playlist.');
    return;
  }
  
  const dcContent = document.getElementById('dc-content');
  if (!dcContent) return;
  
  dcContent.textContent = 'Chargement des données API...\n⏳ Tentatives en cours...';
  log('🔄 Chargement des données brutes pour: ' + selectedPL.name, 'inf');
  
  try {
    let text = null;
    let testedUrls = [];
    const isMixedContent = (url) => url && url.startsWith('http://') && location.protocol === 'https:';
    let lastError = '';
    
    // Try Xtream URLs if type is xtream
    if (selectedPL.type === 'xtream' || selectedPL.host) {
      const urls = buildXtreamUrls(selectedPL);
      log('📡 Tentative Xtream Codes: ' + urls.length + ' URLs', 'inf');
      for (const url of urls) {
        try {
          testedUrls.push(url);
          log('  ↳ ' + url.slice(0, 70) + '...', 'inf');
          if (isMixedContent(url)) {
            text = await fetchM3UProxyOnly(url, 25000);
          } else {
            text = await fetchM3U(url, 20000);
          }
          if (text) {
            log('✓ Réponse Xtream reçue', 'ok');
            break;
          }
        } catch(e) {
          lastError = e.message;
        }
      }
    }
    
    // Try M3U URL with various parameter combinations
    if (!text && selectedPL.url) {
      const m3uUrls = buildM3UUrls(selectedPL);
      log('🔗 Tentative M3U: ' + m3uUrls.length + ' URL(s)', 'inf');
      for (const url of m3uUrls) {
        try {
          testedUrls.push(url);
          log('  ↳ ' + url.slice(0, 70) + '...', 'inf');
          if (isMixedContent(url)) {
            text = await fetchM3UProxyOnly(url, 22000);
          } else {
            text = await fetchM3U(url, 18000);
          }
          if (text) {
            log('✓ Réponse M3U reçue', 'ok');
            break;
          }
        } catch(e) {
          lastError = e.message;
        }
      }
    }
    
    if (text) {
      _rawAPIResponse = text;
      
      // Try to parse as JSON
      try {
        const parsed = JSON.parse(text);
        dcContent.textContent = JSON.stringify(parsed, null, 2);
        log('✓ Format JSON détecté et formaté', 'ok');
      } catch(e) {
        // Display as plain text if not JSON
        dcContent.textContent = text;
        log('✓ Format texte brut affiché', 'ok');
      }
    } else {
      const lastTestedUrl = testedUrls.length > 0 ? testedUrls[testedUrls.length - 1] : 'N/A';
      dcContent.textContent = 'Erreur: Impossible de charger les données API.\n\n❌ Dernière URL testée:\n' + lastTestedUrl + '\n\n⚠️ Raison possible:\n• URL invalide ou serveur inaccessible\n• Nom d\'utilisateur/mot de passe incorrect\n• Serveur ne répond pas\n• Connexion Internet instable\n\n💡 Conseil:\n• Vérifiez que la playlist fonctionne dans d\'autres lecteurs\n• Testez l\'URL directement dans le navigateur\n• Vérifiez vos identifiants de connexion';
      log('❌ Impossible de charger après ' + (selectedPL.type === 'xtream' ? 'URLs Xtream' : 'URL M3U'), 'er');
    }
  } catch(err) {
    dcContent.textContent = 'Erreur lors du chargement:\n\n' + (err.message || String(err));
    log('Erreur Direct Content: ' + err.message, 'er');
  }
}

function clearDirectContent() {
  const dcContent = document.getElementById('dc-content');
  if (dcContent) {
    dcContent.textContent = 'Aucune données. Sélectionnez une playlist...';
  }
  _rawAPIResponse = null;
}

// ══════════════════════════════════════════
// PLAYLIST MANAGEMENT — MENU & MODAL
// ══════════════════════════════════════════
let _editingPlaylistIndex = -1;

function togglePlaylistMenu(index, event) {
  event.stopPropagation();
  const card = event.target.closest('.pl-card');
  if (!card) return;
  
  // Remove existing menu if any
  document.querySelectorAll('.pl-ctx-menu').forEach(m => m.remove());
  
  const pl = playlists[index];
  
  const menu = document.createElement('div');
  menu.className = 'pl-ctx-menu';
  menu.innerHTML = `
    <button class="pl-ctx-item" onclick="openEditModal(${index})">✎ Modifier</button>
    <button class="pl-ctx-item danger" onclick="deletePlaylist('${pl.id}',event)">✕ Supprimer</button>
  `;
  
  card.style.position = 'relative';
  const menuWrapper = document.createElement('div');
  menuWrapper.style.position = 'absolute';
  menuWrapper.style.top = '0';
  menuWrapper.style.right = '0';
  menuWrapper.appendChild(menu);
  card.appendChild(menuWrapper);
  
  // Close menu when clicking outside
  setTimeout(() => {
    document.addEventListener('click', closePlaylistMenus, { once: true });
  }, 0);
}

function closePlaylistMenus() {
  document.querySelectorAll('.pl-ctx-menu').forEach(m => m.closest('div').remove());
}

function openEditModal(index) {
  closePlaylistMenus();
  _editingPlaylistIndex = index;
  const pl = playlists[index];
  
  const modal = document.getElementById('edit-modal');
  const nameInput = document.getElementById('edit-modal-name');
  const typeSelector = document.getElementById('edit-modal-type-selector');
  const fieldsDiv = document.getElementById('edit-modal-fields');
  
  nameInput.value = pl.name || '';
  
  // Type selector
  typeSelector.innerHTML = `
    <div class="modal-form-group">
      <label class="modal-label">Type</label>
      <select id="edit-modal-type" class="modal-input" onchange="updateEditModalFields()">
        <option value="m3u" ${pl.type === 'm3u' ? 'selected' : ''}>M3U Playlist</option>
        <option value="xtream" ${pl.type === 'xtream' ? 'selected' : ''}>Xtream Codes</option>
      </select>
    </div>
  `;
  
  // Fields based on type
  updateEditModalFields();
  
  // Add backdrop click handler
  modal.onclick = (e) => {
    if (e.target === modal) closeEditModal();
  };
  
  modal.classList.remove('hidden');
}

function updateEditModalFields() {
  const pl = playlists[_editingPlaylistIndex];
  const currentType = document.getElementById('edit-modal-type')?.value;
  const newType = currentType || pl.type;
  const oldType = pl.type;
  const fieldsDiv = document.getElementById('edit-modal-fields');
  
  // If switching from Xtream to M3U, build URL from host/user/pass
  let url = pl.url || '';
  let host = pl.host || '';
  let user = pl.user || '';
  let pass = pl.pass || '';
  
  if (oldType === 'xtream' && newType === 'm3u' && host && !url) {
    // Convert Xtream credentials to M3U URL
    const u = encodeURIComponent(user);
    const p = encodeURIComponent(pass);
    url = `${host}/get.php?username=${u}&password=${p}&type=m3u_plus&output=hls`;
  }
  
  // If switching from M3U to Xtream, parse URL to extract credentials
  if (oldType === 'm3u' && newType === 'xtream' && url && !host) {
    try {
      // Try to extract host and credentials from URL
      const urlObj = new URL(url);
      host = `${urlObj.protocol}//${urlObj.hostname}${urlObj.port ? ':' + urlObj.port : ''}`;
      user = urlObj.searchParams.get('username') || urlObj.searchParams.get('user') || '';
      pass = urlObj.searchParams.get('password') || urlObj.searchParams.get('pass') || '';
    } catch(e) {
      // If URL parsing fails, just use the URL as is
      host = url;
    }
  }
  
  if (newType === 'm3u') {
    fieldsDiv.innerHTML = `
      <div class="modal-form-group">
        <label class="modal-label">URL M3U</label>
        <input class="modal-input" type="text" id="edit-modal-url" placeholder="http://..." value="${url}">
      </div>
    `;
  } else {
    fieldsDiv.innerHTML = `
      <div class="modal-form-group">
        <label class="modal-label">Serveur / Host URL</label>
        <input class="modal-input" type="text" id="edit-modal-host" placeholder="http://server.com:8080" value="${host}">
      </div>
      <div class="modal-form-group">
        <label class="modal-label">Nom d'utilisateur</label>
        <input class="modal-input" type="text" id="edit-modal-user" placeholder="username" value="${user}">
      </div>
      <div class="modal-form-group">
        <label class="modal-label">Mot de passe</label>
        <input class="modal-input" type="password" id="edit-modal-pass" placeholder="password" value="${pass}">
      </div>
    `;
  }
}

function closeEditModal() {
  const modal = document.getElementById('edit-modal');
  modal.classList.add('hidden');
  _editingPlaylistIndex = -1;
}

function saveEditedPlaylist() {
  if (_editingPlaylistIndex < 0) return;
  
  const pl = playlists[_editingPlaylistIndex];
  const nameInput = document.getElementById('edit-modal-name');
  const typeSelect = document.getElementById('edit-modal-type');
  const type = typeSelect?.value || pl.type;
  
  // Validate name
  if (!nameInput.value.trim()) {
    alert('Veuillez entrer un nom de playlist.');
    return;
  }
  
  pl.name = nameInput.value.trim();
  pl.type = type;
  
  if (type === 'm3u') {
    const urlInput = document.getElementById('edit-modal-url');
    const url = urlInput?.value?.trim();
    if (!url) {
      alert('Veuillez entrer une URL M3U valide.');
      return;
    }
    pl.url = url;
    delete pl.host;
    delete pl.user;
    delete pl.pass;
  } else {
    const hostInput = document.getElementById('edit-modal-host');
    const userInput = document.getElementById('edit-modal-user');
    const passInput = document.getElementById('edit-modal-pass');
    const host = hostInput?.value?.trim();
    
    if (!host) {
      alert('Veuillez entrer une URL serveur.');
      return;
    }
    
    pl.host = host;
    pl.user = userInput?.value?.trim() || '';
    pl.pass = passInput?.value?.trim() || '';
    delete pl.url;
  }
  
  savePL();
  renderPLPage();
  closeEditModal();
  log('✓ Playlist modifiée: ' + pl.name, 'ok');
}

// ── INIT ──
(function init(){
  renderPLSlider(); goPage('home');
  const bsIdx=playlists.findIndex(p=>p.id==='bs-sports');
  if(bsIdx>=0) selectPlaylist(bsIdx); else if(playlists.length) selectPlaylist(0);
  showScr('scr-idle');
})();
