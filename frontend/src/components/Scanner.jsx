import { useEffect, useRef, useState } from 'react';

// Camera barcode reader. The library is downloaded only when the scanner is opened.
export default function Scanner({ onCode }) {
  const [error, setError] = useState('');
  const handler = useRef(onCode);
  handler.current = onCode;

  useEffect(() => {
    let scanner;
    let stopped = false;
    const started = import('html5-qrcode').then(async ({ Html5Qrcode, Html5QrcodeSupportedFormats: F }) => {
      if (stopped) return;
      scanner = new Html5Qrcode('kc-scanner', { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128], verbose: false });
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 140 } },
        (text) => {
          if (stopped || !/^\d{6,14}$/.test(text)) return;
          stopped = true;
          navigator.vibrate?.(80);
          handler.current(text);
        },
      );
    }).catch(() => setError('Camera is not available. Allow camera access (needs HTTPS or localhost), or type the number.'));
    return () => {
      stopped = true;
      started.then(() => scanner?.isScanning && scanner.stop()).catch(() => {});
    };
  }, []);

  return (
    <div>
      <div id="kc-scanner" className="overflow-hidden rounded-2xl bg-stone-900" />
      {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
    </div>
  );
}
