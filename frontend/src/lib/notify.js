// Order alerts: a short chime, a vibration, and a system notification when the tab is in the background.
// Browsers only allow sound after the first tap, so the audio is unlocked on the first interaction.
const SOUND_KEY = 'kc_sound';
let ctx = null;

function unlock() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no Web Audio */ }
}
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('keydown', unlock);

export const soundOn = () => {
  try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; }
};
export const setSound = (on) => {
  try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
};

// kind: 'new' (bright, repeated: new order), 'good' (rising: ready/accepted), 'info', 'bad' (falling)
const TUNES = {
  new: [[880, 0], [1175, 0.12], [1568, 0.24], [880, 0.6], [1175, 0.72], [1568, 0.84]],
  good: [[659, 0], [880, 0.12], [1319, 0.24]],
  info: [[784, 0], [1047, 0.14]],
  bad: [[523, 0], [392, 0.18]],
};

export function chime(kind = 'info') {
  if (!soundOn()) return;
  unlock();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  for (const [freq, at] of TUNES[kind] || TUNES.info) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + at);
    gain.gain.exponentialRampToValueAtTime(0.25, now + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.32);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + at);
    osc.stop(now + at + 0.35);
  }
}

/* ---------- System notifications ---------- */
let worker = null;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').then((reg) => { worker = reg; }, () => {});
}

export const notifySupported = () => 'Notification' in window;
export const notifyPermission = () => (notifySupported() ? Notification.permission : 'unsupported');
export async function askNotifyPermission() {
  if (!notifySupported()) return 'unsupported';
  return Notification.requestPermission();
}

function systemNotify(title, body, tag) {
  if (notifyPermission() !== 'granted') return;
  const options = { body, tag, icon: '/icon.svg', badge: '/icon.svg', renotify: true };
  // Phones need the service worker to show notifications; desktop browsers accept both.
  if (worker?.showNotification) worker.showNotification(title, options).catch(() => {});
  else { try { new Notification(title, options); } catch { /* not allowed here */ } }
}

// Sound + vibration always (when sound is on); a system notification when the app is not on screen.
export function alertUser({ title, body = '', kind = 'info', tag }) {
  chime(kind);
  navigator.vibrate?.(kind === 'new' ? [200, 100, 200] : 120);
  if (document.hidden) systemNotify(title, body, tag);
}
