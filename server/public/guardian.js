// Guardian page logic. Polls /g/<token>/data every 5 s.
const base = location.pathname.replace(/\/$/, '');
const code = new URLSearchParams(location.search).get('c');
const fmt = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = (id) => document.getElementById(id);

const map = L.map('map').setView([26.1878, 91.6916], 14);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
const line = L.polyline([], { color: '#a0337a', weight: 4 }).addTo(map);
let marker = null;
let centred = false;
let audioCount = -1;
const KIND = { walk: 'On a walk', suspicion: 'Felt uneasy', panic: 'EMERGENCY', medical: 'MEDICAL EMERGENCY' };

function header(d) {
  document.title = d.name + ' – SafeWalk';
  $('title').textContent = d.name + (d.status === 'active' ? ' may need you' : '');
  const parts = [(KIND[d.kind] || d.kind) + (d.destination ? ' → ' + d.destination : '')];
  if (d.lastHeartbeatAt) parts.push('last update ' + fmt(d.lastHeartbeatAt));
  if (d.battery != null) parts.push('battery ' + d.battery + '%');
  if (d.lostContact) parts.push('CONTACT LOST');
  $('sub').textContent = parts.join(' · ');
  $('state').textContent = d.status === 'active' ? 'Live' : 'Ended';
  $('state').className = 'pill ' + (d.status === 'active' ? 'active' : 'ended');
  $('zone').hidden = !d.inSafeZone;
}

function drawMap(d) {
  const pts = d.trail.map((p) => [p.lat, p.lng]);
  line.setLatLngs(pts);
  if (!pts.length) return;
  const last = pts[pts.length - 1];
  if (!marker) marker = L.circleMarker(last, { radius: 10, color: '#fff', weight: 3, fillColor: '#ff5a6e', fillOpacity: 1 }).addTo(map);
  marker.setLatLng(last);
  if (!centred) { map.setView(last, 16); centred = true; }
}

function events(d) {
  const ev = [
    ...d.alerts.map((a) => ({ at: a.at, html: '<b>Alert:</b> ' + esc(a.message) })),
    ...d.agent.map((a) => ({ at: a.at, html: (a.kind === 'agent' ? '🤖 <b>Agent:</b> ' : '') + esc(a.text) })),
    ...d.acks.map((a) => ({ at: a.at, html: '✅ <b>' + esc(a.name) + '</b> is on it' })),
  ].sort((a, b) => b.at - a.at);
  $('events').innerHTML = ev.map((e) => '<div class="item"><span class="t">' + fmt(e.at) + '</span>' + e.html + '</div>').join('')
    || '<div class="sub">No alerts yet.</div>';
}

function extras(d) {
  if (d.medicalCard) {
    $('medCard').hidden = false;
    $('med').innerHTML = Object.entries(d.medicalCard).filter(([, v]) => v)
      .map(([k, v]) => '<div class="item"><b>' + esc(k) + ':</b> ' + esc(v) + '</div>').join('');
  }
  // Safety rule 4: the AI summary is always labelled and links to the original audio.
  if (d.summary) {
    $('sumCard').hidden = false;
    $('sumLabel').textContent = d.summary.label;
    $('sum').textContent = d.summary.text;
    $('sumAudio').href = d.summary.audioUrl || '#audioCard';
  }
  const transcribed = d.audio.filter((a) => a.transcript).length;
  if (d.audio.length * 1000 + transcribed !== audioCount) {
    audioCount = d.audio.length * 1000 + transcribed;
    $('audioCard').hidden = !d.audio.length;
    $('audio').innerHTML = d.audio.map((a) => '<div class="item"><span class="t">' + fmt(a.startedAt) + '</span>'
      + esc(a.transcript || '(transcribing…)') + '<audio controls preload="none" src="' + a.url + '"></audio></div>').join('');
  }
}

async function load() {
  try {
    const r = await fetch(base + '/data');
    if (!r.ok) return;
    const d = await r.json();
    header(d); drawMap(d); events(d); extras(d);
  } catch (e) { /* offline: try again on the next tick */ }
}

$('ackBtn').onclick = async () => {
  const name = $('ackName').value.trim() || 'A contact';
  localStorage.setItem('swName', name);
  const r = await fetch(base + '/ack', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, contactCode: code || undefined }),
  });
  $('ackMsg').textContent = r.ok ? 'Thank you. Everyone has been told you are on it.' : 'Could not send, please try again.';
  load();
};
$('ackName').value = localStorage.getItem('swName') || '';
load();
setInterval(load, 5000);
