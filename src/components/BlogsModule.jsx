import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast, Modal, Spinner, EmptyState, StatusPill, Avatar } from './UI';
import { db, functions } from '../firebase';
import { collection, query, where, getDocs, onSnapshot, orderBy, addDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

// A native un-styled content editable div for rich text pseudo-editor
function NativeRichText({ value, onChange }) {
    return (
        <div className="border border-white/10 rounded bg-[#080b14] overflow-hidden focus-within:border-atc-violet">
            <div className="bg-white/5 border-b border-white/10 p-2 flex gap-2">
                <button onClick={() => document.execCommand('bold')} className="text-white text-xs px-2 bg-white/10 rounded">B</button>
                <button onClick={() => document.execCommand('italic')} className="text-white text-xs px-2 bg-white/10 rounded">I</button>
                <button onClick={() => document.execCommand('formatBlock', false, 'H3')} className="text-white text-xs px-2 bg-white/10 rounded">H3</button>
            </div>
            <div
                contentEditable
                className="p-4 text-slate-200 outline-none h-48 overflow-y-auto"
                onBlur={e => onChange(e.currentTarget.innerHTML)}
                dangerouslySetInnerHTML={{ __html: value }}
            />
        </div>
    );
}

// ─── 1. Student Blogs Publishing Flow ────────────────────────────
export function StudentBlogsPage() {
    const { user } = useAuth();
    const { show } = useToast();
    const [blogs, setBlogs] = useState([]);
    const [loading, setLoading] = useState(true);

    const [form, setForm] = useState({ title: '', content: '', coverImageURL: '' });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!user) return;
        const q = query(collection(db, 'blogs'), where('authorUid', '==', user.uid));
        const unsub = onSnapshot(q, snap => {
            setBlogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, [user]);

    const submitBlog = async () => {
        if (!form.title || !form.content) { show('Title and Content required', 'error'); return; }
        setSubmitting(true);
        try {
            await addDoc(collection(db, 'blogs'), {
                ...form,
                authorUid: user.uid,
                status: 'pending_review',
                createdAt: new Date(),
            });
            show('Blog submitted for review. Once approved, you earn +75 XP!', 'success');
            setForm({ title: '', content: '', coverImageURL: '' });
        } catch (err) {
            show(err.message, 'error');
        }
        setSubmitting(false);
    };

    return (
        <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-white">✍️ Publish Blog</h1>
            <div className="grid lg:grid-cols-2 gap-5">
                <div className="card space-y-4">
                    <div>
                        <label className="form-label">Blog Title</label>
                        <input className="form-input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Mastering Next.js Server Components" />
                    </div>
                    <div>
                        <label className="form-label">Cover Image URL (Optional)</label>
                        <input className="form-input" type="url" value={form.coverImageURL} onChange={e => setForm({ ...form, coverImageURL: e.target.value })} />
                    </div>
                    <div>
                        <label className="form-label">Rich Content</label>
                        <NativeRichText value={form.content} onChange={val => setForm({ ...form, content: val })} />
                    </div>
                    <button onClick={submitBlog} disabled={submitting} className="btn-primary w-full py-3 text-sm">
                        {submitting ? <Spinner size="sm" /> : 'Submit Blog for Review →'}
                    </button>
                    <p className="text-[10px] text-slate-500 text-center">Approved blogs will be visible publicly on the ATC Web Portal.</p>
                </div>

                <div className="card">
                    <h3 className="font-bold text-white text-sm mb-4">My Submitted Works</h3>
                    <div className="space-y-3 max-h-[500px] overflow-y-auto">
                        {loading ? <Spinner /> : blogs.map(b => (
                            <div key={b.id} className="p-3 bg-white/5 rounded border border-white/10">
                                <div className="flex justify-between">
                                    <h4 className="font-bold text-white text-sm">{b.title}</h4>
                                    <StatusPill status={b.status === 'pending_review' ? 'pending' : b.status} />
                                </div>
                                {b.status === 'rejected' && <p className="text-xs text-red-400 mt-2">Rejection reason: {b.reviewNote}</p>}
                                {b.status === 'approved' && <p className="text-xs text-violet-400 mt-2 font-bold">+75 XP Awarded</p>}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ─── 2. Admin Blog Review ──────────────────────────────────────────
export function AdminBlogsReview() {
    const { show } = useToast();
    const [blogs, setBlogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedBlog, setSelectedBlog] = useState(null);
    const [reason, setReason] = useState('');
    const [actionBusy, setActionBusy] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'blogs'), orderBy('createdAt', 'desc'));
        const unsub = onSnapshot(q, snap => {
            setBlogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const handleReview = async (action) => {
        if (action === 'rejected' && !reason) { show('Need reason', 'error'); return; }
        setActionBusy(true);
        try {
            const reviewFn = httpsCallable(functions, 'reviewBlog');
            await reviewFn({ blogId: selectedBlog.id, action, reason });
            show(`Blog ${action}.`, 'success');
            setSelectedBlog(null);
        } catch (e) {
            show(e.message, 'error');
        }
        setActionBusy(false);
    };

    if (loading) return <Spinner />;

    const pendings = blogs.filter(b => b.status === 'pending_review');

    return (
        <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-white">📰 Blog Review Queue</h1>

            <div className="card">
                <table className="atc-table">
                    <thead><tr><th>Author ID</th><th>Title</th><th>Status</th><th>Review</th></tr></thead>
                    <tbody>
                        {pendings.map(b => (
                            <tr key={b.id}>
                                <td className="font-mono text-xs">{b.authorUid.substring(0, 8)}...</td>
                                <td className="font-bold text-white">{b.title}</td>
                                <td><StatusPill status="pending" /></td>
                                <td><button onClick={() => setSelectedBlog(b)} className="btn-secondary py-1 px-3 text-xs">Read Article →</button></td>
                            </tr>
                        ))}
                        {pendings.length === 0 && <tr><td colSpan={4} className="text-center text-slate-500">No pending blogs</td></tr>}
                    </tbody>
                </table>
            </div>

            {selectedBlog && (
                <Modal open={true} onClose={() => setSelectedBlog(null)} title={selectedBlog.title}>
                    <div className="space-y-4">
                        {selectedBlog.coverImageURL && <img src={selectedBlog.coverImageURL} className="w-full h-32 object-cover rounded-xl" />}
                        <div className="p-4 bg-white/5 rounded-xl border border-white/10 prose prose-invert max-w-none text-sm max-h-[50vh] overflow-y-auto" dangerouslySetInnerHTML={{ __html: selectedBlog.content }} />

                        <div className="flex gap-4 items-end mt-4">
                            <div className="flex-1">
                                <label className="form-label">Review Note / Rejection Reason</label>
                                <input className="form-input" value={reason} onChange={e => setReason(e.target.value)} />
                            </div>
                            <div className="flex gap-2">
                                <button onClick={() => handleReview('rejected')} disabled={actionBusy} className="bg-red-500/20 text-red-400 px-4 py-2 font-bold rounded">Reject</button>
                                <button onClick={() => handleReview('approved')} disabled={actionBusy} className="bg-violet-500/20 text-violet-400 px-4 py-2 font-bold rounded">Approve (+75 XP)</button>
                            </div>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

// ─── 3. Public ATC Blog Feed (Bonus view) ──────────────────────────
export function PublicBlogFeed() {
    const [blogs, setBlogs] = useState([]);
    useEffect(() => {
        const q = query(collection(db, 'blogs'), where('status', '==', 'approved'));
        getDocs(q).then(snap => setBlogs(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    }, []);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">ATC Blogs</h1>
                <p className="text-slate-400 text-sm mt-1">Discover thought leadership from ALIET innovators.</p>
            </div>
            <div className="grid md:grid-cols-2 gap-6">
                {blogs.map(b => (
                    <div key={b.id} className="card-hover">
                        {b.coverImageURL && <img src={b.coverImageURL} className="w-full h-40 object-cover rounded-t-xl mb-4" />}
                        <h3 className="font-display font-bold text-lg text-white mb-2">{b.title}</h3>
                        <div className="text-slate-400 text-sm line-clamp-3 mb-4" dangerouslySetInnerHTML={{ __html: b.content }}></div>
                        <div className="text-xs font-mono text-atc-gold">Author UID: {b.authorUid.substring(0, 8)}...</div>
                    </div>
                ))}
            </div>
        </div>
    )
}

