import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Spinner, EmptyState, TierBadge, Avatar, ParticleCanvas, useToast } from './UI';
import { db, functions } from '../firebase';
import { doc, updateDoc, arrayUnion, arrayRemove, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

export const MASTER_BADGES = {
    'first_step': { name: 'First Step', icon: '🚶‍♂️', desc: 'Attended your first event.' },
    'hackathon_finisher': { name: 'Hackathon Finisher', icon: '🏆', desc: 'Conquered the 24-hour club hackathon.' },
    'blogger': { name: 'Blogger', icon: '✍️', desc: 'Published your first approved blog.' },
    'consistent': { name: 'Consistent', icon: '🔥', desc: 'Achieved a 3-event streak.' },
    'domain_master': { name: 'Domain Master', icon: '🧠', desc: 'Contributed 5 approved domain claims.' },
    'silver_achiever': { name: 'Silver Achiever', icon: '🥈', desc: 'Reached the Silver Tier.' },
    'gold_pro': { name: 'Gold Pro', icon: '🥇', desc: 'Reached the Gold Tier.' },
    'coin_spender': { name: 'Coin Spender', icon: '💰', desc: 'Used your ATC Coins for a discount.' },
    'mission_event_sprinter': { name: 'Event Sprinter', icon: '🏃', desc: 'Completed mission: Attend 2 events in a week.' },
    'mission_inquisitor': { name: 'Inquisitor', icon: '❓', desc: 'Completed mission: Ask 3 questions in a week.' },
    'mission_activity_captain': { name: 'Activity Captain', icon: '🧭', desc: 'Completed mission: Organize 1 activity in a week.' },
};

export function MissionsPage() {
    const { show } = useToast();
    const [missions, setMissions] = useState([]);
    const [weekKey, setWeekKey] = useState('');
    const [loading, setLoading] = useState(true);
    const [claimingId, setClaimingId] = useState(null);

    const loadMissions = async () => {
        setLoading(true);
        try {
            const getMyMissions = httpsCallable(functions, 'getMyMissions');
            const res = await getMyMissions();
            setMissions(res.data?.missions || []);
            setWeekKey(res.data?.weekKey || '');
        } catch (err) {
            console.error(err);
            show('Failed to load missions', 'error');
        }
        setLoading(false);
    };

    useEffect(() => {
        loadMissions();
    }, []);

    const claimReward = async (missionId) => {
        setClaimingId(missionId);
        try {
            const claimMissionReward = httpsCallable(functions, 'claimMissionReward');
            await claimMissionReward({ missionId });
            await loadMissions();
            show('Mission reward claimed!', 'success');
        } catch (err) {
            console.error(err);
            show(err.message, 'error');
        }
        setClaimingId(null);
    };

    if (loading) {
        return <div className="p-8"><Spinner /></div>;
    }

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">🎯 Weekly Missions</h1>
                <p className="text-slate-400 text-sm mt-1">We guide students with missions instead of expecting random participation.</p>
                {weekKey && <p className="text-xs text-slate-500 mt-1">Mission Cycle: {weekKey}</p>}
            </div>

            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {missions.map((mission) => {
                    const progressPct = Math.min(100, Math.round((mission.progress / mission.target) * 100));
                    return (
                        <div key={mission.id} className="card space-y-4 border border-white/10">
                            <div>
                                <h3 className="font-bold text-white">{mission.title}</h3>
                                <p className="text-xs text-slate-400 mt-1">{mission.description}</p>
                            </div>

                            <div className="space-y-2">
                                <div className="flex justify-between text-xs font-bold">
                                    <span className="text-slate-400">Progress</span>
                                    <span className="text-violet-400">{mission.progress} / {mission.target}</span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                                    <div className="h-full bg-gradient-to-r from-violet-400 to-purple-500" style={{ width: `${progressPct}%` }} />
                                </div>
                            </div>

                            <div className="text-xs text-slate-300">
                                Reward: <span className="text-violet-300 font-bold">+{mission.rewardXp} XP</span> + <span className="text-amber-300 font-bold">Badge</span>
                            </div>

                            {!mission.completed && (
                                <button disabled className="btn-secondary w-full justify-center opacity-70">In Progress</button>
                            )}
                            {mission.completed && !mission.claimed && (
                                <button onClick={() => claimReward(mission.id)} disabled={claimingId === mission.id} className="btn-primary w-full justify-center">
                                    {claimingId === mission.id ? <Spinner size="sm" /> : 'Claim Reward'}
                                </button>
                            )}
                            {mission.claimed && (
                                <button disabled className="btn-secondary w-full justify-center border-violet-500/30 text-violet-300">Claimed ✓</button>
                            )}
                        </div>
                    );
                })}
            </div>

            {missions.length === 0 && <EmptyState icon="🎯" title="No missions yet" message="Your mission board will appear here." />}
        </div>
    );
}

// ─── Badge Unlock Overlay ──────────────────────────────────────
export function BadgeUnlockOverlay() {
    const { user, profile } = useAuth();
    const [currentBadge, setCurrentBadge] = useState(null);

    useEffect(() => {
        const nextBadge = profile?.pendingBadges?.[0] || null;
        setCurrentBadge(nextBadge);
    }, [profile]);

    const claimBadge = async () => {
        if (!user || !currentBadge) return;
        try {
            await updateDoc(doc(db, 'users', user.uid), {
                pendingBadges: arrayRemove(currentBadge),
                badgesEarned: arrayUnion(currentBadge)
            });
        } catch (e) {
            console.error("Failed to claim badge:", e);
        }
    };

    if (!currentBadge) return null;

    const badgeDef = MASTER_BADGES[currentBadge] || { name: 'Mystery Badge', icon: '❓', desc: 'You unlocked a secret.' };

    return (
        <div className="fixed inset-0 z-[9999] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center animate-fade-in">
            <ParticleCanvas className="opacity-60" />
            <div className="relative z-10 flex flex-col items-center text-center max-w-sm px-6">
                <div className="w-32 h-32 bg-atc-gold/20 rounded-full border-4 border-atc-gold shadow-[0_0_50px_rgba(255,214,0,0.4)] flex items-center justify-center text-6xl mb-6 animate-bounce-soft">
                    {badgeDef.icon}
                </div>
                <div className="uppercase tracking-[0.2em] font-bold text-atc-gold text-xs mb-2">Achievement Unlocked!</div>
                <h1 className="font-display text-4xl font-black text-white mb-4 text-glow">{badgeDef.name}</h1>
                <p className="text-slate-300 text-sm mb-8">{badgeDef.desc}</p>
                <button onClick={claimBadge} className="btn-primary w-full py-4 text-base tracking-widest shadow-[0_0_20px_rgba(255,214,0,0.3)] border-atc-gold">
                    CLAIM BADGE
                </button>
            </div>
        </div>
    );
}

// ─── Badges Page ───────────────────────────────────────────────
export function BadgesPage() {
    const { profile } = useAuth();
    const earnedObj = (profile?.badgesEarned || []).reduce((acc, b) => ({ ...acc, [b]: true }), {});

    return (
        <div className="space-y-6">
            <h1 className="font-display text-2xl font-bold text-white">🏆 Badges & Achievements</h1>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {Object.entries(MASTER_BADGES).map(([id, badge]) => {
                    const earned = earnedObj[id];
                    return (
                        <div key={id} className={`card text-center flex flex-col items-center justify-center h-48 border transition-all ${earned ? 'border-atc-gold shadow-[0_0_15px_rgba(255,214,0,0.1)]' : 'border-white/5 opacity-50 grayscale'}`}>
                            <div className="text-4xl mb-3">{badge.icon}</div>
                            <h3 className="font-bold text-white text-sm">{badge.name}</h3>
                            <p className="text-xs text-slate-400 mt-2">{badge.desc}</p>
                            {earned && <div className="mt-3 text-[9px] font-bold text-atc-gold bg-atc-gold/10 px-2 py-1 rounded">UNLOCKED</div>}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// ─── Leaderboard Page ──────────────────────────────────────────
export function LeaderboardManager() {
    const { profile } = useAuth();
    const [view, setView] = useState('dept'); // 'dept' | 'college'
    const [leaders, setLeaders] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!profile?.department && view === 'dept') {
            setLeaders([]);
            setLoading(false);
            return;
        }

        const docId = view === 'dept' ? `dept_${profile.department}` : 'college';
        const unsub = onSnapshot(doc(db, 'leaderboards', docId), snap => {
            if (snap.exists()) {
                setLeaders(snap.data().rankings || []);
            } else {
                setLeaders([]);
            }
            setLoading(false);
        });
        return () => unsub();
    }, [view, profile]);

    return (
        <div className="space-y-6 max-w-4xl">
            <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4">
                <div>
                    <h1 className="font-display text-2xl font-bold text-white">◈ Leaderboard</h1>
                    <p className="text-slate-400 text-sm mt-1">Updates every 24 hours based on Total Contribution Score (XP).</p>
                </div>
                <div className="flex bg-white/5 p-1 rounded-xl border border-white/10 w-fit">
                    <button onClick={() => setView('dept')} className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${view === 'dept' ? 'bg-atc-violet text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>
                        My Department
                    </button>
                    <button onClick={() => setView('college')} className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${view === 'college' ? 'bg-atc-violet text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>
                        College Wide
                    </button>
                </div>
            </div>

            <div className="card overflow-hidden p-0">
                {loading ? <div className="p-8 text-center"><Spinner /></div> : (
                    <table className="atc-table w-full">
                        <thead><tr><th>Rank</th><th>Student</th><th>Department</th><th>XP Score</th><th>Tier</th></tr></thead>
                        <tbody>
                            {leaders.map(l => (
                                <tr key={l.uid} className={l.uid === profile?.uid ? 'bg-atc-violet/10 border border-atc-violet/30' : ''}>
                                    <td className={`font-display font-black text-xl w-16 text-center ${l.rank <= 3 ? 'text-atc-gold' : 'text-slate-400'}`}>
                                        #{l.rank}
                                    </td>
                                    <td>
                                        <div className="flex flex-col">
                                            <span className="font-bold text-white text-sm">{l.name} {l.uid === profile?.uid && '(You)'}</span>
                                            {l.streak >= 3 && <span className="text-[10px] text-amber-500 font-bold mt-0.5">🔥 {l.streak} Streak</span>}
                                        </div>
                                    </td>
                                    <td className="text-slate-400 text-xs font-bold">{l.dept}</td>
                                    <td className="font-display font-bold text-purple-400">{Number(l.xp).toLocaleString()}</td>
                                    <td><TierBadge tier={l.tier} /></td>
                                </tr>
                            ))}
                            {leaders.length === 0 && <tr><td colSpan={5} className="text-center text-slate-500 py-8">Leaderboard populating tonight...</td></tr>}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}

// ─── Profile Streak UI (Extract) ───────────────────────────────
export function StreakDisplay({ streakCount }) {
    if (!streakCount) return <p className="text-xs text-slate-500">No active event streak.</p>;
    return (
        <div className="flex items-center gap-2 border border-amber-500/30 bg-amber-500/10 px-3 py-2 rounded-xl text-amber-500 w-fit">
            <span className="text-xl">🔥</span>
            <div className="flex flex-col">
                <span className="text-xs font-bold uppercase tracking-wider">Consistency Indicator</span>
                <span className="font-display font-black">{streakCount} Streak!</span>
            </div>
        </div>
    );
}
