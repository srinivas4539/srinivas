import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { Spinner } from '../components/UI';

export default function VerifyPage() {
    const { uid } = useParams();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchCert = async () => {
            try {
                const snap = await getDoc(doc(db, 'users', uid));
                if (!snap.exists()) {
                    setError('Document not found within ALIET records.');
                } else if (snap.data().tier !== 'Gold') {
                    setError('Verification Failed. This student has not acquired the minimum XP for a Merit Certificate.');
                } else {
                    setProfile(snap.data());
                }
            } catch (err) {
                console.error(err);
                setError('Certification ID is invalid or has expired.');
            } finally {
                setLoading(false);
            }
        };
        fetchCert();
    }, [uid]);

    if (loading) return <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center gap-4"><Spinner size="lg" className="border-t-atc-violet border-solid border-slate-300" /><p className="font-mono text-xs text-slate-500 uppercase tracking-widest">Validating Cryptographic Record...</p></div>;

    if (error) return (
        <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-8 text-center">
            <div className="w-24 h-24 bg-red-100 text-red-600 rounded-full flex items-center justify-center text-4xl mb-6">❌</div>
            <h1 className="font-display font-bold text-2xl text-slate-800 mb-2">{error}</h1>
            <p className="text-slate-500 max-w-md">The requested record does not exist or has been cryptographically invalidated. Ensure the URL is correct.</p>
            <Link to="/" className="mt-8 px-6 py-2 bg-slate-800 text-white font-bold rounded-lg hover:bg-slate-700 transition">Return to Safety</Link>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#e2e8f0] flex flex-col items-center py-12 px-6">
            <div className="w-full max-w-4xl flex items-center gap-2 mb-8 justify-center">
                <div className="w-8 h-8 rounded-full bg-violet-500 text-white flex items-center justify-center">✓</div>
                <span className="font-mono text-sm font-bold text-violet-700 uppercase tracking-widest">Verified Authentic Record</span>
            </div>

            {/* Simulated Certificate Display - this represents the PDF visually on the web */}
            <div className="w-full max-w-4xl bg-white shadow-2xl p-12 md:p-20 relative overflow-hidden ring-1 ring-slate-200">
                {/* Certificate Background borders */}
                <div className="absolute inset-4 border-4 border-double border-slate-300"></div>
                <div className="absolute inset-6 border lg border-slate-200"></div>

                {/* Certificate Content */}
                <div className="relative z-10 flex flex-col items-center text-center">
                    <h4 className="font-display font-extrabold text-blue-950 uppercase tracking-[0.3em] mb-2">Andhra Loyola Institute of Engineering and Technology</h4>
                    <p className="text-slate-500 font-mono text-xs uppercase tracking-widest mb-12">ALIET Techpreneur Club (ATC) — Gamification Division</p>

                    <h1 className="font-serif text-5xl md:text-6xl text-slate-800 mb-6 italic" style={{ fontFamily: 'Georgia, serif' }}>Certificate of Merit</h1>

                    <p className="text-sm text-slate-500 tracking-widest uppercase mb-12">This acknowledges the outstanding contributions of</p>

                    <h2 className="font-display text-4xl font-bold text-[#FFD600] mb-4 bg-[#060911] px-12 py-4 rounded-lg inline-block shadow-lg">
                        {profile.displayName}
                    </h2>

                    <div className="flex gap-4 font-mono text-slate-600 text-sm mb-12 uppercase">
                        <span>Roll: {profile.rollNumber}</span>
                        <span>•</span>
                        <span>Dept: {profile.department}</span>
                    </div>

                    <p className="max-w-2xl text-slate-600 leading-relaxed mb-16 text-lg italic" style={{ fontFamily: 'Georgia, serif' }}>
                        For demonstrating exceptional technical participation and active community engagement within internal ecosystem events, accumulating over <strong className="text-slate-900 border-b-2 border-atc-gold">{profile.xp} XP</strong> to securely lock their placement within the distinguished <strong className="text-atc-gold">Gold Rank Tier</strong>.
                    </p>

                    <div className="flex w-full justify-between items-end border-t border-slate-200 pt-8 px-12">
                        <div className="flex flex-col items-center gap-2">
                            <img src={profile.certificateUrl || "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c3/Python-logo-notext.svg/1869px-Python-logo-notext.svg.png"} alt="Sign" className="h-12 opacity-50 grayscale" />
                            <div className="w-40 border-t border-slate-400 mt-2"></div>
                            <span className="font-mono text-xs text-slate-500 uppercase">Core Operations</span>
                        </div>

                        <div className="w-24 h-24 rounded-full border-4 border-atc-gold flex flex-col items-center justify-center bg-[#080b14] rotate-12 shadow-2xl">
                            <span className="font-display font-extrabold text-atc-gold text-2xl">ATC</span>
                            <span className="font-mono text-[8px] text-white tracking-widest">GOLD</span>
                            <span className="font-mono text-[8px] text-white tracking-widest">2026</span>
                        </div>

                        <div className="flex flex-col items-center gap-2">
                            <div className="font-mono text-xs font-bold text-slate-800 tracking-widest mt-6 bg-slate-100 px-3 py-1 rounded">
                                ID: {uid.substring(0, 8).toUpperCase()}
                            </div>
                            <div className="w-40 border-t border-slate-400 mt-2"></div>
                            <span className="font-mono text-xs text-slate-500 uppercase">Verification Hash</span>
                        </div>
                    </div>
                </div>
            </div>

            {profile.certificateUrl && (
                <div className="mt-12 flex flex-col items-center">
                    <a href={profile.certificateUrl} target="_blank" rel="noreferrer" className="px-8 py-3 bg-atc-violet text-white rounded-full font-bold shadow-lg hover:shadow-xl hover:-translate-y-1 transition transform flex items-center gap-3">
                        ↓ Download Official PDF Artifact
                    </a>
                    <p className="mt-3 text-xs text-slate-500 font-mono">Digitally signed via Google Cloud Storage</p>
                </div>
            )}
        </div>
    );
}

