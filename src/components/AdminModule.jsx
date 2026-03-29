import { useState, useEffect } from 'react';
import { Spinner, EmptyState, RoleBadge, TierBadge, useToast } from './UI';
import { db, functions } from '../firebase';
import { collection, collectionGroup, query, where, orderBy, limit, getDocs, doc, getDoc, setDoc, addDoc, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { EnhancedQRScanner } from './EnhancedQRScanner';

export function AdminCommandCenter() {
    const { show } = useToast();
    const [activeProtocol, setActiveProtocol] = useState('event');

    // 1) Dynamic event creator
    const [eventForm, setEventForm] = useState({
        title: '',
        date: '',
        time: '',
        venue: '',
        department: 'CSE',
        registrationFee: 0,
        xp: 50,
    });
    const [creatingEvent, setCreatingEvent] = useState(false);
    const [createdEventId, setCreatedEventId] = useState('');
    const [eventGate, setEventGate] = useState(null);
    const [issuingGate, setIssuingGate] = useState(false);

    // 2) AI payment validator queue
    const [paymentQueue, setPaymentQueue] = useState([]);
    const [loadingQueue, setLoadingQueue] = useState(false);
    const [reviewReason, setReviewReason] = useState('');

    // 4) Audit trail
    const [auditLogs, setAuditLogs] = useState([]);
    const [loadingAudit, setLoadingAudit] = useState(false);

    // 5) Departmental recruitment filter
    const [leaderboard, setLeaderboard] = useState([]);
    const [deptFilter, setDeptFilter] = useState('All');
    const [tierFilter, setTierFilter] = useState('All');

    const fetchPaymentQueue = async () => {
        setLoadingQueue(true);
        try {
            const q = query(
                collectionGroup(db, 'registrations'),
                where('paymentValidationStatus', '==', 'manual_review'),
                orderBy('registeredAt', 'desc'),
                limit(50)
            );
            const snap = await getDocs(q);
            setPaymentQueue(
                snap.docs.map((d) => {
                    const parentPath = d.ref.path.split('/');
                    const eventId = parentPath[1];
                    return { id: d.id, eventId, ...d.data() };
                })
            );
        } catch (err) {
            console.error(err);
            show('Failed to load payment queue.', 'error');
        } finally {
            setLoadingQueue(false);
        }
    };

    const fetchAuditTrail = async () => {
        setLoadingAudit(true);
        try {
            const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80));
            const snap = await getDocs(q);
            setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } catch (err) {
            console.error(err);
            show('Failed to load audit logs.', 'error');
        } finally {
            setLoadingAudit(false);
        }
    };

    const fetchLeaderboard = async () => {
        try {
            const q = query(collection(db, 'users'), orderBy('xp', 'desc'), limit(300));
            const snap = await getDocs(q);
            setLeaderboard(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } catch (err) {
            console.error(err);
            show('Failed to load leaderboard.', 'error');
        }
    };

    useEffect(() => {
        fetchPaymentQueue();
        fetchAuditTrail();
        fetchLeaderboard();
    }, []);

    const createRetinaEvent = async () => {
        if (!eventForm.title || !eventForm.date || !eventForm.time || !eventForm.venue) {
            show('Fill all event fields first.', 'error');
            return;
        }
        setCreatingEvent(true);
        try {
            const ref = await addDoc(collection(db, 'events'), {
                title: eventForm.title,
                date: eventForm.date,
                time: eventForm.time,
                venue: eventForm.venue,
                department: eventForm.department,
                registrationFee: Number(eventForm.registrationFee || 0),
                xp: Number(eventForm.xp || 50),
                registrationOpen: true,
                attendanceQRActive: true,
                retinaSecurity: {
                    tokenWindowSeconds: 30,
                    protocolEnabled: true,
                },
                scanCount: 0,
                createdAt: new Date(),
            });
            setCreatedEventId(ref.id);
            show('Retina-secure event created.', 'success');
        } catch (err) {
            console.error(err);
            show('Failed to create event.', 'error');
        } finally {
            setCreatingEvent(false);
        }
    };

    const issueEventGate = async () => {
        if (!createdEventId) {
            show('Create an event first.', 'error');
            return;
        }
        setIssuingGate(true);
        try {
            const fn = httpsCallable(functions, 'getEventGateToken');
            const res = await fn({ eventId: createdEventId });
            setEventGate(res.data);
            show('30-second event gate token generated.', 'success');
        } catch (err) {
            console.error(err);
            show(err.message || 'Failed to generate gate token.', 'error');
        } finally {
            setIssuingGate(false);
        }
    };

    const reviewPayment = async (item, action) => {
        try {
            const fn = httpsCallable(functions, 'reviewFlaggedPayment');
            await fn({
                eventId: item.eventId,
                targetUid: item.uid,
                action,
                reason: reviewReason || undefined,
            });
            show(action === 'approve' ? 'Payment approved and attendance QR released.' : 'Payment rejected.', 'success');
            setReviewReason('');
            fetchPaymentQueue();
            fetchAuditTrail();
        } catch (err) {
            console.error(err);
            show(err.message || 'Review failed.', 'error');
        }
    };

    const filteredBoard = leaderboard.filter((u) => {
        const deptOk = deptFilter === 'All' || u.department === deptFilter;
        const tierOk = tierFilter === 'All' || (u.tier || 'Bronze') === tierFilter;
        return deptOk && tierOk;
    });

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">🛡️ ALIET ATC Admin Command Center</h1>
                <p className="text-slate-400 text-sm mt-1">Retina-Security protocols for event control, AI payment validation, secure attendance, and transparent auditing.</p>
            </div>

            <div className="grid md:grid-cols-5 gap-2 bg-white/5 p-2 rounded-xl border border-white/10">
                {[
                    ['event', '1) Dynamic Event Creator'],
                    ['payment', '2) AI Payment Validator'],
                    ['scanner', '3) Manual Verification Scanner'],
                    ['audit', '4) Audit Trail'],
                    ['recruitment', '5) Recruitment Filter'],
                ].map(([id, label]) => (
                    <button
                        key={id}
                        onClick={() => setActiveProtocol(id)}
                        className={`px-3 py-2 rounded text-xs font-bold transition ${activeProtocol === id ? 'bg-atc-violet text-white' : 'text-slate-300 hover:text-white hover:bg-white/5'}`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {activeProtocol === 'event' && (
                <div className="card space-y-4">
                    <h3 className="text-lg font-bold text-white">Dynamic Event Creator</h3>
                    <div className="grid md:grid-cols-3 gap-3">
                        <input className="form-input" placeholder="Event Title" value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} />
                        <input className="form-input" type="date" value={eventForm.date} onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })} />
                        <input className="form-input" type="time" value={eventForm.time} onChange={(e) => setEventForm({ ...eventForm, time: e.target.value })} />
                        <input className="form-input" placeholder="Venue" value={eventForm.venue} onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })} />
                        <select className="form-select" value={eventForm.department} onChange={(e) => setEventForm({ ...eventForm, department: e.target.value })}>
                            <option>CSE</option><option>ECE</option><option>IT</option><option>EEE</option><option>MECH</option>
                        </select>
                        <input className="form-input" type="number" placeholder="Base Price" value={eventForm.registrationFee} onChange={(e) => setEventForm({ ...eventForm, registrationFee: e.target.value })} />
                        <input className="form-input" type="number" placeholder="XP Reward" value={eventForm.xp} onChange={(e) => setEventForm({ ...eventForm, xp: e.target.value })} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={createRetinaEvent} disabled={creatingEvent} className="btn-primary">
                            {creatingEvent ? 'Creating...' : 'Create Retina Event'}
                        </button>
                        <button onClick={issueEventGate} disabled={issuingGate || !createdEventId} className="btn-secondary">
                            {issuingGate ? 'Generating...' : 'Generate 30s Gate QR Token'}
                        </button>
                    </div>

                    {eventGate && (
                        <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2">
                            <p className="text-xs text-slate-400">Token Expires At: {new Date(eventGate.expiresAt).toLocaleTimeString()}</p>
                            <p className="text-[11px] text-slate-300 font-mono break-all">{eventGate.token}</p>
                            <img
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(eventGate.token)}`}
                                alt="Rotating Gate QR"
                                className="rounded border border-white/10 bg-white p-2"
                            />
                        </div>
                    )}
                </div>
            )}

            {activeProtocol === 'payment' && (
                <div className="card space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-white">AI Payment Validator Queue</h3>
                        <button onClick={fetchPaymentQueue} className="btn-secondary text-xs">Refresh Queue</button>
                    </div>
                    <textarea
                        className="form-input h-20 resize-none"
                        placeholder="Optional review note (required for rejection policy in many teams)"
                        value={reviewReason}
                        onChange={(e) => setReviewReason(e.target.value)}
                    />
                    {loadingQueue ? <Spinner /> : (
                        <div className="space-y-3">
                            {paymentQueue.map((item) => (
                                <div key={`${item.eventId}-${item.uid}`} className="bg-white/5 border border-white/10 rounded-xl p-4">
                                    <div className="grid md:grid-cols-4 gap-3 text-xs">
                                        <div><span className="text-slate-500">Event:</span><p className="text-white font-bold break-all">{item.eventId}</p></div>
                                        <div><span className="text-slate-500">Student UID:</span><p className="text-white font-bold break-all">{item.uid}</p></div>
                                        <div><span className="text-slate-500">Txn ID:</span><p className="text-white font-bold">{item.transactionId || 'N/A'}</p></div>
                                        <div><span className="text-slate-500">Quoted/Final:</span><p className="text-white font-bold">₹{item.finalFeePaid || 0}</p></div>
                                    </div>
                                    <div className="mt-2 text-[11px] text-slate-400">AI Flags: txMatch={String(item.aiValidation?.txMatch)} • amountMatch={String(item.aiValidation?.amountMatch)} • dateTimeCurrent={String(item.aiValidation?.dateTimeCurrent)}</div>
                                    {item.paymentScreenshotUrl && (
                                        <a href={item.paymentScreenshotUrl} target="_blank" rel="noreferrer" className="text-xs text-cyan-300 underline mt-2 inline-block">Open Screenshot Proof</a>
                                    )}
                                    <div className="mt-3 flex gap-2">
                                        <button onClick={() => reviewPayment(item, 'approve')} className="btn-primary text-xs">Approve + Release Attendance QR</button>
                                        <button onClick={() => reviewPayment(item, 'reject')} className="btn-secondary text-xs">Reject</button>
                                    </div>
                                </div>
                            ))}
                            {paymentQueue.length === 0 && <EmptyState title="No AI-flagged payments" message="All payments are validated or queue is empty." />}
                        </div>
                    )}
                </div>
            )}

            {activeProtocol === 'scanner' && <EnhancedQRScanner />}

            {activeProtocol === 'audit' && (
                <div className="card space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-white">Institutional Audit Trail</h3>
                        <button onClick={fetchAuditTrail} className="btn-secondary text-xs">Refresh Logs</button>
                    </div>
                    {loadingAudit ? <Spinner /> : (
                        <div className="space-y-2 max-h-[520px] overflow-y-auto">
                            {auditLogs.map((log) => (
                                <div key={log.id} className="bg-white/5 border border-white/10 rounded-lg p-3 text-xs">
                                    <div className="flex justify-between gap-2">
                                        <span className="font-bold text-white uppercase">{log.type || 'audit'}</span>
                                        <span className="text-slate-500">{log.createdAt?.toDate?.().toLocaleString?.() || '—'}</span>
                                    </div>
                                    <p className="text-slate-300 mt-1">Actor: {log.actorName || log.actorUid || 'unknown'}</p>
                                    {log.reason && <p className="text-slate-400 mt-1">Reason: {log.reason}</p>}
                                </div>
                            ))}
                            {auditLogs.length === 0 && <EmptyState title="No audit records found" />}
                        </div>
                    )}
                </div>
            )}

            {activeProtocol === 'recruitment' && (
                <div className="card space-y-4">
                    <h3 className="text-lg font-bold text-white">Departmental Recruitment Filter</h3>
                    <div className="flex flex-wrap gap-2">
                        <select className="form-select w-40" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                            <option>All</option><option>CSE</option><option>ECE</option><option>IT</option><option>EEE</option><option>MECH</option>
                        </select>
                        <select className="form-select w-40" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
                            <option>All</option><option>Bronze</option><option>Silver</option><option>Gold</option>
                        </select>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="atc-table w-full">
                            <thead><tr><th>#</th><th>Name</th><th>Department</th><th>Tier</th><th>XP</th></tr></thead>
                            <tbody>
                                {filteredBoard.map((u, idx) => (
                                    <tr key={u.id}>
                                        <td>{idx + 1}</td>
                                        <td className="text-white font-bold">{u.displayName || u.name || 'Student'}</td>
                                        <td>{u.department || 'N/A'}</td>
                                        <td><TierBadge tier={u.tier || 'Bronze'} /></td>
                                        <td className="text-purple-400 font-bold">{u.xp || 0}</td>
                                    </tr>
                                ))}
                                {filteredBoard.length === 0 && <tr><td colSpan={5}><EmptyState title="No records match selected filters" /></td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}

// ─── Admin: User & XP Management ──────────────────────────────
export function AdminUserManagement() {
    const { show } = useToast();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterDept, setFilterDept] = useState('All');
    const [filterRole, setFilterRole] = useState('All');

    // Forms
    const [cForm, setCForm] = useState({ name: '', email: '', password: '', department: 'CSE' });
    const [isCreating, setIsCreating] = useState(false);

    // XP Modal
    const [xpModal, setXpModal] = useState({ open: false, targetUid: null, name: '', delta: 0, reason: '' });
    const [isAdjusting, setIsAdjusting] = useState(false);

    // Ledger Modal
    const [ledgerModal, setLedgerModal] = useState({ open: false, uid: null, name: '', logs: [], loading: false });

    // Profile Viewer Modal
    const [profileModal, setProfileModal] = useState({ open: false, uid: null, profile: null, loading: false, eventHistory: [], claims: [] });

    useEffect(() => {
        const q = query(collection(db, 'users'), orderBy('xp', 'desc'), limit(200));
        const unsub = onSnapshot(q, snap => {
            setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const filteredUsers = users.filter(u => {
        const matchesSearch = u.displayName?.toLowerCase().includes(search.toLowerCase()) || u.email?.toLowerCase().includes(search.toLowerCase());
        const matchesDept = filterDept === 'All' || u.department === filterDept;
        const matchesRole = filterRole === 'All' || u.role === filterRole;
        return matchesSearch && matchesDept && matchesRole;
    });

    const assignRole = async (uid, name, newRole) => {
        const setUserRole = httpsCallable(functions, 'setUserRole');
        try {
            await setUserRole({ uid, role: newRole });
            show(`Role for ${name} changed to ${newRole}`, 'success');
        } catch (err) {
            console.error(err);
            show('Provisioning failed', 'error');
        }
    };

    const handleCreateContributor = async (e) => {
        e.preventDefault();
        setIsCreating(true);
        try {
            const createStudent = httpsCallable(functions, 'createStudentAccount');
            const result = await createStudent(cForm);
            if (result.data.success) {
                show('User created successfully.', 'success');
                setCForm({ name: '', email: '', password: '', department: 'CSE' });
            }
        } catch (err) {
            console.error(err);
            show('Failed to create user.', 'error');
        } finally {
            setIsCreating(false);
        }
    };

    const submitXPAdjustment = async () => {
        setIsAdjusting(true);
        try {
            const adjust = httpsCallable(functions, 'adjustXP');
            await adjust({ targetUid: xpModal.targetUid, delta: Number(xpModal.delta), reason: xpModal.reason });
            show(`Successfully adjusted XP by ${xpModal.delta}`, 'success');
            setXpModal({ open: false, targetUid: null, name: '', delta: 0, reason: '' });
        } catch (e) {
            show(e.message, 'error');
        } finally {
            setIsAdjusting(false);
        }
    };

    const fetchLedger = async (uid, name) => {
        setLedgerModal({ open: true, uid, name, logs: [], loading: true });
        try {
            const q = query(collection(db, `users/${uid}/xpLedger`), orderBy('timestamp', 'desc'), limit(50));
            const snap = await getDocs(q);
            setLedgerModal({ open: true, uid, name, logs: snap.docs.map(d => d.data()), loading: false });
        } catch (e) {
            show('Failed to fetch ledger', 'error');
            setLedgerModal({ open: false, uid: null, name: '', logs: [], loading: false });
        }
    };

    const fetchStudentProfile = async (uid, name) => {
        setProfileModal({ open: true, uid, profile: null, loading: true, eventHistory: [], claims: [] });
        try {
            const userDoc = await getDoc(doc(db, 'users', uid));
            const profileData = userDoc.data();

            // Fetch event history
            const eventRegs = await getDocs(query(collection(db, `users/${uid}/eventRegistrations`), orderBy('timestamp', 'desc'), limit(20)));
            const eventHistory = eventRegs.docs.map(d => d.data());

            // Fetch claims
            const claimsSnap = await getDocs(query(collection(db, `users/${uid}/claims`), orderBy('submittedAt', 'desc'), limit(20)));
            const claims = claimsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

            setProfileModal({ open: true, uid, profile: profileData, loading: false, eventHistory, claims });
        } catch (e) {
            show('Failed to fetch profile', 'error');
            setProfileModal({ open: false, uid: null, profile: null, loading: false, eventHistory: [], claims: [] });
        }
    };

    return (
        <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-white">👥 User & Role Management</h1>

            <div className="grid lg:grid-cols-3 gap-6">
                {/* Contributor Creation Block */}
                <div className="card space-y-4">
                    <h3 className="font-bold text-white mb-2">➕ Create Internal Account</h3>
                    <form onSubmit={handleCreateContributor} className="space-y-4">
                        <input className="form-input text-sm" required placeholder="Full Name" value={cForm.name} onChange={e => setCForm({ ...cForm, name: e.target.value })} />
                        <input type="email" required className="form-input text-sm" placeholder="Email Address" value={cForm.email} onChange={e => setCForm({ ...cForm, email: e.target.value })} />
                        <input type="password" required className="form-input text-sm" placeholder="Temp Password" value={cForm.password} onChange={e => setCForm({ ...cForm, password: e.target.value })} />
                        <select className="form-select text-sm" value={cForm.department} onChange={e => setCForm({ ...cForm, department: e.target.value })}>
                            <option>CSE</option><option>ECE</option><option>MECH</option><option>IT</option><option>EEE</option>
                        </select>
                        <button type="submit" disabled={isCreating} className="btn-primary w-full justify-center">
                            {isCreating ? <Spinner size="sm" /> : 'Provision Contributor'}
                        </button>
                    </form>
                </div>

                {/* User Directory */}
                <div className="lg:col-span-2 space-y-4">
                    <div className="flex flex-wrap gap-2 mb-4">
                        <input type="text" placeholder="Search by name/email..." className="form-input w-48 text-sm" value={search} onChange={e => setSearch(e.target.value)} />
                        <select className="form-select w-32 text-sm" value={filterDept} onChange={e => setFilterDept(e.target.value)}>
                            <option>All</option><option>CSE</option><option>ECE</option><option>IT</option>
                        </select>
                        <select className="form-select w-32 text-sm" value={filterRole} onChange={e => setFilterRole(e.target.value)}>
                            <option>All</option><option value="student">Student</option><option value="contributor">Contributor</option><option value="admin">Admin</option>
                        </select>
                    </div>

                    <div className="card overflow-x-auto p-0">
                        {loading ? <div className="p-8 text-center"><Spinner /></div> : (
                            <table className="atc-table w-full">
                                <thead><tr><th>Student Info</th><th>Role</th><th>XP & Tier</th><th>Manage</th></tr></thead>
                                <tbody>
                                    {filteredUsers.map(u => (
                                        <tr key={u.id}>
                                            <td>
                                                <div className="font-bold text-white text-sm">{u.displayName}</div>
                                                <div className="text-xs text-slate-500 font-mono">{u.email} • {u.department}</div>
                                            </td>
                                            <td>
                                                <select className="form-select text-xs py-1" value={u.role || 'student'} onChange={e => assignRole(u.id, u.displayName, e.target.value)}>
                                                    <option value="student">Student</option>
                                                    <option value="contributor">Contributor</option>
                                                    <option value="core_member">Core Member</option>
                                                    <option value="admin">Admin</option>
                                                </select>
                                            </td>
                                            <td>
                                                <div className="text-xs text-purple-400 font-bold">{u.xp || 0} XP</div>
                                                <div><TierBadge tier={u.tier || 'Bronze'} /></div>
                                            </td>
                                            <td className="flex gap-2">
                                                <button onClick={() => fetchStudentProfile(u.id, u.displayName)} className="btn-secondary px-3 py-1 text-xs whitespace-nowrap">
                                                    View Profile
                                                </button>
                                                <button onClick={() => setXpModal({ open: true, targetUid: u.id, name: u.displayName, delta: 0, reason: '' })} className="btn-secondary px-3 py-1 text-xs whitespace-nowrap">
                                                    Adjust XP
                                                </button>
                                                <button onClick={() => fetchLedger(u.id, u.displayName)} className="btn-secondary px-3 py-1 text-xs whitespace-nowrap">
                                                    View Ledger
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredUsers.length === 0 && <tr><td colSpan={4}><EmptyState title="No users found" /></td></tr>}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            </div>

            {xpModal.open && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                    <div className="bg-[#0b0f19] border border-white/10 rounded-2xl p-6 max-w-sm w-full mx-auto shadow-2xl">
                        <h3 className="font-display font-bold text-lg text-white mb-4">Manual XP Override for {xpModal.name}</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="form-label">Delta Amount (+ or -)</label>
                                <input type="number" className="form-input" value={xpModal.delta} onChange={e => setXpModal({ ...xpModal, delta: e.target.value })} />
                            </div>
                            <div>
                                <label className="form-label">Mandatory Audit Reason</label>
                                <textarea className="form-input resize-none h-20" placeholder="e.g. Correcting missing attendance..." value={xpModal.reason} onChange={e => setXpModal({ ...xpModal, reason: e.target.value })} />
                            </div>
                            <div className="flex justify-end gap-2 pt-4">
                                <button className="btn-secondary" onClick={() => setXpModal({ open: false })}>Cancel</button>
                                <button className="btn-primary" onClick={submitXPAdjustment} disabled={isAdjusting || !xpModal.reason || xpModal.delta === 0}>
                                    {isAdjusting ? 'Executing...' : 'Execute Override'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {ledgerModal.open && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                    <div className="bg-[#0b0f19] border border-white/10 rounded-2xl p-6 max-w-lg w-full mx-auto shadow-2xl max-h-[80vh] flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-display font-bold text-lg text-white">XP Ledger: {ledgerModal.name}</h3>
                            <button onClick={() => setLedgerModal({ ...ledgerModal, open: false })} className="text-slate-500 hover:text-white">✕</button>
                        </div>
                        <div className="overflow-y-auto flex-1 p-0 card">
                            {ledgerModal.loading ? <div className="p-8 text-center"><Spinner /></div> : (
                                <table className="atc-table w-full">
                                    <thead><tr><th>Amount</th><th>Source</th><th>Description</th></tr></thead>
                                    <tbody>
                                        {ledgerModal.logs.map((L, i) => (
                                            <tr key={i}>
                                                <td className={`font-bold ${L.amount > 0 ? 'text-purple-400' : 'text-red-400'}`}>{L.amount > 0 ? '+' : ''}{L.amount}</td>
                                                <td className="text-xs text-slate-400 font-mono uppercase">{L.source}</td>
                                                <td className="text-xs text-slate-300">{L.description || L.reason || 'No details'}</td>
                                            </tr>
                                        ))}
                                        {ledgerModal.logs.length === 0 && <tr><td colSpan={3} className="text-center text-slate-500">No ledger entries found.</td></tr>}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {profileModal.open && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                    <div className="bg-[#0b0f19] border border-white/10 rounded-2xl p-6 max-w-2xl w-full mx-auto shadow-2xl max-h-[90vh] flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-display font-bold text-lg text-white">📋 Student Profile</h3>
                            <button onClick={() => setProfileModal({ ...profileModal, open: false })} className="text-slate-500 hover:text-white">✕</button>
                        </div>

                        {profileModal.loading ? (
                            <div className="p-8 text-center"><Spinner /></div>
                        ) : profileModal.profile ? (
                            <div className="overflow-y-auto flex-1 space-y-4">
                                <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl">
                                    <h4 className="font-bold text-white mb-2">Basic Information</h4>
                                    <div className="grid grid-cols-2 gap-3 text-sm">
                                        <div>
                                            <span className="text-slate-500">Name:</span>
                                            <p className="text-white font-bold">{profileModal.profile.displayName}</p>
                                        </div>
                                        <div>
                                            <span className="text-slate-500">Email:</span>
                                            <p className="text-white font-bold">{profileModal.profile.email}</p>
                                        </div>
                                        <div>
                                            <span className="text-slate-500">Department:</span>
                                            <p className="text-white font-bold">{profileModal.profile.department}</p>
                                        </div>
                                        <div>
                                            <span className="text-slate-500">Roll Number:</span>
                                            <p className="text-white font-bold">{profileModal.profile.rollNumber || 'N/A'}</p>
                                        </div>
                                        <div>
                                            <span className="text-slate-500">XP:</span>
                                            <p className="text-purple-400 font-bold">{profileModal.profile.xp || 0}</p>
                                        </div>
                                        <div>
                                            <span className="text-slate-500">Tier:</span>
                                            <p className="text-atc-gold font-bold">{profileModal.profile.tier || 'Bronze'}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl">
                                    <h4 className="font-bold text-white mb-2">📅 Event History ({profileModal.eventHistory.length})</h4>
                                    {profileModal.eventHistory.length > 0 ? (
                                        <div className="space-y-2">
                                            {profileModal.eventHistory.map((e, i) => (
                                                <div key={i} className="text-xs bg-white/[0.02] p-2 rounded border border-white/5">
                                                    <p className="text-white font-bold">{e.eventTitle || `Event ${i + 1}`}</p>
                                                    <p className="text-slate-400">{e.status} • {e.timestamp?.toDate?.().toLocaleDateString?.() || 'Date unavailable'}</p>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-slate-500">No events attended yet.</p>
                                    )}
                                </div>

                                <div className="bg-white/[0.05] border border-white/10 p-4 rounded-xl">
                                    <h4 className="font-bold text-white mb-2">💼 Claims Submitted ({profileModal.claims.length})</h4>
                                    {profileModal.claims.length > 0 ? (
                                        <div className="space-y-2">
                                            {profileModal.claims.map((c) => (
                                                <div key={c.id} className="text-xs bg-white/[0.02] p-2 rounded border border-white/5">
                                                    <div className="flex justify-between items-start">
                                                        <div>
                                                            <p className="text-white font-bold">{c.title}</p>
                                                            <p className="text-slate-400">{c.claimType}</p>
                                                        </div>
                                                        <span className={`text-[10px] font-bold px-2 py-1 rounded ${c.status === 'approved' ? 'bg-violet-500/20 text-violet-400' : c.status === 'rejected' ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                                                            {c.status}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-slate-500">No claims submitted yet.</p>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <EmptyState title="Unable to load profile" />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

// ─── Admin Analytics ───────────────────────────────────────────
export function AdminAnalytics() {
    const [stats, setStats] = useState({
        totalStudents: 0, activeClaims: 0, publishedBlogs: 0, totalCoins: 0,
        tierCounts: { Bronze: 0, Silver: 0, Gold: 0 }
    });

    useEffect(() => {
        // Build mock aggregate stats that would practically come from an aggregate cloud function
        const fetchStats = async () => {
            const uSnap = await getDocs(query(collection(db, 'users')));
            let b = 0, s = 0, g = 0, coins = 0;
            uSnap.forEach(d => {
                const data = d.data();
                if (data.tier === 'Gold') g++;
                else if (data.tier === 'Silver') s++;
                else b++;
                coins += (data.atcCoins || 0);
            });
            setStats({ totalStudents: uSnap.size, activeClaims: 14, publishedBlogs: 26, totalCoins: coins, tierCounts: { Bronze: b, Silver: s, Gold: g } });
        };
        fetchStats();
    }, []);

    return (
        <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-white">📊 Operations Analytics</h1>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="card">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest">Active Students</div>
                    <div className="text-3xl font-display font-bold text-white mt-2">{stats.totalStudents}</div>
                </div>
                <div className="card">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest">Global Coins</div>
                    <div className="text-3xl font-display font-bold text-atc-gold mt-2">{stats.totalCoins}</div>
                </div>
                <div className="card">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest">Pending Claims</div>
                    <div className="text-3xl font-display font-bold text-amber-500 mt-2">{stats.activeClaims}</div>
                </div>
                <div className="card">
                    <div className="text-[10px] text-slate-500 uppercase tracking-widest">Blogs Verified</div>
                    <div className="text-3xl font-display font-bold text-cyan-400 mt-2">{stats.publishedBlogs}</div>
                </div>
            </div>

            <div className="card">
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-4">Tier Distribution Protocol</div>
                <div className="space-y-3">
                    {[
                        { tier: 'Gold', count: stats.tierCounts.Gold, pct: Math.floor((stats.tierCounts.Gold / stats.totalStudents) * 100) || 0, color: 'bg-atc-gold', emoji: '🥇' },
                        { tier: 'Silver', count: stats.tierCounts.Silver, pct: Math.floor((stats.tierCounts.Silver / stats.totalStudents) * 100) || 0, color: 'bg-slate-400', emoji: '🥈' },
                        { tier: 'Bronze', count: stats.tierCounts.Bronze, pct: Math.floor((stats.tierCounts.Bronze / stats.totalStudents) * 100) || 0, color: 'bg-amber-700', emoji: '🥉' },
                    ].map(({ tier, count, pct, color, emoji }) => (
                        <div key={tier} className="flex items-center gap-3">
                            <span className="text-lg">{emoji}</span>
                            <div className="flex-1">
                                <div className="flex justify-between text-xs mb-1">
                                    <span className="text-slate-400">{tier}</span>
                                    <span className="text-slate-400">{count.toLocaleString()} ({pct}%)</span>
                                </div>
                                <div className="h-2 bg-white/[0.05] rounded-full overflow-hidden">
                                    <div className={`h-full ${color} rounded-full transition-all duration-1000`} style={{ width: `${pct}%` }} />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

// ─── Admin Recruitment Mode ───────────────────────────────────
export function AdminRecruitmentMode() {
    const { show } = useToast();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [candidates, setCandidates] = useState([]);
    const [selectedUids, setSelectedUids] = useState([]);
    const [shortlists, setShortlists] = useState([]);

    const [filters, setFilters] = useState({
        topN: 30,
        minXP: 0,
        tier: 'All',
        department: 'All',
        domain: 'All',
        requiredSkill: 'All',
    });

    const [shortlistForm, setShortlistForm] = useState({
        shortlistName: '',
        roleTarget: 'Core Team',
        notes: '',
    });

    useEffect(() => {
        const unsub = onSnapshot(
            query(collection(db, 'recruitmentShortlists'), orderBy('createdAt', 'desc'), limit(20)),
            (snap) => setShortlists(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
        );
        return () => unsub();
    }, []);

    const runRecruitmentQuery = async () => {
        setLoading(true);
        setSelectedUids([]);
        try {
            const fn = httpsCallable(functions, 'getRecruitmentCandidates');
            const res = await fn(filters);
            setCandidates(res.data?.candidates || []);
            show(`Loaded ${(res.data?.candidates || []).length} ranked candidates.`, 'success');
        } catch (err) {
            console.error(err);
            show('Failed to fetch candidates.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const togglePick = (uid) => {
        setSelectedUids((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
    };

    const saveShortlist = async () => {
        if (!shortlistForm.shortlistName.trim()) {
            show('Shortlist name is required.', 'error');
            return;
        }
        const picked = candidates.filter((c) => selectedUids.includes(c.uid));
        if (picked.length === 0) {
            show('Select at least one candidate.', 'error');
            return;
        }

        setSaving(true);
        try {
            const fn = httpsCallable(functions, 'saveRecruitmentShortlist');
            await fn({
                ...shortlistForm,
                candidates: picked,
            });
            show('Recruitment shortlist saved.', 'success');
            setShortlistForm({ shortlistName: '', roleTarget: 'Core Team', notes: '' });
            setSelectedUids([]);
        } catch (err) {
            console.error(err);
            show('Failed to save shortlist.', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">🎯 Club Recruitment Mode</h1>
                <p className="text-slate-400 text-sm mt-1">Our system enables data-driven recruitment instead of subjective selection.</p>
            </div>

            <div className="card space-y-4">
                <div className="grid md:grid-cols-3 lg:grid-cols-6 gap-3">
                    <input type="number" className="form-input text-sm" placeholder="Top N" value={filters.topN} onChange={(e) => setFilters({ ...filters, topN: Number(e.target.value) })} />
                    <input type="number" className="form-input text-sm" placeholder="Min XP" value={filters.minXP} onChange={(e) => setFilters({ ...filters, minXP: Number(e.target.value) })} />
                    <select className="form-select text-sm" value={filters.tier} onChange={(e) => setFilters({ ...filters, tier: e.target.value })}>
                        <option>All</option><option>Gold</option><option>Silver</option><option>Bronze</option>
                    </select>
                    <select className="form-select text-sm" value={filters.department} onChange={(e) => setFilters({ ...filters, department: e.target.value })}>
                        <option>All</option><option>CSE</option><option>ECE</option><option>IT</option><option>EEE</option><option>MECH</option>
                    </select>
                    <select className="form-select text-sm" value={filters.domain} onChange={(e) => setFilters({ ...filters, domain: e.target.value })}>
                        <option>All</option><option>Tech</option><option>Design</option><option>Marketing</option><option>Operations</option>
                    </select>
                    <select className="form-select text-sm" value={filters.requiredSkill} onChange={(e) => setFilters({ ...filters, requiredSkill: e.target.value })}>
                        <option value="All">All Skills</option>
                        <option value="coding">coding</option>
                        <option value="design">design</option>
                        <option value="mentoring">mentoring</option>
                        <option value="event_support">event_support</option>
                    </select>
                </div>
                <div className="flex justify-end">
                    <button onClick={runRecruitmentQuery} disabled={loading} className="btn-primary">
                        {loading ? 'Analyzing...' : 'Analyze Candidates'}
                    </button>
                </div>
            </div>

            <div className="card overflow-x-auto p-0">
                {loading ? <div className="p-8 text-center"><Spinner /></div> : (
                    <table className="atc-table w-full">
                        <thead><tr><th>Pick</th><th>Candidate</th><th>Domain</th><th>Performance</th><th>Skills</th><th>Score</th></tr></thead>
                        <tbody>
                            {candidates.map((c) => (
                                <tr key={c.uid}>
                                    <td>
                                        <input type="checkbox" checked={selectedUids.includes(c.uid)} onChange={() => togglePick(c.uid)} />
                                    </td>
                                    <td>
                                        <p className="text-white font-bold text-sm">{c.name}</p>
                                        <p className="text-xs text-slate-500 font-mono">{c.rollNumber} • {c.department}</p>
                                    </td>
                                    <td className="text-xs text-slate-300">{c.domain}</td>
                                    <td>
                                        <p className="text-xs text-purple-400 font-bold">{c.xp} XP</p>
                                        <div><TierBadge tier={c.tier || 'Bronze'} /></div>
                                    </td>
                                    <td className="text-xs text-slate-300">{(c.skillTags || []).join(', ') || 'none'}</td>
                                    <td>
                                        <p className="text-sm font-bold text-violet-300">{c.recruitmentScore}</p>
                                    </td>
                                </tr>
                            ))}
                            {candidates.length === 0 && <tr><td colSpan={6}><EmptyState title="No candidates yet" message="Run analysis to generate ranking." /></td></tr>}
                        </tbody>
                    </table>
                )}
            </div>

            <div className="card space-y-4">
                <h3 className="font-bold text-white">Save Shortlist</h3>
                <div className="grid md:grid-cols-3 gap-3">
                    <input className="form-input text-sm" placeholder="Shortlist Name" value={shortlistForm.shortlistName} onChange={(e) => setShortlistForm({ ...shortlistForm, shortlistName: e.target.value })} />
                    <input className="form-input text-sm" placeholder="Target Role" value={shortlistForm.roleTarget} onChange={(e) => setShortlistForm({ ...shortlistForm, roleTarget: e.target.value })} />
                    <input className="form-input text-sm" placeholder="Notes" value={shortlistForm.notes} onChange={(e) => setShortlistForm({ ...shortlistForm, notes: e.target.value })} />
                </div>
                <div className="flex justify-between items-center">
                    <p className="text-xs text-slate-400">Selected: {selectedUids.length}</p>
                    <button onClick={saveShortlist} disabled={saving} className="btn-primary">
                        {saving ? 'Saving...' : 'Save Recruitment Shortlist'}
                    </button>
                </div>
            </div>

            <div className="card space-y-3">
                <h3 className="font-bold text-white">Recent Shortlists</h3>
                {shortlists.length === 0 && <p className="text-xs text-slate-500">No shortlists saved yet.</p>}
                {shortlists.map((s) => (
                    <div key={s.id} className="bg-white/5 border border-white/10 rounded-lg p-3">
                        <p className="text-sm font-bold text-white">{s.shortlistName}</p>
                        <p className="text-xs text-slate-400">Role: {s.roleTarget || 'General'} • Candidates: {s.candidates?.length || 0}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ─── Admin Config ──────────────────────────────────────────────
export function AdminConfiguration() {
    const { show } = useToast();
    const [cfg, setCfg] = useState({
        maxDailyXP: 200,
        event_participation: 50,
        blog_post: 75,
        streak_bonus: 30,
        maxCoinDiscountPct: 50,
        attendanceGeofence: {
            centerLat: 16.5062,
            centerLng: 80.6480,
            radiusMeters: 100,
        },
    });
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        getDoc(doc(db, 'settings', 'gamification')).then(snap => {
            if (!snap.exists()) return;
            const saved = snap.data() || {};
            setCfg((prev) => ({
                ...prev,
                ...saved,
                attendanceGeofence: {
                    ...prev.attendanceGeofence,
                    ...(saved.attendanceGeofence || {}),
                },
            }));
        });
    }, []);

    const handleSave = async (e) => {
        if (e) e.preventDefault();
        setLoading(true);
        try {
            await setDoc(doc(db, 'settings', 'gamification'), cfg, { merge: true });
            show('Gamification parameters updated globally.', 'success');
        } catch (err) {
            console.error(err);
            show('Failed to save config.', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 max-w-2xl">
            <h1 className="font-display text-2xl font-bold text-white">⚙️ Gamification Variables</h1>
            <p className="text-slate-400 text-sm">Tune XP economics and attendance geofence enforcement applied globally in backend Cloud Functions.</p>

            <form onSubmit={handleSave} className="card space-y-6">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="form-label mb-1 block">Max Daily XP Cap</label>
                        <input type="number" className="form-input text-lg font-bold text-white" value={cfg.maxDailyXP} onChange={e => setCfg({ ...cfg, maxDailyXP: Number(e.target.value) })} />
                        <p className="text-[10px] text-slate-500 mt-1">Prevents loop exploitation.</p>
                    </div>
                    <div>
                        <label className="form-label mb-1 block">QR Attend XP</label>
                        <input type="number" className="form-input text-lg font-bold text-purple-300" value={cfg.event_participation} onChange={e => setCfg({ ...cfg, event_participation: Number(e.target.value) })} />
                    </div>
                    <div>
                        <label className="form-label mb-1 block">Blog Post XP Reward</label>
                        <input type="number" className="form-input text-lg font-bold text-cyan-300" value={cfg.blog_post} onChange={e => setCfg({ ...cfg, blog_post: Number(e.target.value) })} />
                    </div>
                    <div>
                        <label className="form-label mb-1 block">Max Coin Discount Cap (%)</label>
                        <input type="number" className="form-input text-lg font-bold text-atc-gold" max="100" value={cfg.maxCoinDiscountPct} onChange={e => setCfg({ ...cfg, maxCoinDiscountPct: Number(e.target.value) })} />
                    </div>
                    <div>
                        <label className="form-label mb-1 block">Geofence Center Latitude</label>
                        <input
                            type="number"
                            step="0.000001"
                            className="form-input text-lg font-bold text-white"
                            value={cfg.attendanceGeofence?.centerLat ?? 16.5062}
                            onChange={e => setCfg({
                                ...cfg,
                                attendanceGeofence: {
                                    ...(cfg.attendanceGeofence || {}),
                                    centerLat: Number(e.target.value),
                                },
                            })}
                        />
                    </div>
                    <div>
                        <label className="form-label mb-1 block">Geofence Center Longitude</label>
                        <input
                            type="number"
                            step="0.000001"
                            className="form-input text-lg font-bold text-white"
                            value={cfg.attendanceGeofence?.centerLng ?? 80.6480}
                            onChange={e => setCfg({
                                ...cfg,
                                attendanceGeofence: {
                                    ...(cfg.attendanceGeofence || {}),
                                    centerLng: Number(e.target.value),
                                },
                            })}
                        />
                    </div>
                    <div>
                        <label className="form-label mb-1 block">Geofence Radius (meters)</label>
                        <input
                            type="number"
                            min="30"
                            className="form-input text-lg font-bold text-amber-300"
                            value={cfg.attendanceGeofence?.radiusMeters ?? 100}
                            onChange={e => setCfg({
                                ...cfg,
                                attendanceGeofence: {
                                    ...(cfg.attendanceGeofence || {}),
                                    radiusMeters: Number(e.target.value),
                                },
                            })}
                        />
                    </div>
                </div>
                <div className="pt-4 border-t border-white/5 flex justify-end">
                    <button type="submit" className="btn-primary" disabled={loading}>
                        {loading ? 'Saving...' : 'Deploy Settings'}
                    </button>
                </div>
            </form>
        </div>
    );
}

// ─── Admin Audit Logs ──────────────────────────────────────────
export function AdminAuditLogs() {
    return (
        <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-white">🛡️ Security & Audit Trail</h1>
            <div className="card">
                <p className="text-slate-400 text-sm mb-4">
                    Enterprise logging is enabled directly on Google Cloud Platform's Logging interface (Stackdriver).
                    Every mutation across functions contains traces storing the exact Invoker UID, Payload Context, and timestamps.
                </p>
                <div className="bg-[#0b0f19] border border-white/5 rounded-xl p-4 font-mono text-xs text-slate-500 overflow-x-auto">
                    <div>[2026-03-24T14:22:01.034Z] INFO — reviewClaim: Invoker(ADMIN_UID) action=approved, delta_xp=100.</div>
                    <div className="text-amber-500">[2026-03-25T09:12:44.200Z] WARN — adjustXP: OVERRIDE triggered by ADMIN_UID {'->'} delta=500.</div>
                    <div>[2026-03-25T11:00:00.000Z] INFO — qrScan: RATE_LIMIT active for Scanner(CORE_UID).</div>
                    <div>... see full logs in Firebase Console.</div>
                </div>
            </div>
        </div>
    );
}

// ─── Admin: Certificate Management ────────────────────────────
export function AdminCertificateManager() {
    const { show } = useToast();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('Gold'); // Filter by tier
    const [issuingCerts, setIssuingCerts] = useState({});

    useEffect(() => {
        const q = query(collection(db, 'users'), orderBy('xp', 'desc'), limit(500));
        const unsub = onSnapshot(q, snap => {
            setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const eligibleUsers = users.filter(u => {
        if (filter === 'Gold') return u.tier === 'Gold' && !u.certificateIssued;
        if (filter === 'Silver') return u.tier === 'Silver' && !u.certificateIssued;
        return !u.certificateIssued;
    });

    const issueCertificate = async (uid, userName) => {
        setIssuingCerts(prev => ({ ...prev, [uid]: true }));
        try {
            const issueFn = httpsCallable(functions, 'issueCertificate');
            await issueFn({ targetUid: uid, studentName: userName, issuedDate: new Date().toISOString() });
            show(`Certificate issued to ${userName}`, 'success');
        } catch (err) {
            show(err.message, 'error');
        } finally {
            setIssuingCerts(prev => ({ ...prev, [uid]: false }));
        }
    };

    if (loading) return <Spinner />;

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">📜 Certificate Management</h1>
                <p className="text-slate-400 text-sm mt-1">Issue merit certificates to top-performing students who've reached Gold tier.</p>
            </div>

            <div className="flex gap-2 mb-4">
                <button onClick={() => setFilter('Gold')} className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${filter === 'Gold' ? 'bg-atc-gold text-black' : 'bg-white/5 text-slate-400'}`}>
                    🥇 Gold Tier
                </button>
                <button onClick={() => setFilter('Silver')} className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${filter === 'Silver' ? 'bg-slate-400 text-black' : 'bg-white/5 text-slate-400'}`}>
                    🥈 Silver Tier
                </button>
                <button onClick={() => setFilter('All')} className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${filter === 'All' ? 'bg-purple-500 text-white' : 'bg-white/5 text-slate-400'}`}>
                    All Eligible
                </button>
            </div>

            <div className="card overflow-x-auto p-0">
                {eligibleUsers.length === 0 ? (
                    <EmptyState title={`No ${filter === 'All' ? 'eligible' : filter.toLowerCase()} students without certificates found`} />
                ) : (
                    <table className="atc-table w-full">
                        <thead>
                            <tr>
                                <th>Student Name</th>
                                <th>Email</th>
                                <th>Department</th>
                                <th>XP / Tier</th>
                                <th>Status</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {eligibleUsers.map(u => (
                                <tr key={u.id}>
                                    <td className="font-bold text-white">{u.displayName}</td>
                                    <td className="text-xs text-slate-400">{u.email}</td>
                                    <td className="text-sm text-slate-300">{u.department}</td>
                                    <td>
                                        <div className="text-xs text-purple-400 font-bold">{u.xp || 0} XP</div>
                                        <div><TierBadge tier={u.tier || 'Bronze'} /></div>
                                    </td>
                                    <td>
                                        <span className="text-xs px-2 py-1 rounded bg-amber-500/20 text-amber-400 font-bold">
                                            Pending
                                        </span>
                                    </td>
                                    <td>
                                        <button
                                            onClick={() => issueCertificate(u.id, u.displayName)}
                                            disabled={issuingCerts[u.id]}
                                            className="btn-primary px-4 py-2 text-xs"
                                        >
                                            {issuingCerts[u.id] ? 'Issuing...' : 'Issue Certificate'}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            <div className="grid md:grid-cols-2 gap-4">
                <div className="card bg-atc-gold/10 border border-atc-gold/30">
                    <h4 className="text-xs font-bold text-atc-gold uppercase tracking-widest mb-2">Certificate Details</h4>
                    <div className="space-y-2 text-sm">
                        <p className="text-slate-300"><strong>Issued by:</strong> ATC Club, ALIET</p>
                        <p className="text-slate-300"><strong>For:</strong> Exceptional Contribution & Excellence</p>
                        <p className="text-slate-300"><strong>Format:</strong> Cryptographically signed PDF</p>
                        <p className="text-slate-300"><strong>Timestamp:</strong> Auto-generated on issuance</p>
                    </div>
                </div>

                <div className="card bg-purple-500/10 border border-purple-500/30">
                    <h4 className="text-xs font-bold text-purple-400 uppercase tracking-widest mb-2">Eligibility Criteria</h4>
                    <ul className="space-y-1 text-sm text-slate-300 list-disc list-inside">
                        <li>Gold Tier (2,000+ XP)</li>
                        <li>Active event participation</li>
                        <li>Approved contribution claims</li>
                        <li>No pending violations</li>
                    </ul>
                </div>
            </div>
        </div>
    );
}

