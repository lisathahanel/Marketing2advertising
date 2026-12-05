import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';
import { encodeCode128B } from '../../utils/code128';

type CodeMode = 'url' | 'whatsapp' | 'wifi' | 'text' | 'barcode';

export default function QrBarcodeTool() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<CodeMode>('url');
  const [urlVal, setUrlVal] = useState('https://marketing2advertising.com');
  const [waPhone, setWaPhone] = useState('256700123456');
  const [waMsg, setWaMsg] = useState('Hello! I found your contact via QR code.');
  const [wifiSsid, setWifiSsid] = useState('M2A_Office_5G');
  const [wifiPass, setWifiPass] = useState('SecurePass2026');
  const [wifiAuth, setWifiAuth] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [plainText, setPlainText] = useState('marketing2advertising Daily Hub');
  const [barcodeVal, setBarcodeVal] = useState('SKU-2026-8841');

  const [fgColor, setFgColor] = useState('#0f172a');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [qrSize, setQrSize] = useState<number>(512);
  const [eccLevel, setEccLevel] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [caption, setCaption] = useState('');

  const payload = useMemo(() => {
    switch (mode) {
      case 'url':
        return urlVal.trim() || 'https://marketing2advertising.com';
      case 'whatsapp': {
        const cleanPhone = waPhone.replace(/[^0-9]/g, '');
        return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMsg)}`;
      }
      case 'wifi':
        return `WIFI:T:${wifiAuth};S:${wifiSsid};P:${wifiAuth === 'nopass' ? '' : wifiPass};;`;
      case 'text':
        return plainText || 'marketing2advertising';
      case 'barcode':
        return barcodeVal || 'SKU-2026-8841';
    }
  }, [mode, urlVal, waPhone, waMsg, wifiSsid, wifiPass, wifiAuth, plainText, barcodeVal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (mode === 'barcode') {
      const bits = encodeCode128B(payload);
      const moduleW = 3;
      const quietZone = 24;
      const barHeight = 130;
      const textArea = 38;
      const totalW = bits.length * moduleW + quietZone * 2;
      const totalH = barHeight + textArea + 24;

      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, totalW, totalH);
      ctx.fillStyle = fgColor;

      for (let i = 0; i < bits.length; i++) {
        if (bits[i] === '1') {
          ctx.fillRect(quietZone + i * moduleW, 16, moduleW, barHeight);
        }
      }

      ctx.font = '600 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(caption.trim() || payload, totalW / 2, barHeight + 44);
      return;
    }

    const extraH = caption.trim() ? 42 : 0;
    const tempCanvas = document.createElement('canvas');
    QRCode.toCanvas(
      tempCanvas,
      payload,
      {
        width: qrSize,
        margin: 2,
        errorCorrectionLevel: eccLevel,
        color: {
          dark: fgColor,
          light: bgColor,
        },
      },
      (err) => {
        if (err) return;
        canvas.width = qrSize;
        canvas.height = qrSize + extraH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(tempCanvas, 0, 0);
        if (caption.trim()) {
          ctx.fillStyle = fgColor;
          ctx.font = `600 ${Math.round(qrSize * 0.042)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(caption.trim(), qrSize / 2, qrSize + extraH - 14);
        }
      }
    );
  }, [mode, payload, fgColor, bgColor, qrSize, eccLevel, caption]);

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = mode === 'barcode' ? `barcode-${payload}.png` : `qr-code-${mode}.png`;
    a.click();
  };

  const downloadSvg = async () => {
    if (mode === 'barcode') return;
    const svgStr = await QRCode.toString(payload, {
      type: 'svg',
      margin: 2,
      errorCorrectionLevel: eccLevel,
      color: { dark: fgColor, light: bgColor },
    });
    const blob = new Blob([svgStr], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qr-code-${mode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 w-fit">
        {[
          { id: 'url' as const, label: 'Website URL' },
          { id: 'whatsapp' as const, label: 'WhatsApp Link' },
          { id: 'wifi' as const, label: 'Wi-Fi Login' },
          { id: 'text' as const, label: 'Plain Text' },
          { id: 'barcode' as const, label: 'Code 128 Barcode' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setMode(item.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === item.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          {mode === 'url' && (
            <div>
              <label htmlFor="qr-url" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Destination Website URL
              </label>
              <input
                id="qr-url"
                type="url"
                value={urlVal}
                onChange={(e) => setUrlVal(e.target.value)}
                placeholder="https://example.com"
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}

          {mode === 'whatsapp' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="wa-phone" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  WhatsApp Phone Number (with Country Code, no +)
                </label>
                <input
                  id="wa-phone"
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="wa-msg" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Pre-Filled Message
                </label>
                <textarea
                  id="wa-msg"
                  rows={2}
                  value={waMsg}
                  onChange={(e) => setWaMsg(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {mode === 'wifi' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="wifi-ssid" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Network Name (SSID)
                </label>
                <input
                  id="wifi-ssid"
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="wifi-pass" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Password
                </label>
                <input
                  id="wifi-pass"
                  type="text"
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
                  disabled={wifiAuth === 'nopass'}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white disabled:opacity-50"
                />
              </div>
              <div>
                <label htmlFor="wifi-auth" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Security
                </label>
                <select
                  id="wifi-auth"
                  value={wifiAuth}
                  onChange={(e) => setWifiAuth(e.target.value as typeof wifiAuth)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="WPA">WPA / WPA2</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open (No Password)</option>
                </select>
              </div>
            </div>
          )}

          {mode === 'text' && (
            <div>
              <label htmlFor="qr-text" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Text or Contact Note
              </label>
              <textarea
                id="qr-text"
                rows={3}
                value={plainText}
                onChange={(e) => setPlainText(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}

          {mode === 'barcode' && (
            <div>
              <label htmlFor="bc-val" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                SKU / Product Code (ASCII Code 128B)
              </label>
              <input
                id="bc-val"
                type="text"
                value={barcodeVal}
                onChange={(e) => setBarcodeVal(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}

          {/* Styling & Export Controls */}
          <div className="grid grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4 sm:grid-cols-4">
            <div>
              <label htmlFor="qr-fg" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Foreground
              </label>
              <input
                id="qr-fg"
                type="color"
                value={fgColor}
                onChange={(e) => setFgColor(e.target.value)}
                className="mt-1.5 h-9 w-full cursor-pointer rounded border border-slate-200 dark:border-slate-700 bg-transparent p-0.5"
              />
            </div>
            <div>
              <label htmlFor="qr-bg" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Background
              </label>
              <input
                id="qr-bg"
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="mt-1.5 h-9 w-full cursor-pointer rounded border border-slate-200 dark:border-slate-700 bg-transparent p-0.5"
              />
            </div>
            {mode !== 'barcode' && (
              <>
                <div>
                  <label htmlFor="qr-res" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    PNG Resolution
                  </label>
                  <select
                    id="qr-res"
                    value={qrSize}
                    onChange={(e) => setQrSize(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                  >
                    <option value={256}>256 px</option>
                    <option value={512}>512 px</option>
                    <option value={1024}>1024 px</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="qr-ecc" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Error Correction
                  </label>
                  <select
                    id="qr-ecc"
                    value={eccLevel}
                    onChange={(e) => setEccLevel(e.target.value as typeof eccLevel)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="L">L (7%)</option>
                    <option value="M">M (15%)</option>
                    <option value="Q">Q (25%)</option>
                    <option value="H">H (30%)</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div>
            <label htmlFor="qr-caption" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Optional Bottom Label
            </label>
            <input
              id="qr-caption"
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="e.g., Scan to Connect Wi-Fi"
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Live Canvas Output */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col items-center justify-between space-y-5">
          <div className="flex w-full items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-950 p-4 min-h-[260px]">
            <canvas
              ref={canvasRef}
              data-testid="qr-barcode-canvas"
              className="max-h-64 max-w-full rounded shadow-sm"
            />
          </div>

          <div className="flex w-full flex-col gap-2">
            <button
              type="button"
              onClick={downloadPng}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Download High-Res PNG</span>
            </button>
            {mode !== 'barcode' && (
              <button
                type="button"
                onClick={downloadSvg}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span>Download Vector SVG</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
