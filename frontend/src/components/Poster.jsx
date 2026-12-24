import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, QrCode } from 'lucide-react';
import { SectionTitle } from './ui.jsx';
import { api } from '../lib/api.js';

// Draws the counter/shutter poster on a canvas so it can be downloaded or printed as one image.
async function drawPoster(shop) {
  const { publicUrl } = await api('/config');
  const link = `${publicUrl}/s/${shop.slug}`;
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 1414; // A4 shape
  const c = canvas.getContext('2d');
  const line = (text, y, size, color, weight = 800) => {
    c.font = `${weight} ${size}px system-ui, "Noto Sans", "Noto Sans Devanagari", sans-serif`;
    c.fillStyle = color;
    c.textAlign = 'center';
    c.fillText(text, 500, y, 920);
  };
  c.fillStyle = '#1c7f37';
  c.fillRect(0, 0, 1000, 1414);
  line('Now available online!', 130, 76, '#fbd24c');
  line('अब ऑनलाइन ऑर्डर करें', 220, 56, '#ffffff');
  line(shop.name, 330, 64, '#ffffff');
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(170, 390, 660, 660, 40);
  c.fill();
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, link, { width: 600, margin: 1, errorCorrectionLevel: 'M' });
  c.drawImage(qr, 200, 420, 600, 600);
  line('Scan • Order • Pick up', 1150, 58, '#fbd24c');
  line('लाइन में लगने की ज़रूरत नहीं', 1240, 46, '#ffffff', 600);
  line(link, 1350, 30, '#d6f0dc', 500);
  return { image: canvas.toDataURL('image/png'), link };
}

export default function Poster({ shop }) {
  const [poster, setPoster] = useState(null);
  useEffect(() => { drawPoster(shop).then(setPoster); }, [shop]);
  if (!poster) return null;
  return (
    <div className="card animate-fade-up space-y-4 p-5">
      <div className="no-print"><SectionTitle icon={QrCode}>Your shop QR poster</SectionTitle></div>
      <img src={poster.image} alt={`QR code poster for ${shop.name}`} className="poster mx-auto w-full max-w-xs rounded-2xl shadow-xl ring-4 ring-surface" />
      <div className="no-print grid grid-cols-2 gap-2">
        <a className="btn" href={poster.image} download={`${shop.slug}-qr.png`}><Download size={18} />Download</a>
        <button type="button" className="btn-soft" onClick={() => window.print()}><Printer size={18} />Print</button>
      </div>
      <p className="no-print text-xs break-all text-stone-500">{poster.link}</p>
    </div>
  );
}
