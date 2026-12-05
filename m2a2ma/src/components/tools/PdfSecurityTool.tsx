import { ChangeEvent, useRef, useState } from 'react';
import { Upload, Lock, Unlock, FilePlus2, AlertCircle } from 'lucide-react';
import { createSamplePdfBytes, formatPdfBytes } from '../../utils/pdfEngine';
import { protectPdfWithPassword, unlockPdfWithPassword } from '../../utils/pdfRender';
import { downloadBytes } from '../../utils/download';

export default function PdfSecurityTool() {
  const inputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'protect' | 'unlock'>('protect');
  const [docName, setDocName] = useState('');
  const [docBytes, setDocBytes] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Protect options
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);

  // Unlock options
  const [unlockPassword, setUnlockPassword] = useState('');

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ab = await file.arrayBuffer();
    setDocName(file.name);
    setDocBytes(new Uint8Array(ab));
    setStatusMsg('');
    setErrorMsg('');
    e.target.value = '';
  };

  const runProtect = async () => {
    if (!docBytes) return;
    if (!userPassword.trim()) {
      setErrorMsg('Enter a password to encrypt this PDF.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const out = await protectPdfWithPassword(
        docBytes,
        userPassword,
        ownerPassword,
        allowPrint,
        allowCopy
      );
      downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-protected.pdf`);
      setStatusMsg('Encrypted PDF downloaded with password protection.');
    } catch {
      setErrorMsg('Could not encrypt this PDF. Check if the source file is already password-locked.');
    } finally {
      setBusy(false);
    }
  };

  const runUnlock = async () => {
    if (!docBytes) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const out = await unlockPdfWithPassword(docBytes, unlockPassword);
      downloadBytes(out, `${docName.replace(/\.pdf$/i, '')}-unlocked.pdf`);
      setStatusMsg('Unlocked PDF copy downloaded without password restrictions.');
    } catch {
      setErrorMsg('Incorrect password or unsupported encryption algorithm.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('protect');
              setErrorMsg('');
              setStatusMsg('');
            }}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'protect'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Protect PDF (Add Password)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('unlock');
              setErrorMsg('');
              setStatusMsg('');
            }}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'unlock'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Unlock PDF (Remove Password)
          </button>
        </div>

        {statusMsg && (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {statusMsg}
          </span>
        )}
      </div>

      {/* File Loader */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Upload className="h-4 w-4" />
            <span>{docBytes ? 'Change PDF' : 'Select PDF File'}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const sample = await createSamplePdfBytes('Confidential Statement', 2);
              setDocName('confidential-statement.pdf');
              setDocBytes(sample);
              setErrorMsg('');
              setStatusMsg('');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Load Sample PDF</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleUpload}
            className="hidden"
          />
        </div>

        {docBytes && (
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {docName} · {formatPdfBytes(docBytes.byteLength)}
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!docBytes ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Select a PDF file locally to encrypt it with a password or export an unlocked copy.
          </p>
        </div>
      ) : tab === 'protect' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-w-xl">
          <div>
            <label htmlFor="prot-user-pw" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Open Password (Required to View PDF)
            </label>
            <input
              id="prot-user-pw"
              type="password"
              value={userPassword}
              onChange={(e) => setUserPassword(e.target.value)}
              placeholder="Enter strong document password"
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="prot-owner-pw" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Owner Permissions Password (Optional)
            </label>
            <input
              id="prot-owner-pw"
              type="password"
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              placeholder="Defaults to Open Password if blank"
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowPrint}
                onChange={(e) => setAllowPrint(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Allow Printing</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowCopy}
                onChange={(e) => setAllowCopy(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              <span>Allow Text/Image Copy</span>
            </label>
          </div>

          <button
            type="button"
            onClick={runProtect}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            <span>{busy ? 'Encrypting PDF...' : 'Encrypt & Download PDF'}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-w-xl">
          <div>
            <label htmlFor="unlock-pw" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Current PDF Password (leave blank if only permissions-locked)
            </label>
            <input
              id="unlock-pw"
              type="password"
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              placeholder="Enter PDF open password"
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="button"
            onClick={runUnlock}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Unlock className="h-4 w-4" />
            <span>{busy ? 'Unlocking PDF...' : 'Unlock & Download Copy'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
