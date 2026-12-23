'use strict';
let mode = 'clinic';
let engine = null;
let lastSummary = null;
const chat = document.getElementById('chat');
const input = document.getElementById('input');
const summaryEl = document.getElementById('summary');
const bizLine = document.getElementById('bizLine');

const QUICK = {
  clinic: [
    'Hi, my tooth has been hurting since yesterday and it hurts when I bite. I said goodbye to sleep last night.',
    'That is all',
    'How much will a filling cost exactly?',
    'My name is Sarah Johnson',
    '555-014-2288',
    'Yes, that is correct',
  ],
  home: [
    'Hi, our AC is not cooling and the house keeps getting warmer. We are in Austin.',
    'That is all',
    'How much will it cost exactly to fix?',
    'My name is Marcus Lee',
    '555-019-7731',
    'Yes, that is correct',
  ],
};
const BIZ = {
  clinic: 'BrightSmile Dental (sample dental clinic). Hours: Monday to Friday, 8am to 5pm.',
  home: 'RapidFlow HVAC and Plumbing (sample home services company). Hours: Monday to Saturday, 7am to 7pm.',
};

function bubble(who, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + who;
  const label = document.createElement('span');
  label.className = 'who';
  label.textContent = who === 'assistant' ? 'AI receptionist' : 'Caller';
  div.appendChild(label);
  div.appendChild(document.createTextNode(text));
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  if (who === 'assistant' && document.getElementById('speak').checked && window.speechSynthesis) {
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
}
function showSummary(summary) {
  if (!summary) return;
  lastSummary = summary;
  summaryEl.textContent = summary.text;
}
function renderQuick() {
  const box = document.getElementById('quick');
  box.innerHTML = '';
  QUICK[mode].forEach((line) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = line.length > 52 ? line.slice(0, 52) + '...' : line;
    b.title = line;
    b.onclick = () => { input.value = line; input.focus(); };
    box.appendChild(b);
  });
}
function start() {
  chat.innerHTML = '';
  bizLine.textContent = BIZ[mode];
  renderQuick();
  engine = new window.ReceptionistEngine.Receptionist({
    mode: mode,
    afterHours: document.getElementById('afterHours').checked,
  });
  bubble('assistant', engine.greeting());
  showSummary(engine.summary());
  input.focus();
}
function send(payload, callerText) {
  if (callerText) bubble('caller', callerText);
  if (!engine) start();
  const data = payload.silence ? engine.handleSilence() : engine.handle(payload.text || '');
  (data.replies || ['Something went wrong. Restart the call.']).forEach((r) => bubble('assistant', r));
  showSummary(data.summary || engine.summary());
}
document.getElementById('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  send({ text }, text);
});
document.getElementById('silence').onclick = () => send({ silence: true }, '(silence)');
document.getElementById('restart').onclick = start;
document.getElementById('afterHours').onchange = start;
function setMode(m) {
  mode = m;
  document.getElementById('modeClinic').classList.toggle('active', m === 'clinic');
  document.getElementById('modeHome').classList.toggle('active', m === 'home');
  start();
}
document.getElementById('modeClinic').onclick = () => setMode('clinic');
document.getElementById('modeHome').onclick = () => setMode('home');
document.getElementById('copy').onclick = async () => {
  if (lastSummary) await navigator.clipboard.writeText(lastSummary.text);
};
document.getElementById('download').onclick = () => {
  if (!lastSummary) return;
  const lines = lastSummary.transcript.map((t) => (t.who === 'assistant' ? 'AI receptionist: ' : 'Caller: ') + t.text);
  const blob = new Blob([lastSummary.text + '\n\nTRANSCRIPT\n' + lines.join('\n')], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'call-summary-' + mode + '.txt';
  a.click();
  URL.revokeObjectURL(a.href);
};
document.getElementById('mic').onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { bubble('assistant', 'Speech recognition is not available in this browser. Typing works the same for the demo.'); return; }
  const rec = new SR();
  rec.lang = 'en-US';
  rec.onresult = (e) => { input.value = e.results[0][0].transcript; input.focus(); };
  rec.start();
};
start();
