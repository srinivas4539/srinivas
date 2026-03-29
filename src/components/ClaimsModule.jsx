import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast, Modal, Spinner, EmptyState, StatusPill } from './UI';
import { db, functions } from '../firebase';
import { collection, query, where, doc, onSnapshot, orderBy, updateDoc, addDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

// ─── 1. Student Claims Page ──────────────────────────────────────
export function StudentClaimsPage() {
    const { user, profile } = useAuth();
    const { show } = useToast();
    const [claims, setClaims] = useState([]);
    const [loading, setLoading] = useState(true);

    const [form, setForm] = useState({
        type: '',
        title: '',
        claimDescription: '',
        transactionId: '',
        rollNumber: '',
        problemFaced: '',
        howOvercome: '',
        result: '',
        proofURL: '',
        effortHours: 1,
        impactCount: 1
    });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!profile) return;
        setForm(prev => ({ ...prev, rollNumber: profile.rollNumber || prev.rollNumber || '' }));
    }, [profile]);

    useEffect(() => {
        if (!user) return;
        const q = query(collection(db, 'claims'), where('submittedBy', '==', user.uid), orderBy('submittedAt', 'desc'));
        const unsub = onSnapshot(q, snap => {
            setClaims(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, [user]);

    const submitClaim = async () => {
        if (!form.type || !form.title || !form.problemFaced || !form.howOvercome || !form.result) {
            show('Please fill all required fields.', 'error'); return;
        }

        if ((form.type === 'coding' || form.type === 'design') && !String(form.proofURL || '').trim()) {
            show('Proof URL is required for coding/design claims.', 'error');
            return;
        }

        setSubmitting(true);
        try {
            let aiEvidenceCheck = null;
            const proofURL = String(form.proofURL || '').trim();

            if (proofURL) {
                try {
                    const validateEvidence = httpsCallable(functions, 'validateClaimEvidenceAI');
                    const aiRes = await validateEvidence({
                        claimType: form.type,
                        title: form.title,
                        claimDescription: form.claimDescription,
                        result: form.result,
                        proofURL,
                    });

                    if (aiRes?.data?.success) {
                        aiEvidenceCheck = aiRes.data;
                        if (aiEvidenceCheck.level === 'high') {
                            show('AI evidence check marked this as high-risk. It is submitted but flagged for strict review.', 'info');
                        }
                    }
                } catch (_) {
                    // Allow submit with fallback review if AI checker is unavailable.
                }
            }

            await addDoc(collection(db, 'claims'), {
                ...form,
                claimDescription: form.claimDescription || form.title,
                transactionId: (form.transactionId || '').trim().toUpperCase() || null,
                rollNumber: (form.rollNumber || '').trim() || null,
                proofURL,
                aiEvidenceCheck,
                effortHours: Number(form.effortHours || 1),
                impactCount: Number(form.impactCount || 1),
                submittedBy: user.uid,
                status: 'pending',
                submittedAt: new Date()
            });
            show('Claim submitted for review!', 'success');
            setForm({
                type: '',
                title: '',
                claimDescription: '',
                transactionId: '',
                rollNumber: profile?.rollNumber || '',
                problemFaced: '',
                howOvercome: '',
                result: '',
                proofURL: '',
                effortHours: 1,
                impactCount: 1
            });
        } catch (err) {
            show(err.message, 'error');
        }
        setSubmitting(false);
    };

    const disputeClaim = async (id) => {
        try {
            await updateDoc(doc(db, 'claims', id), { disputed: true });
            show('Claim flagged for Admin re-review.', 'info');
        } catch (err) {
            console.error(err);
            show('Failed to dispute.', 'error');
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">📝 Contribution Claims</h1>
                <p className="text-slate-400 text-sm mt-1">Log invisible labor for admin validation — mentoring, design, coding</p>
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
                <div className="card">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-4">Submit New Claim</div>
                    <div className="space-y-4">
                        <select className="form-select" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                            <option value="">Select activity type…</option>
                            <option value="mentoring">Mentoring</option>
                            <option value="design">Design</option>
                            <option value="coding">Coding</option>
                            <option value="event_support">Event Support</option>
                            <option value="other">Other</option>
                        </select>
                        <input className="form-input" placeholder="Title of contribution" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                        <textarea className="form-input resize-none h-16" placeholder="XP Claim Description" value={form.claimDescription} onChange={e => setForm({ ...form, claimDescription: e.target.value })} />
                        <div className="grid grid-cols-2 gap-3">
                            <input className="form-input" placeholder="Transaction ID (if any)" value={form.transactionId} onChange={e => setForm({ ...form, transactionId: e.target.value })} />
                            <input className="form-input" placeholder="Roll Number" value={form.rollNumber} onChange={e => setForm({ ...form, rollNumber: e.target.value })} />
                        </div>
                        <textarea className="form-input resize-none h-16" placeholder="Problem Faced (Required)" value={form.problemFaced} onChange={e => setForm({ ...form, problemFaced: e.target.value })} />
                        <textarea className="form-input resize-none h-16" placeholder="How I Overcame It (Required)" value={form.howOvercome} onChange={e => setForm({ ...form, howOvercome: e.target.value })} />
                        <textarea className="form-input resize-none h-16" placeholder="Measurable Outcome/Result (Required)" value={form.result} onChange={e => setForm({ ...form, result: e.target.value })} />
                        <div className="grid grid-cols-2 gap-3">
                            <input className="form-input" type="number" min="0" step="0.5" placeholder="Effort (hours)" value={form.effortHours} onChange={e => setForm({ ...form, effortHours: e.target.value })} />
                            <input className="form-input" type="number" min="0" step="1" placeholder="Impact (participants)" value={form.impactCount} onChange={e => setForm({ ...form, impactCount: e.target.value })} />
                        </div>
                        <input className="form-input" type="url" placeholder="Proof URL (Optional)" value={form.proofURL} onChange={e => setForm({ ...form, proofURL: e.target.value })} />

                        <button onClick={submitClaim} disabled={submitting} className="btn-primary w-full justify-center">
                            {submitting ? <Spinner size="sm" /> : 'Submit Documented Evidence ->'}
                        </button>
                    </div>
                </div>

                <div className="card max-h-[600px] overflow-y-auto">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-4">Verification History</div>
                    {loading ? <Spinner size="sm" /> : claims.map(c => (
                        <div key={c.id} className="p-3 mb-3 bg-white/5 border border-white/10 rounded-lg">
                            <div className="flex justify-between items-start mb-1">
                                <h4 className="font-bold text-white text-sm">{c.title}</h4>
                                <StatusPill status={c.status} />
                            </div>
                            <div className="text-xs text-slate-400 capitalize mb-2">{c.type.replace('_', ' ')}</div>
                            {c.aiEvidenceCheck && (
                                <div className={`mb-2 text-[11px] rounded p-2 border ${c.aiEvidenceCheck.level === 'high' ? 'bg-red-500/10 border-red-500/30 text-red-300' : c.aiEvidenceCheck.level === 'medium' ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' : 'bg-violet-500/10 border-violet-500/30 text-violet-300'}`}>
                                    AI Proof Check: {String(c.aiEvidenceCheck.level || 'low').toUpperCase()} • Score {Number(c.aiEvidenceCheck.score || 0)}
                                </div>
                            )}
                            {c.status === 'rejected' && (
                                <div className="mt-2 bg-red-500/10 p-2 rounded text-xs border border-red-500/20">
                                    <p className="text-red-400 font-bold mb-1">Rejected:</p>
                                    <p className="text-slate-300">{c.reviewNote}</p>
                                    {!c.disputed && <button onClick={() => disputeClaim(c.id)} className="mt-1 text-slate-400 hover:text-white underline">Dispute Rejection</button>}
                                    {c.disputed && <span className="mt-1 block text-amber-500">Disputed - Under Admin Review</span>}
                                </div>
                            )}
                            {c.status === 'approved' && (
                                <div className="mt-2 space-y-1">
                                    <div className="text-violet-400 text-xs font-bold font-display">+{c.xpAwarded} XP Earned</div>
                                    {c.smartScoreMeta?.reason && (
                                        <div className="text-[11px] text-slate-300">Reason: {c.smartScoreMeta.reason}</div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                    {claims.length === 0 && !loading && <EmptyState icon="📂" message="No claims submitted yet." />}
                </div>
            </div>
        </div>
    );
}

// ─── 2. Admin & Contributor Claims Review ────────────────────────
export function AdminClaimsReview() {
    const { show } = useToast();
    const [claims, setClaims] = useState([]);
    const [loading, setLoading] = useState(true);

    const [selectedClaim, setSelectedClaim] = useState(null);
    const [xpAward, setXpAward] = useState(100);
    const [reason, setReason] = useState('');
    const [actionBusy, setActionBusy] = useState(false);
    const [smartPreview, setSmartPreview] = useState(null);

    useEffect(() => {
        const q = query(collection(db, 'claims'), orderBy('submittedAt', 'desc'));
        const unsub = onSnapshot(q, snap => {
            setClaims(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const handleReview = async (action) => {
        if (action === 'rejected' && !reason.trim()) {
            show('Rejection requires a reason', 'error'); return;
        }
        setActionBusy(true);
        try {
            const reviewFn = httpsCallable(functions, 'reviewClaim');
            await reviewFn({ claimId: selectedClaim.id, action, reason, xpAmount: Number(xpAward) });
            show(`Claim ${action}!`, 'success');
            setSelectedClaim(null);
        } catch (e) {
            show(e.message, 'error');
        }
        setActionBusy(false);
    };

    const openReview = async (claim) => {
        setSelectedClaim(claim);
        setReason('');
        setXpAward(100);
        setSmartPreview(null);

        try {
            const preview = httpsCallable(functions, 'previewSmartScore');
            const baseXp = 100;
            const res = await preview({
                baseXp,
                effortHours: Number(claim.effortHours || 1),
                impactCount: Number(claim.impactCount || 1),
                targetUid: claim.submittedBy,
            });
            if (res?.data?.success) {
                setSmartPreview(res.data);
                setXpAward(Number(res.data.smartScore || baseXp));
            }
        } catch (_) {
            // Keep manual override behavior when preview service is unavailable.
        }
    };

    if (loading) return <Spinner />;

    return (
        <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-white">⚖️ Claims Review</h1>
            <div className="card overflow-x-auto">
                <table className="atc-table">
                    <thead><tr><th>User ID</th><th>Title</th><th>Type</th><th>Risk</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                        {claims.filter(c => c.status === 'pending' || c.disputed).map(c => (
                            <tr key={c.id}>
                                <td className="text-xs font-mono">{c.submittedBy.substring(0, 8)}...</td>
                                <td className="font-bold text-white">{c.title} {c.disputed && <span className="text-amber-500 ml-2">⚠️ Disputed</span>}</td>
                                <td>{c.type}</td>
                                <td>
                                    {c.antiCheat?.level === 'high' && <span className="text-[10px] font-bold px-2 py-1 rounded bg-red-500/20 text-red-300">HIGH</span>}
                                    {c.antiCheat?.level === 'medium' && <span className="text-[10px] font-bold px-2 py-1 rounded bg-amber-500/20 text-amber-300">MEDIUM</span>}
                                    {(!c.antiCheat || c.antiCheat?.level === 'low') && <span className="text-[10px] font-bold px-2 py-1 rounded bg-violet-500/20 text-violet-300">LOW</span>}
                                </td>
                                <td><StatusPill status={c.status} /></td>
                                <td><button onClick={() => openReview(c)} className="btn-secondary text-xs py-1 px-3">Review →</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <Modal open={!!selectedClaim} onClose={() => setSelectedClaim(null)} title="Review Contribution">
                {selectedClaim && (
                    <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
                        <div><strong className="text-white text-xs">Title:</strong> <p className="text-slate-300 text-sm">{selectedClaim.title}</p></div>
                        <div><strong className="text-white text-xs">Problem Faced:</strong> <p className="text-slate-300 text-sm">{selectedClaim.problemFaced}</p></div>
                        <div><strong className="text-white text-xs">How Overcame:</strong> <p className="text-slate-300 text-sm">{selectedClaim.howOvercome}</p></div>
                        <div><strong className="text-white text-xs">Measurable Result:</strong> <p className="text-slate-300 text-sm">{selectedClaim.result}</p></div>
                        <div><strong className="text-white text-xs">Effort (Hours):</strong> <p className="text-slate-300 text-sm">{selectedClaim.effortHours || 1}</p></div>
                        <div><strong className="text-white text-xs">Impact (Participants):</strong> <p className="text-slate-300 text-sm">{selectedClaim.impactCount || 1}</p></div>
                        {selectedClaim.proofURL && <div><a href={selectedClaim.proofURL} target="_blank" className="text-atc-gold text-xs underline">🔗 View Proof Document</a></div>}

                        {selectedClaim.antiCheat && selectedClaim.antiCheat.level !== 'low' && (
                            <div className="bg-red-500/10 border border-red-500/20 p-3 rounded">
                                <p className="text-xs font-bold text-red-300 uppercase tracking-widest">Anti-Cheat Alert: {selectedClaim.antiCheat.level}</p>
                                <p className="text-xs text-slate-300 mt-1">Signals: {(selectedClaim.antiCheat.reasons || []).join(', ') || 'N/A'}</p>
                            </div>
                        )}

                        {selectedClaim.aiEvidenceCheck && (
                            <div className={`p-3 rounded border ${selectedClaim.aiEvidenceCheck.level === 'high' ? 'bg-red-500/10 border-red-500/20' : selectedClaim.aiEvidenceCheck.level === 'medium' ? 'bg-amber-500/10 border-amber-500/20' : 'bg-violet-500/10 border-violet-500/20'}`}>
                                <p className="text-xs font-bold uppercase tracking-widest text-white">AI Proof-of-Skill Validator</p>
                                <p className="text-xs text-slate-300 mt-1">Risk: {String(selectedClaim.aiEvidenceCheck.level || 'low').toUpperCase()} • Score: {Number(selectedClaim.aiEvidenceCheck.score || 0)}</p>
                                <p className="text-xs text-slate-300">Domain Match: {selectedClaim.aiEvidenceCheck.domainMatch ? 'Yes' : 'No'}</p>
                                {Array.isArray(selectedClaim.aiEvidenceCheck.reasons) && selectedClaim.aiEvidenceCheck.reasons.length > 0 && (
                                    <p className="text-xs text-slate-400 mt-1">Signals: {selectedClaim.aiEvidenceCheck.reasons.slice(0, 6).join(', ')}</p>
                                )}
                            </div>
                        )}

                        <hr className="border-white/10 my-4" />

                        {smartPreview?.success && (
                            <div className="bg-violet-500/10 border border-violet-500/20 p-3 rounded">
                                <p className="text-xs font-bold text-violet-300 uppercase tracking-widest">Smart Score Suggestion</p>
                                <p className="text-sm text-white mt-1">Suggested XP: <span className="font-bold text-violet-300">{smartPreview.smartScore}</span></p>
                                <p className="text-xs text-slate-300">Multiplier: {smartPreview.multiplier}x</p>
                                {smartPreview.reason && <p className="text-xs text-slate-200 mt-1">Reason: {smartPreview.reason}</p>}
                            </div>
                        )}

                        <div className="bg-white/5 p-4 rounded-xl space-y-4">
                            <div>
                                <label className="form-label">Action Reason / Feedback Note</label>
                                <textarea className="form-input h-16" value={reason} onChange={e => setReason(e.target.value)} placeholder="If rejecting, tell them why. If approving, say 'Great job!'" />
                            </div>
                            <div className="flex gap-4 items-end">
                                <div className="flex-1">
                                    <label className="form-label">Award amount (XP)</label>
                                    <input type="number" className="form-input" value={xpAward} onChange={e => setXpAward(e.target.value)} />
                                </div>
                                <div className="flex gap-2">
                                    <button disabled={actionBusy} onClick={() => handleReview('rejected')} className="bg-red-500/20 text-red-400 px-4 py-2 rounded font-bold hover:bg-red-500/30">Reject</button>
                                    <button disabled={actionBusy} onClick={() => handleReview('approved')} className="bg-violet-500/20 text-violet-400 px-4 py-2 rounded font-bold hover:bg-violet-500/30">Approve</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}

