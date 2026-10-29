import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, QrCode, X, Check } from 'lucide-react';

interface ScannerInputProps {
  id?: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  onScanComplete?: (scannedVal: string) => void;
  placeholder?: string;
  quickSamples?: Array<{ label: string; value: string }>;
  autoFocus?: boolean;
  helperText?: string;
}

export const ScannerInput: React.FC<ScannerInputProps> = ({
  id,
  label,
  value,
  onChange,
  onScanComplete,
  placeholder = 'Scan or type...',
  quickSamples = [],
  autoFocus = false,
}) => {
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [justScanned, setJustScanned] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onChangeRef = useRef(onChange);
  const onScanCompleteRef = useRef(onScanComplete);
  const readerElementId = useRef(
    `qr-reader-${Math.random().toString(36).substring(2, 9)}`
  );

  useEffect(() => {
    onChangeRef.current = onChange;
    onScanCompleteRef.current = onScanComplete;
  }, [onChange, onScanComplete]);

  const safeStopScanner = async (scanner: Html5Qrcode | null) => {
    if (!scanner) return;
    try {
      const state = typeof scanner.getState === 'function' ? scanner.getState() : 0;
      const isRunningOrPaused = scanner.isScanning || state === 2 || state === 3;
      if (isRunningOrPaused) {
        await scanner.stop().catch(() => {});
      }
    } catch {
      // Ignore synchronous throws from html5-qrcode when scanner is not running
    } finally {
      try {
        scanner.clear();
      } catch {
        // Ignore clear errors if DOM element was already unmounted
      }
    }
  };

  useEffect(() => {
    if (!isCameraOpen) {
      const currentScanner = scannerRef.current;
      scannerRef.current = null;
      if (currentScanner) {
        void safeStopScanner(currentScanner);
      }
      return;
    }

    let isCancelled = false;
    setCameraError(null);

    let html5QrCode: Html5Qrcode | null = null;
    try {
      html5QrCode = new Html5Qrcode(readerElementId.current);
      scannerRef.current = html5QrCode;
    } catch (err: any) {
      setCameraError(
        err?.message || 'Camera unavailable in this frame. Select a sample barcode below.'
      );
      return;
    }

    html5QrCode
      .start(
        { facingMode: 'environment' },
        {
          fps: 15,
          qrbox: { width: 240, height: 180 },
        },
        (decodedText) => {
          if (isCancelled) return;
          const clean = decodedText.trim();
          onChangeRef.current(clean);
          if (onScanCompleteRef.current) {
            onScanCompleteRef.current(clean);
          }
          setJustScanned(true);
          setTimeout(() => setJustScanned(false), 1200);
          setIsCameraOpen(false);
        },
        () => {}
      )
      .then(() => {
        if (isCancelled && html5QrCode) {
          void safeStopScanner(html5QrCode);
        }
      })
      .catch((err) => {
        if (isCancelled) return;
        setCameraError(
          err?.message || 'Camera unavailable in this frame. Select a sample barcode below.'
        );
      });

    return () => {
      isCancelled = true;
      const currentScanner = scannerRef.current;
      scannerRef.current = null;
      if (currentScanner) {
        void safeStopScanner(currentScanner);
      }
    };
  }, [isCameraOpen]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = value.trim();
      if (trimmed && onScanComplete) {
        onScanComplete(trimmed);
        setJustScanned(true);
        setTimeout(() => setJustScanned(false), 1200);
      }
    }
  };

  const triggerSampleScan = (sampleVal: string) => {
    onChange(sampleVal);
    if (onScanComplete) {
      onScanComplete(sampleVal);
    }
    setJustScanned(true);
    setTimeout(() => setJustScanned(false), 1200);
  };

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-800 tracking-tight"
      >
        {label}
      </label>

      <div className="flex items-stretch gap-2">
        <div className="relative flex-1">
          <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id={id}
            type="text"
            value={value}
            autoFocus={autoFocus}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={`w-full pl-9 pr-20 py-2 text-sm font-mono bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
              justScanned
                ? 'border-emerald-600 ring-2 ring-emerald-500/20 bg-emerald-50/30'
                : 'border-slate-300 focus:border-slate-900 focus:ring-slate-900/10'
            }`}
          />
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                if (onScanComplete) onScanComplete('');
              }}
              aria-label={`Clear ${label}`}
              className="absolute right-14 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const trimmed = value.trim();
              if (trimmed && onScanComplete) {
                onScanComplete(trimmed);
                setJustScanned(true);
                setTimeout(() => setJustScanned(false), 1200);
              }
            }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {justScanned ? (
              <span className="flex items-center gap-1">
                <Check className="w-3 h-3" /> OK
              </span>
            ) : (
              'Lookup'
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsCameraOpen(true)}
          aria-label={`Open camera scanner for ${label}`}
          className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Camera className="w-4 h-4" />
          <span>Scan</span>
        </button>
      </div>

      {quickSamples.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {quickSamples.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => triggerSampleScan(s.value)}
              className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {isCameraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Barcode Scanner"
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Scan QR / Barcode
              </h3>
              <button
                type="button"
                onClick={() => setIsCameraOpen(false)}
                aria-label="Close scanner"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              id={readerElementId.current}
              className="w-full min-h-[200px] bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center text-xs text-slate-400"
            />

            {cameraError && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-2">
                <p className="font-medium">{cameraError}</p>
                {quickSamples.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {quickSamples.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => {
                          triggerSampleScan(s.value);
                          setIsCameraOpen(false);
                        }}
                        className="px-2.5 py-1 text-xs font-mono bg-white border border-amber-300 rounded text-slate-900 hover:bg-amber-100"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsCameraOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
