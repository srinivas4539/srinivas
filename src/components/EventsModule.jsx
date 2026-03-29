import { useState, useEffect, useRef } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { useAuth } from '../context/AuthContext';
import { useToast, Modal, Spinner, EmptyState, StatusPill } from './UI';
import { db, functions, storage } from '../firebase';
import { collection, query, where, getDocs, doc, onSnapshot, updateDoc, addDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';

async function getDeviceGeoPosition() {
    if (!navigator.geolocation) {
        throw new Error('Geolocation is not supported on this device.');
    }

    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                resolve({
                    latitude: Number(pos.coords.latitude),
                    longitude: Number(pos.coords.longitude),
                });
            },
            (err) => {
                reject(new Error(err?.message || 'Unable to get device location.'));
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0,
            }
        );
    });
}

// ─── 1. Student Events Page (Registration Flow) ────────────────
export function EventsBrowser() {
    const { user } = useAuth();
    const { show } = useToast();
    const [events, setEvents] = useState([]);
    const [myRegs, setMyRegs] = useState({});
    const [loading, setLoading] = useState(true);

    const [applyingEventId, setApplyingEventId] = useState('');

    useEffect(() => {
        if (!user) return;
        const q = query(collection(db, 'events'));
        const unsub = onSnapshot(q, async (snap) => {
            const evts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setEvents(evts);

            // Fetch user registrations
            const myR = {};
            for (const ev of evts) {
                const regSnap = await getDocs(query(collection(db, `events/${ev.id}/registrations`), where('uid', '==', user.uid)));
                if (!regSnap.empty) myR[ev.id] = regSnap.docs[0].data();
            }
            setMyRegs(myR);
            setLoading(false);
        });
        return () => unsub();
    }, [user]);

    const handleApply = (ev) => {
        quickApply(ev);
    };

    const quickApply = async (ev) => {
        setApplyingEventId(ev.id);
        try {
            const registerFn = httpsCallable(functions, 'registerForEvent');
            await registerFn({ eventId: ev.id });
            show('Application submitted and validated. Your event ticket is now active.', 'success');
        } catch (err) {
            show(err.message || 'Unable to apply for this event.', 'error');
        }
        setApplyingEventId('');
    };

    const submitReg = async () => {
        if (!txId && calculateFee(selectedEvent) > 0) {
            show('Please enter transaction ID', 'error'); return;
        }
        if (!paymentScr && calculateFee(selectedEvent) > 0) {
            show('Please provide payment screenshot URL', 'error'); return;
        }
        setSubmitting(true);
        try {
            if ((txId || '').trim()) {
                await addDoc(collection(db, 'claims'), {
                    type: 'payment_reference',
                    title: `Payment Reference: ${selectedEvent.title}`,
                    claimDescription: 'Transaction ID captured from event registration form for state audit tracking.',
                    transactionId: txId.trim().toUpperCase(),
                    rollNumber: profile?.rollNumber || null,
                    eventId: selectedEvent.id,
                    submittedBy: user.uid,
                    status: 'logged',
                    submittedAt: new Date(),
                    metaOnly: true,
                });
            }

            if (calculateFee(selectedEvent) > 0) {
                const validateProof = httpsCallable(functions, 'validatePaymentProof');
                const proofRes = await validateProof({
                    transactionId: txId,
                    expectedAmount: Number(calculateFee(selectedEvent)),
                    screenshotUrl: paymentScr,
                    screenshotText: paymentScrText,
                });

                setProofCheck(proofRes.data);
                if (!proofRes.data?.passed) {
                    show('AI validation failed. Check screenshot text/amount/time and try again.', 'error');
                    setSubmitting(false);
                    return;
                }
            }

            const registerFn = httpsCallable(functions, 'registerForEvent');
            await registerFn({
                eventId: selectedEvent.id,
                coinsToUse,
                transactionId: txId,
                paymentScreenshotUrl: paymentScr,
                paymentScreenshotText: paymentScrText,
                quotedAmount: calculateFee(selectedEvent),
            });
            show('Registration submitted successfully!', 'success');
            setSelectedEvent(null);
        } catch (err) {
            show(err.message, 'error');
        }
        setSubmitting(false);
    };

    if (loading) return <div className="flex justify-center p-10"><Spinner size="lg" /></div>;

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">📅 Upcoming Events</h1>
                <p className="text-slate-400 text-sm mt-1">Apply once to register your participation. Your personal QR ticket appears in My Events for venue verification.</p>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
                {events.map(ev => {
                    const reg = myRegs[ev.id];
                    const isRegistered = !!reg;
                    return (
                        <div key={ev.id} className="card-hover event-card relative overflow-hidden flex flex-col justify-between">
                            <div>
                                {ev.posterUrl && (
                                    <img src={ev.posterUrl} alt={`${ev.title} poster`} className="w-full h-40 object-cover rounded-xl mb-3 border border-white/10" />
                                )}
                                <div className="flex justify-between items-start mb-2">
                                    <h3 className="font-display font-bold text-lg text-white">{ev.title}</h3>
                                    {isRegistered ? <StatusPill status={reg.status} /> : (ev.registrationOpen ? <StatusPill status="approved" label="Open" /> : <span className="text-xs text-red-400 font-bold border border-red-500/20 px-2 py-1 rounded">Closed</span>)}
                                </div>
                                <div className="text-xs text-slate-400 space-y-1 mb-4">
                                    <p>📅 {ev.date} @ {ev.time}</p>
                                    <p>📍 {ev.venue} | Dept: {ev.department}</p>
                                    <p>🎫 Mode: Registration Validation</p>
                                    <p>⭐ Attendance Reward: +{Number(ev.attendanceRewardXp || 50)} XP</p>
                                </div>
                                <p className="event-description font-medium mb-2">{ev.description || ev.missionStatement || 'Join this event and get verified at the venue to earn XP.'}</p>
                            </div>

                            {!isRegistered && ev.registrationOpen && (
                                <button onClick={() => handleApply(ev)} disabled={applyingEventId === ev.id} className="btn-primary btn-apply w-full justify-center mt-2 py-2">
                                    {applyingEventId === ev.id ? <Spinner size="sm" /> : 'Apply / Register →'}
                                </button>
                            )}
                            {isRegistered && (
                                <p className="text-xs font-semibold text-violet-400 mt-3 text-center border border-violet-500/20 bg-violet-500/5 py-2 rounded">
                                    You have already registered.
                                </p>
                            )}
                        </div>
                    );
                })}
                {events.length === 0 && <EmptyState icon="📅" title="No events" message="Check back later!" />}
            </div>
        </div>
    );
}

// ─── 2. My Events & QR Code (Student View) ─────────────────────
export function MyEventsPage() {
    const { user } = useAuth();
    const [regs, setRegs] = useState([]);
    const [rotatingTokens, setRotatingTokens] = useState({});

    useEffect(() => {
        // Since we cannot easily query subcollections across all documents cleanly without a CollectionGroup index (which requires more setup), 
        // we'll fetch events and query /registrations/{uid} for each.
        const fetchEvents = async () => {
            const evSnap = await getDocs(collection(db, 'events'));
            const list = [];
            for (let d of evSnap.docs) {
                const rs = await getDocs(query(collection(db, `events/${d.id}/registrations`), where('uid', '==', user.uid)));
                if (!rs.empty) {
                    const scans = await getDocs(query(collection(db, `events/${d.id}/scans`), where('uid', '==', user.uid)));
                    list.push({ eventId: d.id, event: d.data(), reg: rs.docs[0].data(), verified: !scans.empty });
                }
            }
            setRegs(list);
        };
        fetchEvents();
    }, [user]);

    useEffect(() => {
        if (!regs.length) return;

        const approved = regs.filter((r) => r.reg?.status === 'approved');
        if (!approved.length) return;

        const fetchTokens = async () => {
            const getToken = httpsCallable(functions, 'getRotatingAttendanceToken');
            const next = {};
            await Promise.all(approved.map(async (item) => {
                try {
                    const res = await getToken({ eventId: item.eventId });
                    if (res?.data?.token) {
                        next[item.eventId] = res.data.token;
                    }
                } catch (_) {
                    // Leave fallback to legacy token for backward compatibility.
                }
            }));
            if (Object.keys(next).length) {
                setRotatingTokens((prev) => ({ ...prev, ...next }));
            }
        };

        fetchTokens();
        const timer = setInterval(fetchTokens, 25000);
        return () => clearInterval(timer);
    }, [regs]);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">My Events</h1>
                <p className="text-slate-400 text-sm mt-1">Your registered events and personal QR Codes for entry.</p>
            </div>
            {regs.length === 0 && <EmptyState icon="🎟️" title="No Events Yet" message="Go to Upcoming Events to register." />}

            <div className="grid lg:grid-cols-2 gap-4">
                {regs.map((item, i) => (
                    <div key={i} className="card flex flex-col md:flex-row items-center gap-6">
                        <div className="flex-1 space-y-2">
                            <h3 className="font-display text-xl font-bold text-white">{item.event.title}</h3>
                            <div className="text-xs text-slate-400">
                                📅 {item.event.date} @ {item.event.time} <br />📍 {item.event.venue}
                            </div>
                            <div className="mt-2"><StatusPill status={item.reg.status} /></div>
                            {item.verified && (
                                <div className="mt-2 inline-flex items-center gap-2 px-2 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
                                    ✅ Verified at Venue
                                </div>
                            )}
                            {item.reg.status === 'rejected' && item.reg.rejectionReason && (
                                <p className="text-xs text-red-400 block mt-1">Reason: {item.reg.rejectionReason}</p>
                            )}
                        </div>
                        {item.reg.status === 'approved' && item.reg.personalQrData ? (
                            <div className="bg-white p-3 rounded-xl shadow-[0_0_20px_rgba(255,255,255,0.2)] flex-shrink-0">
                                <img src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(rotatingTokens[item.eventId] || item.reg.personalQrData)}`} alt="Entry QR" className="w-[120px] h-[120px] rounded" />
                                <div className="text-center mt-2 text-[9px] font-mono text-black font-bold uppercase tracking-widest">Entry Pass</div>
                                <div className="text-center mt-1 text-[9px] font-mono text-black">Rotates every 30s</div>
                            </div>
                        ) : (
                            <div className="w-[120px] h-[120px] bg-white/5 rounded-xl border border-white/10 flex items-center justify-center flex-shrink-0 px-2 text-center text-xs text-slate-500 font-bold">
                                {item.reg.status === 'pending' ? 'QR Locked until Approved' : 'QR Unavailable'}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

// ─── 3. Student Self Check-in (Event Gate QR) ────────────────
export function StudentCheckInScanner() {
    const { show } = useToast();
    const [mode, setMode] = useState('camera');
    const [gateQrData, setGateQrData] = useState('');
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const scannerHostRef = useRef(null);
    const scannerInstanceRef = useRef(null);

    useEffect(() => {
        if (mode !== 'camera' || !scannerHostRef.current || scannerInstanceRef.current) return;

        try {
            const scanner = new Html5QrcodeScanner(
                'student-checkin-reader',
                { fps: 8, qrbox: { width: 240, height: 240 } },
                false
            );

            scanner.render(
                (decodedText) => {
                    if (busy) return;
                    setGateQrData(decodedText);
                    handleSelfCheckIn(decodedText);
                },
                () => {}
            );

            scannerInstanceRef.current = scanner;
        } catch (err) {
            show('Camera scanner unavailable on this device. Use Manual mode.', 'error');
            setMode('manual');
        }

        return () => {
            if (scannerInstanceRef.current) {
                scannerInstanceRef.current.clear().catch(() => {});
                scannerInstanceRef.current = null;
            }
        };
    }, [mode, busy]);

    const handleSelfCheckIn = async (raw) => {
        const qrData = String(raw || '').trim();
        if (!qrData || busy) return;

        setBusy(true);
        try {
            const coords = await getDeviceGeoPosition();
            const fn = httpsCallable(functions, 'studentCheckInWithGateToken');
            const res = await fn({ qrData, ...coords });
            setResult(res.data);
            show(res.data?.message || 'Attendance marked successfully.', 'success');
            setGateQrData('');
        } catch (err) {
            setResult(null);
            show(err.message || 'Check-in failed.', 'error');
        }
        setBusy(false);
    };

    return (
        <div className="max-w-3xl mx-auto space-y-5">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">🎯 Event Check-in</h1>
                <p className="text-slate-400 text-sm mt-1">Scan the live event gate QR shown by admin to mark attendance and claim XP.</p>
            </div>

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

            <div className="card space-y-4">
                {mode === 'camera' ? (
                    <div id="student-checkin-reader" ref={scannerHostRef} className="w-full rounded-lg overflow-hidden bg-black"></div>
                ) : (
                    <div className="space-y-3">
                        <input
                            className="form-input text-center font-mono text-xs tracking-wider"
                            value={gateQrData}
                            onChange={(e) => setGateQrData(e.target.value)}
                            placeholder="Paste event gate QR token (EVT:...)"
                            onKeyDown={(e) => e.key === 'Enter' && handleSelfCheckIn(gateQrData)}
                        />
                        <button onClick={() => handleSelfCheckIn(gateQrData)} disabled={busy || !gateQrData.trim()} className="btn-primary w-full justify-center">
                            {busy ? <Spinner size="sm" /> : 'Mark Attendance'}
                        </button>
                    </div>
                )}

                <div className="text-xs text-slate-400 bg-white/5 border border-white/10 rounded-xl p-3">
                    Use only the latest admin event QR. It rotates every 30 seconds for security.
                </div>

                {result && (
                    <div className="bg-violet-500/10 border border-violet-500/30 rounded-xl p-4 text-sm">
                        <p className="text-white font-bold">Attendance Confirmed</p>
                        <p className="text-slate-300 mt-1">{result.message}</p>
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── 3. Contributor Scanner Page ──────────────────────────────
export function QRScanner({ fullScreen = false }) {
    const [qrData, setQrData] = useState('');
    const [busy, setBusy] = useState(false);
    const [preview, setPreview] = useState(null);
    const [scanStatus, setScanStatus] = useState({ tone: 'neutral', message: '' });
    const [mode, setMode] = useState('camera');
    const scannerHostRef = useRef(null);
    const scannerInstanceRef = useRef(null);
    const { show } = useToast();

    useEffect(() => {
        if (mode !== 'camera' || !scannerHostRef.current || scannerInstanceRef.current) return;

        try {
            const scanner = new Html5QrcodeScanner(
                'admin-event-scanner',
                { fps: 10, qrbox: { width: 260, height: 260 } },
                false
            );

            scanner.render(
                (decodedText) => {
                    if (busy) return;
                    const normalized = String(decodedText || '').trim();
                    if (!normalized) return;
                    setQrData(normalized);
                },
                () => {}
            );

            scannerInstanceRef.current = scanner;
        } catch (_) {
            setMode('manual');
            show('Camera scanner is unavailable. Use Manual mode.', 'error');
        }

        return () => {
            if (scannerInstanceRef.current) {
                scannerInstanceRef.current.clear().catch(() => {});
                scannerInstanceRef.current = null;
            }
        };
    }, [mode, busy, show]);

    useEffect(() => {
        if (!qrData.trim() || mode !== 'camera' || busy) return;
        handlePreview();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [qrData, mode]);

    const handlePreview = async () => {
        if (!qrData.trim()) return;
        setBusy(true);
        try {
            const coords = await getDeviceGeoPosition();
            const previewScan = httpsCallable(functions, 'previewAttendanceScan');
            const res = await previewScan({ qrData: qrData.trim(), ...coords });
            setPreview(res.data);
            const isValid = Boolean(res.data?.canAllowEntry);
            setScanStatus({
                tone: isValid ? 'valid' : 'invalid',
                message: isValid ? 'VALID: Registration found for this event. Ready to allow entry.' : 'INVALID: Ticket cannot be accepted for entry.',
            });
            show(isValid ? 'Valid registration found.' : 'Registration check failed.', isValid ? 'success' : 'error');
        } catch (e) {
            setPreview(null);
            setScanStatus({ tone: 'invalid', message: 'NOT REGISTERED: This student is not eligible for entry for this event.' });
            show(e.message || 'Not Registered', 'error');
        }
        setBusy(false);
    }

    const handleAllowEntry = async () => {
        if (!preview?.canAllowEntry) return;
        setBusy(true);
        try {
            const coords = await getDeviceGeoPosition();
            const markAttendance = httpsCallable(functions, 'markAttendanceScan');
            const res = await markAttendance({ qrData: qrData.trim(), ...coords });
            show(res.data.message, 'success');
            setScanStatus({ tone: 'valid', message: 'ENTRY GRANTED: Attendance marked and XP awarded.' });
            setQrData('');
            setPreview(null);
        } catch (e) {
            setScanStatus({ tone: 'invalid', message: e.message || 'NOT REGISTERED: Entry denied.' });
            show(e.message, 'error');
        }
        setBusy(false);
    };

    return (
        <div className={`${fullScreen ? 'min-h-[calc(100vh-12rem)]' : ''} max-w-4xl mx-auto space-y-6`}>
            <div>
                <h1 className="font-display text-2xl font-bold text-white">📷 Core Member Scanner</h1>
                <p className="text-slate-400 text-sm mt-1">Dedicated verification scanner for venue entry. Valid registration grants entry and awards +50 XP.</p>
            </div>
            <div className={`card text-center border ${scanStatus.tone === 'valid' ? 'border-emerald-500/60 bg-emerald-500/5' : scanStatus.tone === 'invalid' ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'}`}>
                <div className="text-5xl mb-3">🎥</div>
                <h2 className="font-display font-bold text-lg mb-4">Registration QR Verification</h2>

                <div className="flex gap-2 bg-white/5 p-2 rounded-lg border border-white/10 mb-4">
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

                {mode === 'camera' ? (
                    <div id="admin-event-scanner" ref={scannerHostRef} className="w-full rounded-lg overflow-hidden bg-black" />
                ) : (
                    <>
                        <input
                            className="form-input text-center font-mono text-xs tracking-wider"
                            value={qrData}
                            onChange={e => setQrData(e.target.value)}
                            placeholder="Paste student ticket QR token"
                            onKeyDown={e => e.key === 'Enter' && handlePreview()}
                        />
                        <button onClick={handlePreview} disabled={busy} className="btn-secondary btn-scan w-full justify-center mt-4">
                            {busy ? <Spinner size="sm" /> : 'Verify Registration'}
                        </button>
                    </>
                )}

                {scanStatus.message && (
                    <div className={`mt-4 rounded-lg border px-3 py-2 text-xs font-bold uppercase tracking-wider ${scanStatus.tone === 'valid' ? 'border-emerald-400/40 text-emerald-300 bg-emerald-500/10' : 'border-red-400/40 text-red-300 bg-red-500/10'}`}>
                        {scanStatus.message}
                    </div>
                )}

                {preview && (
                    <div className="mt-4 text-left bg-white/5 border border-white/10 rounded-xl p-3 space-y-2">
                        <p className="text-xs text-slate-300"><strong className="text-white">Event:</strong> {preview.event?.title}</p>
                        <p className="text-xs text-slate-300"><strong className="text-white">Name:</strong> {preview.student?.name}</p>
                        <p className="text-xs text-slate-300"><strong className="text-white">Roll No:</strong> {preview.student?.rollNumber}</p>
                        <p className="text-xs text-slate-300"><strong className="text-white">Registration:</strong> {preview.canAllowEntry ? 'Valid' : 'Not Registered'}</p>
                        <p className="text-xs text-slate-300"><strong className="text-white">Attendance:</strong> {preview.alreadyPresent ? 'Already Marked' : 'Not Marked Yet'}</p>
                        <button onClick={handleAllowEntry} disabled={busy || !preview.canAllowEntry} className="btn-primary btn-scan w-full justify-center mt-2">
                            {busy ? <Spinner size="sm" /> : 'Allow Entry + Award +50 XP'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── 4. Admin Event Management ────────────────────────────────
export function AdminEventManager() {
    const { show } = useToast();
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedEventId, setSelectedEventId] = useState(null);
    const [registrations, setRegistrations] = useState([]);
    const [eventDetailsModal, setEventDetailsModal] = useState({ open: false, event: null }); // Event details viewer
    const [eventGate, setEventGate] = useState(null);
    const [issuingGate, setIssuingGate] = useState(false);

    // Create Event Form State
    const [isCreatingEvent, setIsCreatingEvent] = useState(false);
    const [uploadingPoster, setUploadingPoster] = useState(false);
    const [eventPosterFile, setEventPosterFile] = useState(null);
    const [newEvent, setNewEvent] = useState({
        title: '',
        description: '',
        date: '',
        time: '',
        venue: '',
        department: 'All',
        registrationFee: 0,
        maxCoinsDiscount: 0,
        xp: 50,
        attendanceMode: 'registration_validation',
        attendanceRewardXp: 50,
        attendanceQRUrl: '' // New: attendance QR for event check-in
    });

    useEffect(() => {
        const unsub = onSnapshot(collection(db, 'events'), (snap) => {
            setEvents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const fetchRegs = async (eId) => {
        setSelectedEventId(eId);
        const sn = await getDocs(collection(db, `events/${eId}/registrations`));
        setRegistrations(sn.docs.map(d => ({ id: d.id, ...d.data() })));
    };

    const toggleFlag = async (eId, field, curr) => {
        await updateDoc(doc(db, 'events', eId), { [field]: !curr });
    };

    const reviewReg = async (uid, action) => {
        try {
            const reviewFn = httpsCallable(functions, 'reviewRegistration');
            await reviewFn({ eventId: selectedEventId, targetUid: uid, action, reason: 'Manual review' });
            show(`Registration ${action}`, 'success');
            fetchRegs(selectedEventId); // refetch
        } catch (err) {
            show(err.message, 'error');
        }
    };

    const handleCreateEvent = async (e) => {
        e.preventDefault();
        try {
            let posterUrl = '';

            if (eventPosterFile) {
                setUploadingPoster(true);
                const cleanName = eventPosterFile.name.replace(/\s+/g, '_');
                const path = `event-posters/${Date.now()}_${cleanName}`;
                const posterRef = storageRef(storage, path);
                await uploadBytes(posterRef, eventPosterFile, { contentType: eventPosterFile.type || 'application/octet-stream' });
                posterUrl = await getDownloadURL(posterRef);
            }

            // Generate attendance QR if not provided
            const attendanceQR = newEvent.attendanceQRUrl || `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(newEvent.title + '-' + new Date().getTime())}`;
            
            await addDoc(collection(db, 'events'), {
                ...newEvent,
                posterUrl,
                registrationFee: 0,
                maxCoinsDiscount: 0,
                attendanceMode: 'registration_validation',
                attendanceRewardXp: 50,
                xp: 50,
                attendanceQRUrl: attendanceQR,
                registrationOpen: true,
                attendanceQRActive: false,
                scanCount: 0,
                createdAt: new Date(),
            });
            show('Event posted successfully. Members can now apply.', 'success');
            setIsCreatingEvent(false);
            setEventPosterFile(null);
            // Reset form
            setNewEvent({
                title: '', description: '', date: '', time: '', venue: '', department: 'All',
                registrationFee: 0, maxCoinsDiscount: 0, xp: 50,
                attendanceMode: 'registration_validation', attendanceRewardXp: 50,
                attendanceQRUrl: ''
            });
        } catch (err) {
            show(err.message, 'error');
        } finally {
            setUploadingPoster(false);
        }
    };

    const viewEventDetails = (event) => {
        setEventGate(null);
        setEventDetailsModal({ open: true, event });
    };

    const issueEventGate = async (eventId) => {
        if (!eventId) return;
        setIssuingGate(true);
        try {
            const fn = httpsCallable(functions, 'getEventGateToken');
            const res = await fn({ eventId });
            setEventGate(res.data);
            show('Live event gate QR generated.', 'success');
        } catch (err) {
            show(err.message || 'Failed to generate gate token.', 'error');
        } finally {
            setIssuingGate(false);
        }
    };

    if (loading) return <Spinner />;

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="font-display text-2xl font-bold text-white">⚙️ Event Management</h1>
                    <p className="text-slate-400 text-sm mt-1">Post events and verify registrations at the venue. Attendance reward is fixed at +50 XP.</p>
                </div>
                <button className="btn-primary py-2 text-sm" onClick={() => setIsCreatingEvent(true)}>Post Event</button>
            </div>

            <div className="card overflow-hidden">
                <table className="atc-table">
                    <thead><tr><th>Event Name</th><th>Date</th><th>XP</th><th>Reg Open</th><th>Scan Active</th><th>Scans</th><th>Actions</th></tr></thead>
                    <tbody>
                        {events.length === 0 && <tr><td colSpan={7} className="text-center text-slate-500 py-4">No events found. Click Add New Event above.</td></tr>}
                        {events.map(ev => (
                            <tr key={ev.id} className={selectedEventId === ev.id ? 'bg-white/5' : ''}>
                                <td className="font-bold text-white">{ev.title}</td>
                                <td className="text-slate-400 text-xs">{ev.date} {ev.time}</td>
                                <td className="text-slate-400">+{Number(ev.attendanceRewardXp || 50)}</td>
                                <td>
                                    <button onClick={() => toggleFlag(ev.id, 'registrationOpen', ev.registrationOpen)} className={`px-3 py-1 rounded text-xs font-bold ${ev.registrationOpen ? 'bg-violet-500/20 text-violet-400' : 'bg-red-500/20 text-red-400'}`}>{ev.registrationOpen ? 'OPEN' : 'CLOSED'}</button>
                                </td>
                                <td>
                                    <button onClick={() => toggleFlag(ev.id, 'attendanceQRActive', ev.attendanceQRActive)} className={`px-3 py-1 rounded text-xs font-bold ${ev.attendanceQRActive ? 'bg-purple-500/20 text-purple-400' : 'bg-slate-500/20 text-slate-400'}`}>{ev.attendanceQRActive ? 'ACTIVE' : 'INACTIVE'}</button>
                                </td>
                                <td className="font-mono text-atc-gold">{ev.scanCount || 0}</td>
                                <td className="flex gap-2">
                                    <button onClick={() => viewEventDetails(ev)} className="btn-secondary py-1 px-2 text-xs">Details →</button>
                                    <button onClick={() => fetchRegs(ev.id)} className="btn-secondary py-1 px-2 text-xs">Regs →</button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {selectedEventId && (
                <div className="card mt-6">
                    <h3 className="font-bold text-lg text-white mb-4">Registrations</h3>
                    <table className="atc-table">
                        <thead><tr><th>User ID</th><th>Tx ID</th><th>Fee Paid</th><th>Coins Used</th><th>Status</th><th>Review</th></tr></thead>
                        <tbody>
                            {registrations.length === 0 && <tr><td colSpan={6} className="text-center text-slate-500">No registrations yet</td></tr>}
                            {registrations.map(r => (
                                <tr key={r.id}>
                                    <td className="text-xs font-mono text-slate-400">{r.uid.substr(0, 8)}...</td>
                                    <td className="font-mono">{r.transactionId}</td>
                                    <td className="text-violet-400 font-bold">₹{r.finalFeePaid}</td>
                                    <td className="text-atc-gold font-bold">{r.coinsUsed}</td>
                                    <td><StatusPill status={r.status} /></td>
                                    <td>
                                        {r.status === 'pending' && (
                                            <div className="flex gap-2">
                                                <button onClick={() => reviewReg(r.uid, 'approved')} className="text-violet-400 hover:bg-violet-500/20 px-2 py-1 rounded text-xs">Approve</button>
                                                <button onClick={() => reviewReg(r.uid, 'rejected')} className="text-red-400 hover:bg-red-500/20 px-2 py-1 rounded text-xs">Reject</button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* 🔥 Event Creation Modal */}
            <Modal open={isCreatingEvent} onClose={() => setIsCreatingEvent(false)} title="Post New Event">
                <form onSubmit={handleCreateEvent} className="space-y-4 max-h-[70vh] overflow-y-auto px-1 pb-4 pr-3">
                    <div>
                        <label className="form-label">Event Title</label>
                        <input required className="form-input" value={newEvent.title} onChange={e => setNewEvent({ ...newEvent, title: e.target.value })} placeholder="e.g. A-HACKS Round 1 Sprint" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="form-label">Date</label>
                            <input required type="date" className="form-input" value={newEvent.date} onChange={e => setNewEvent({ ...newEvent, date: e.target.value })} />
                        </div>
                        <div>
                            <label className="form-label">Time</label>
                            <input required type="time" className="form-input" value={newEvent.time} onChange={e => setNewEvent({ ...newEvent, time: e.target.value })} />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="form-label">Venue</label>
                            <input required className="form-input" value={newEvent.venue} onChange={e => setNewEvent({ ...newEvent, venue: e.target.value })} placeholder="e.g. Lab 4" />
                        </div>
                        <div>
                            <label className="form-label">Department</label>
                            <input className="form-input" value={newEvent.department} onChange={e => setNewEvent({ ...newEvent, department: e.target.value })} />
                        </div>
                    </div>
                    <div>
                        <label className="form-label">Detailed Description</label>
                        <textarea required className="form-input min-h-28" value={newEvent.description} onChange={e => setNewEvent({ ...newEvent, description: e.target.value })} placeholder="Explain agenda, goals, judging criteria, and venue instructions." />
                    </div>
                    <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                        <h4 className="text-xs font-bold text-atc-gold mb-3 uppercase tracking-widest">Poster & Attendance Policy</h4>
                        <div className="space-y-3">
                            <div>
                                <label className="form-label">Event Poster Image</label>
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="form-input"
                                    onChange={(e) => setEventPosterFile(e.target.files?.[0] || null)}
                                />
                                {eventPosterFile && <p className="text-[10px] text-cyan-300 mt-1">Selected: {eventPosterFile.name}</p>}
                            </div>
                            <div>
                                <label className="form-label">XP Reward (Fixed)</label>
                                <input type="text" className="form-input" value="50 XP (standard attendance reward)" disabled />
                            </div>
                        </div>
                    </div>

                    <button type="submit" disabled={uploadingPoster} className="btn-primary w-full mt-6 py-4 justify-center">
                        {uploadingPoster ? 'Uploading poster...' : 'Post Event'}
                    </button>
                </form>
            </Modal>

            {/* Event Details Modal */}
            {eventDetailsModal.open && eventDetailsModal.event && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                    <div className="bg-[#0b0f19] border border-white/10 rounded-2xl p-6 max-w-2xl w-full mx-auto shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-start mb-6">
                            <div>
                                <h3 className="font-display font-bold text-2xl text-white">{eventDetailsModal.event.title}</h3>
                                <p className="text-sm text-slate-400 mt-1">{eventDetailsModal.event.date} @ {eventDetailsModal.event.time}</p>
                            </div>
                            <button onClick={() => setEventDetailsModal({ ...eventDetailsModal, open: false })} className="text-slate-500 hover:text-white text-2xl">✕</button>
                        </div>

                        <div className="space-y-4">
                            {/* Attendance QR Code */}
                            <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl text-center">
                                <h4 className="text-xs font-bold text-purple-400 uppercase tracking-widest mb-3">Attendance Check-in QR</h4>
                                {eventGate?.token ? (
                                    <img src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(eventGate.token)}`} alt="Live Attendance Gate QR" className="mx-auto w-40 h-40 rounded-lg bg-white p-2" />
                                ) : (
                                    <div className="mx-auto w-40 h-40 rounded-lg border border-white/10 bg-white/5 flex items-center justify-center text-xs text-slate-400 px-4">
                                        Generate live gate QR
                                    </div>
                                )}
                                <div className="mt-3 flex justify-center">
                                    <button onClick={() => issueEventGate(eventDetailsModal.event.id)} disabled={issuingGate} className="btn-secondary text-xs py-2 px-3">
                                        {issuingGate ? 'Generating...' : 'Generate 30s Live Gate QR'}
                                    </button>
                                </div>
                                <p className="text-[10px] text-slate-500 mt-2">Students scan this gate token from their Event Check-in tab. Valid registration yields green verification on scanner.</p>
                            </div>

                            {/* Payment QR Code */}
                            {eventDetailsModal.event.registrationFee > 0 && (
                                <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl text-center">
                                    <h4 className="text-xs font-bold text-atc-gold uppercase tracking-widest mb-3">Payment QR (₹{eventDetailsModal.event.registrationFee})</h4>
                                    <img src={eventDetailsModal.event.paymentQRUrl} alt="Payment QR" className="mx-auto w-40 h-40 rounded-lg" />
                                </div>
                            )}

                            {eventDetailsModal.event.eventDocUrl && (
                                <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl text-center">
                                    <h4 className="text-xs font-bold text-cyan-300 uppercase tracking-widest mb-3">Event Document</h4>
                                    <a href={eventDetailsModal.event.eventDocUrl} target="_blank" rel="noreferrer" className="text-sm text-cyan-300 underline">
                                        Open {eventDetailsModal.event.eventDocName || 'Word Document'}
                                    </a>
                                </div>
                            )}

                            {/* Event Details */}
                            <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl space-y-3">
                                <div>
                                    <label className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Description</label>
                                    <p className="text-sm text-slate-300">{eventDetailsModal.event.description}</p>
                                </div>
                                {eventDetailsModal.event.aboutEvent && (
                                    <div>
                                        <label className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">About Event</label>
                                        <p className="text-sm text-slate-300">{eventDetailsModal.event.aboutEvent}</p>
                                    </div>
                                )}
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Mission</label>
                                        <p className="text-sm text-slate-300">{eventDetailsModal.event.missionStatement}</p>
                                    </div>
                                    <div>
                                        <label className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Vision</label>
                                        <p className="text-sm text-slate-300">{eventDetailsModal.event.visionStatement}</p>
                                    </div>
                                </div>
                            </div>

                            {/* Resource Person */}
                            {eventDetailsModal.event.resourcePersons?.[0] && (
                                <div className="bg-atc-violet/10 border border-atc-violet/30 p-4 rounded-xl">
                                    <h4 className="text-xs font-bold text-atc-violet uppercase tracking-widest mb-2">Resource Person</h4>
                                    <p className="font-bold text-white">{eventDetailsModal.event.resourcePersons[0].name}</p>
                                    <p className="text-sm text-slate-400">{eventDetailsModal.event.resourcePersons[0].designation}</p>
                                </div>
                            )}

                            {/* Event Info */}
                            <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl grid grid-cols-3 gap-3">
                                <div>
                                    <label className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Venue</label>
                                    <p className="text-white font-bold">{eventDetailsModal.event.venue}</p>
                                </div>
                                <div>
                                    <label className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Department</label>
                                    <p className="text-white font-bold">{eventDetailsModal.event.department}</p>
                                </div>
                                <div>
                                    <label className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">XP Reward</label>
                                    <p className="text-purple-400 font-bold">{eventDetailsModal.event.xp}</p>
                                </div>
                            </div>

                            <button onClick={() => setEventDetailsModal({ ...eventDetailsModal, open: false })} className="btn-secondary w-full justify-center mt-4">
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

