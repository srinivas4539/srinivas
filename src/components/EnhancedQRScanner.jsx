import { useState, useEffect, useRef } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { useToast, Spinner, Modal } from './UI';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

export function EnhancedQRScanner() {
  const [mode, setMode] = useState('camera'); // 'camera' or 'manual'
  const [qrData, setQrData] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanHistory, setScanHistory] = useState([]);
  const [offlineMode, setOfflineMode] = useState(false);
  const [pendingScans, setPendingScans] = useState([]);
  const { show } = useToast();
  const qrScannerRef = useRef(null);
  const scannerInstanceRef = useRef(null);
  const lastScanRef = useRef({ value: '', ts: 0 });

  // Load offline data on mount
  useEffect(() => {
    const saved = localStorage.getItem('pendingQRScans');
    if (saved) {
      setPendingScans(JSON.parse(saved));
      setOfflineMode(true);
    }
  }, []);

  // Initialize camera scanner
  useEffect(() => {
    if (mode === 'camera' && qrScannerRef.current && !scannerInstanceRef.current) {
      try {
        const scanner = new Html5QrcodeScanner(
          'qr-reader',
          { fps: 10, qrbox: { width: 250, height: 250 } },
          false
        );

        scanner.render(
          (decodedText) => {
            setQrData(decodedText);
            handleScan(decodedText);
          },
          () => {} // ignore errors silently
        );

        scannerInstanceRef.current = scanner;
      } catch (error) {
        show('Camera not available', 'error');
        setMode('manual');
      }
    }

    return () => {
      if (scannerInstanceRef.current && mode === 'camera') {
        scannerInstanceRef.current.clear().catch(() => {});
        scannerInstanceRef.current = null;
      }
    };
  }, [mode]);

  const handleScan = async (data) => {
    if (!data.trim()) return;

    const now = Date.now();
    if (lastScanRef.current.value === data.trim() && now - lastScanRef.current.ts < 2500) {
      return;
    }
    lastScanRef.current = { value: data.trim(), ts: now };

    setBusy(true);
    try {
      if (offlineMode || !navigator.onLine) {
        // Store in offline queue
        setPendingScans((prev) => {
          const next = [...prev, { qrData: data.trim(), timestamp: Date.now(), status: 'pending' }];
          localStorage.setItem('pendingQRScans', JSON.stringify(next));
          return next;
        });
        show('✓ Scan saved offline. Will sync when online.', 'info');
        addToHistory(data, 'pending');
      } else {
        // Process immediately
        const markAttendance = httpsCallable(functions, 'markAttendanceScan');
        const res = await markAttendance({ qrData: data.trim() });
        show(res.data.message, 'success');
        addToHistory(data, 'success', res.data.xpAwarded);

        // Remove from pending if existed
        setPendingScans((prev) => {
          const next = prev.filter((s) => s.qrData !== data.trim());
          localStorage.setItem('pendingQRScans', JSON.stringify(next));
          return next;
        });
      }
      setQrData('');
    } catch (e) {
      show(e.message, 'error');
      addToHistory(data, 'failed', 0, e.message);
    }
    setBusy(false);
  };

  const addToHistory = (data, status, xp = 0, error = '') => {
    setScanHistory(prev => [{
      qrData: data,
      timestamp: new Date().toLocaleTimeString(),
      status,
      xp,
      error
    }, ...prev].slice(0, 50));
  };

  const syncPendingScans = async () => {
    if (pendingScans.length === 0) {
      show('No pending scans', 'info');
      return;
    }

    setBusy(true);
    let successCount = 0;

    for (const scan of pendingScans) {
      try {
        const markAttendance = httpsCallable(functions, 'markAttendanceScan');
        const res = await markAttendance({ qrData: scan.qrData });
        successCount++;
        addToHistory(scan.qrData, 'success', res.data.xpAwarded);
      } catch (e) {
        addToHistory(scan.qrData, 'failed', 0, e.message);
      }
    }

    const failed = pendingScans.length - successCount;
    show(`Synced: ${successCount} success, ${failed} failed`, 'info');
    setPendingScans([]);
    localStorage.setItem('pendingQRScans', JSON.stringify([]));
    setBusy(false);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="space-y-3">
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2">
          📷 Advanced QR Scanner
          {offlineMode && <span className="text-xs bg-orange-500/20 border border-orange-500/50 px-2 py-1 rounded text-orange-300">OFFLINE MODE</span>}
          {!navigator.onLine && <span className="text-xs bg-red-500/20 border border-red-500/50 px-2 py-1 rounded text-red-300">NO INTERNET</span>}
        </h1>
        <p className="text-slate-400 text-sm">Scan student QR codes to mark attendance and award XP</p>
      </div>

      {/* Mode Toggle */}
      <div className="flex gap-2 bg-white/5 p-2 rounded-lg border border-white/10">
        <button
          onClick={() => setMode('camera')}
          className={`flex-1 px-4 py-2 rounded transition-all ${mode === 'camera' ? 'bg-atc-violet text-white' : 'text-slate-400 hover:text-white'}`}
        >
          📷 Camera
        </button>
        <button
          onClick={() => setMode('manual')}
          className={`flex-1 px-4 py-2 rounded transition-all ${mode === 'manual' ? 'bg-atc-violet text-white' : 'text-slate-400 hover:text-white'}`}
        >
          ✍️ Manual
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Scanner Area */}
        <div className="lg:col-span-2 space-y-4">
          <div className="card p-4">
            {mode === 'camera' ? (
              <div id="qr-reader" ref={qrScannerRef} className="w-full rounded-lg overflow-hidden bg-black"></div>
            ) : (
              <div className="space-y-4">
                <input
                  className="form-input text-center font-mono text-sm tracking-wider"
                  value={qrData}
                  onChange={e => setQrData(e.target.value)}
                  placeholder="Paste or type QR data here..."
                  onKeyDown={e => e.key === 'Enter' && handleScan(qrData)}
                  autoFocus
                />
              </div>
            )}
          </div>

          {mode === 'manual' && (
            <button
              onClick={() => handleScan(qrData)}
              disabled={busy || !qrData.trim()}
              className="btn-primary w-full justify-center py-3"
            >
              {busy ? <Spinner size="sm" /> : '✓ Process Scan'}
            </button>
          )}

          {/* Offline Controls */}
          {(offlineMode || pendingScans.length > 0) && (
            <div className="bg-orange-500/10 border border-orange-500/30 p-4 rounded-lg space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm font-bold text-orange-300">
                  {pendingScans.length} pending scan{pendingScans.length !== 1 ? 's' : ''}
                </span>
                <button
                  onClick={syncPendingScans}
                  disabled={pendingScans.length === 0 || busy}
                  className="text-xs bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white px-3 py-1 rounded"
                >
                  {busy ? 'Syncing...' : 'Sync Now'}
                </button>
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={offlineMode}
                  onChange={e => setOfflineMode(e.target.checked)}
                  className="w-4 h-4"
                />
                <span className="text-slate-300">Force offline mode (save all locally)</span>
              </label>
            </div>
          )}
        </div>

        {/* Scan History */}
        <div className="card overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-atc-violet/20 to-purple-500/20 p-3 border-b border-white/10">
            <h3 className="text-sm font-bold text-white">📋 Scan History</h3>
          </div>
          <div className="flex-1 overflow-y-auto max-h-96 divide-y divide-white/5">
            {scanHistory.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-slate-500 text-xs text-center p-2">
                No scans yet
              </div>
            ) : (
              scanHistory.map((item, idx) => (
                <div key={idx} className={`p-3 text-xs space-y-1 ${
                  item.status === 'success' ? 'bg-violet-500/5' :
                  item.status === 'pending' ? 'bg-orange-500/5' :
                  'bg-red-500/5'
                }`}>
                  <div className="flex justify-between items-start gap-1">
                    <span className={`font-bold ${
                      item.status === 'success' ? 'text-violet-400' :
                      item.status === 'pending' ? 'text-orange-400' :
                      'text-red-400'
                    }`}>
                      {item.status === 'success' ? '✓' : item.status === 'pending' ? '⏳' : '✗'}
                    </span>
                    <span className="text-slate-400">{item.timestamp}</span>
                  </div>
                  <div className="font-mono text-slate-300 truncate text-[10px]">{item.qrData}</div>
                  {item.xp > 0 && <div className="text-violet-400 font-bold">+{item.xp} XP</div>}
                  {item.error && <div className="text-red-300 text-xs">{item.error}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Stats Footer */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gradient-to-br from-violet-500/20 to-violet-600/10 border border-violet-500/30 p-3 rounded text-center">
          <div className="text-2xl font-bold text-violet-400">{scanHistory.filter(s => s.status === 'success').length}</div>
          <div className="text-xs text-slate-400 mt-1">Success</div>
        </div>
        <div className="bg-gradient-to-br from-orange-500/20 to-orange-600/10 border border-orange-500/30 p-3 rounded text-center">
          <div className="text-2xl font-bold text-orange-400">{scanHistory.filter(s => s.status === 'pending').length}</div>
          <div className="text-xs text-slate-400 mt-1">Pending</div>
        </div>
        <div className="bg-gradient-to-br from-red-500/20 to-red-600/10 border border-red-500/30 p-3 rounded text-center">
          <div className="text-2xl font-bold text-red-400">{scanHistory.filter(s => s.status === 'failed').length}</div>
          <div className="text-xs text-slate-400 mt-1">Failed</div>
        </div>
      </div>
    </div>
  );
}

export default EnhancedQRScanner;

