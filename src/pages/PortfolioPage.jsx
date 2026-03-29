import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { Spinner, TierBadge } from '../components/UI';
import { AnimatedProfileHeader, AnimatedProfileCard } from '../components/AnimatedProfileAvatar';

export default function PortfolioPage() {
    const { uid } = useParams();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchPortfolio = async () => {
            try {
                const snap = await getDoc(doc(db, 'users', uid));
                if (!snap.exists()) {
                    setError('Student portfolio not found.');
                } else {
                    setProfile(snap.data());
                }
            } catch (err) {
                console.error(err);
                setError('Failed to load portfolio.');
            } finally {
                setLoading(false);
            }
        };
        fetchPortfolio();
    }, [uid]);

    if (loading) return <div className="min-h-screen bg-[#060911] flex items-center justify-center"><Spinner size="lg" /></div>;
    if (error) return <div className="min-h-screen bg-[#060911] flex flex-col items-center justify-center"><h1 className="text-white text-xl">{error}</h1><Link to="/" className="text-atc-gold mt-4 hover:underline">Return Home</Link></div>;

    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-[#060911] p-8 md:p-12 relative overflow-hidden">
            {/* Background elements */}
            <div className="absolute top-[-100px] right-[-100px] w-96 h-96 bg-atc-violet/10 blur-[100px] rounded-full pointer-events-none" />
            <div className="absolute bottom-[-100px] left-[-100px] w-80 h-80 bg-atc-gold/10 blur-[80px] rounded-full pointer-events-none" />

            <div className="max-w-4xl mx-auto space-y-8 relative z-10">
                {/* Animated Profile Card Header */}
                <AnimatedProfileCard 
                    profile={profile}
                    stats={{
                        rank: '#42',
                        eventsAttended: profile.eventsAttended || 0,
                        claims: profile.claimsSubmitted || 0
                    }}
                />

                <div className="grid md:grid-cols-2 gap-6">
                    <div className="card bg-white/5 border-white/10">
                        <h2 className="text-lg font-display font-bold text-white mb-4">About Me</h2>
                        <p className="text-slate-300 leading-relaxed text-sm">{profile.bio || "This student hasn't written a bio yet."}</p>

                        <div className="mt-6">
                            <h3 className="text-[10px] uppercase text-slate-500 font-bold mb-3 tracking-widest">Interests & Domains</h3>
                            <div className="flex flex-wrap gap-2">
                                <span className="bg-atc-violet/20 border border-atc-violet/40 text-purple-300 text-xs px-3 py-1 rounded-full font-mono">{profile.domain || 'Tech'}</span>
                                {profile.interests?.map(i => (
                                    <span key={i} className="bg-white/5 border border-white/10 text-slate-300 text-xs px-3 py-1 rounded-full font-mono">{i}</span>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="card bg-white/5 border-white/10">
                        <h2 className="text-lg font-display font-bold text-white mb-4">Milestones & Activity</h2>
                        <div className="space-y-4">
                            <div className="flex justify-between p-3 bg-black/30 rounded-xl border border-white/5">
                                <span className="text-slate-400 text-sm">🔥 Longest Streak</span>
                                <span className="font-bold text-white">{profile.streakCount || 0}</span>
                            </div>
                            <div className="flex justify-between p-3 bg-black/30 rounded-xl border border-white/5">
                                <span className="text-slate-400 text-sm">📚 Events Attended</span>
                                <span className="font-bold text-white">{profile.eventsAttended || 0}</span>
                            </div>
                            <div className="flex justify-between p-3 bg-black/30 rounded-xl border border-white/5">
                                <span className="text-slate-400 text-sm">💡 Contributions</span>
                                <span className="font-bold text-white">{profile.claimsSubmitted || 0}</span>
                            </div>
                            <div className="flex justify-between p-3 bg-black/30 rounded-xl border border-white/5">
                                <span className="text-slate-400 text-sm">🏅 Badges Earned</span>
                                <span className="font-bold text-atc-gold">{profile.badgesEarned?.length || 0}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="card bg-white/5 border-white/10">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-lg font-display font-bold text-white">Earned Badges</h2>
                        <span className="text-xs font-mono text-atc-gold bg-atc-gold/10 px-3 py-1 rounded-full border border-atc-gold/20">Verified Record</span>
                    </div>
                    <div className="flex flex-wrap gap-4">
                        {profile.badgesEarned?.length > 0 ? profile.badgesEarned.map(b => (
                            <div key={b} className="flex items-center gap-2 bg-[#080b14] border border-atc-gold/20 px-4 py-2 rounded-xl shadow-lg">
                                <span className="text-xl">🎯</span>
                                <span className="text-sm font-semibold text-atc-gold">{b}</span>
                            </div>
                        )) : (
                            <p className="text-slate-500 text-sm">No badges to display yet.</p>
                        )}
                    </div>
                </div>

                {profile.certificateUrl && (
                    <div className="card bg-gradient-to-r from-atc-gold/10 to-transparent border-atc-gold/20 flex justify-between items-center">
                        <div>
                            <h2 className="text-lg font-display font-bold text-white mb-1">🏅 Gold Merit Certificate</h2>
                            <p className="text-slate-400 text-sm">This student has achieved Gold status globally.</p>
                        </div>
                        <a href={`/verify/${uid}`} className="btn-primary">View Validity</a>
                    </div>
                )}
            </div>

            <div className="text-center mt-12">
                <Link to="/" className="text-slate-500 hover:text-white text-xs font-mono transition-colors">Powered by ATC Portal</Link>
            </div>
        </div>
    );
}
