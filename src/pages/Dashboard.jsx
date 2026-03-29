import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, orderBy, onSnapshot, getDocs, where, limit, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, functions } from '../firebase/config';
import { httpsCallable } from 'firebase/functions';
import { useAuth } from '../context/AuthContext';
import {
    Users, Award, Calendar, BookOpen, UserCircle, LogOut,
    Settings, ChevronRight, Search, Plus, ThumbsUp, Zap,
    Trophy, Star, Shield, Filter, MoreVertical, X,
    GraduationCap, LayoutDashboard, Database, HardDrive, QrCode,
    Share2
} from 'lucide-react';
import { Spinner, Modal, Badge, Avatar, useToast } from '../components/UI';
import { StudentClaimsPage, AdminClaimsReview } from '../components/ClaimsModule';
import { AdminCommandCenter, AdminUserManagement, AdminAnalytics, AdminConfiguration, AdminAuditLogs, AdminCertificateManager, AdminRecruitmentMode } from '../components/AdminModule';
import { EventsBrowser, MyEventsPage, StudentCheckInScanner, QRScanner, AdminEventManager } from '../components/EventsModule';
import { StudentBlogsPage, AdminBlogsReview } from '../components/BlogsModule';
import { MissionsPage } from '../components/GamificationModule';
import { EagleMascot, CelebrationAnimation, StreakCounter, AchievementBadge, EncouragementPopup } from '../components/EagleMascot';
import { LevelUpAlert, DuolingoProgressBar, EngagingCard, XPGainAnimation } from '../components/DuolingoAnimations';
import { SnapchatStreakBanner, StreakReminderCard, StreakMilestoneAlert, StreakLeaderboard, DailyStreakChecklist } from '../components/StreakSystem';
import { AnimatedProfileAvatar } from '../components/AnimatedProfileAvatar';
import ScrollReveal from '../components/ScrollReveal';
import Aurora from '../components/Aurora';
import ScrollFloat from '../components/ScrollFloat';
import SplashCursor from '../components/SplashCursor';
import ColorBends from '../components/ColorBends';
import { getLeadershipCandidates } from '../services/leadership';

// ── Dashboard Shell ───────────────────────────────────────────

export default function Dashboard({ defaultTab = 'home' }) {
    const { user, role, profile, logout } = useAuth();
    const [activeTab, setActiveTab] = useState(defaultTab);
    const [isSidebarOpen, setSidebarOpen] = useState(true);
    const navigate = useNavigate();

    // Check permissions
    useEffect(() => {
        if (!user) navigate('/');
    }, [user, navigate]);

    const handleLogout = async () => {
        try {
            await logout();
            navigate('/');
        } catch (err) {
            console.error(err);
        }
    };

    const isAdmin = role === 'admin';
    const adminOnlyTabs = new Set([
        'admin-scanner',
    ]);

    const renderPage = () => {
        if (adminOnlyTabs.has(activeTab) && !isAdmin) {
            return (
                <div className="p-8 rounded-2xl border border-red-500/20 bg-red-500/5 max-w-2xl">
                    <h3 className="text-lg font-bold text-red-300">Access restricted</h3>
                    <p className="text-sm text-slate-300 mt-2">This section is available only for admin users.</p>
                </div>
            );
        }

        switch (activeTab) {
            case 'home': return isAdmin ? <EventsPage /> : <StudentHome onNavigate={setActiveTab} />;
            case 'leaderboard': return <Leaderboard />;
            case 'admin-scanner': return <QRScanner fullScreen={true} />;
            case 'events': return <EventsPage />;
            case 'blogs': return isAdmin ? <AdminBlogsReview /> : <StudentBlogsPage />;
            case 'profile': return <UserProfile />;
            case 'claims': return <StudentClaimsPage />;
            case 'missions': return <MissionsPage />;
            default: return <div className="p-12 text-slate-500">Feature under construction...</div>;
        }
    };

    return (
        <div className="flex h-screen bg-[#05080f] overflow-hidden text-slate-200">
            {/* ── Sidebar ── */}
            <aside className={`relative z-30 flex flex-col glass-panel border-r border-white/5 transition-all duration-500 ${isSidebarOpen ? 'w-72' : 'w-20'}`}>
                <div className="p-6 flex items-center gap-4 border-b border-white/5">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-atc-violet to-purple-400 flex items-center justify-center shadow-lg shadow-atc-violet/20 flex-shrink-0 cursor-pointer" onClick={() => setSidebarOpen(!isSidebarOpen)}>
                        <span className="text-white font-extrabold text-lg transition-transform group-hover:scale-110">A</span>
                    </div>
                    {isSidebarOpen && (
                        <div>
                            <h1 className="font-display font-bold text-lg leading-tight tracking-tight">ATC <span className="text-atc-violet">Portal</span></h1>
                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{role}</p>
                        </div>
                    )}
                </div>

                <nav className="flex-1 px-3 py-6 space-y-2 overflow-y-auto custom-scrollbar">
                    <NavItem id="home" icon={<LayoutDashboard size={20} />} label="Overview" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />
                    <NavItem id="leaderboard" icon={<Trophy size={20} />} label="Leaderboard" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />

                    <div className={`mt-8 px-4 mb-2 text-[10px] font-bold text-slate-600 uppercase tracking-[0.2em] ${!isSidebarOpen && 'hidden'}`}>Discovery</div>
                    <NavItem id="events" icon={<Calendar size={20} />} label="Events" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />
                    <NavItem id="blogs" icon={<BookOpen size={20} />} label="ATC Blogs" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />
                    {role !== 'admin' && <NavItem id="missions" icon={<Zap size={20} />} label="Missions" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />}
                    {role !== 'admin' && <NavItem id="claims" icon={<ThumbsUp size={20} />} label="Claim XP" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />}

                    {role === 'admin' && (
                        <>
                            <div className={`mt-8 px-4 mb-2 text-[10px] font-bold text-slate-600 uppercase tracking-[0.2em] ${!isSidebarOpen && 'hidden'}`}>Admin Ops</div>
                            <NavItem id="events" icon={<Calendar size={20} />} label="Event Management" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />
                            <NavItem id="admin-scanner" icon={<QrCode size={20} />} label="Scanner Module" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />
                        </>
                    )}
                </nav>

                <div className="p-4 border-t border-white/5 space-y-2">
                    <NavItem id="profile" icon={<UserCircle size={20} />} label="Account" active={activeTab} setActive={setActiveTab} collapsed={!isSidebarOpen} />
                    <button onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-3.5 rounded-2xl text-red-500/70 hover:text-red-500 hover:bg-red-500/5 transition-all duration-300 font-medium">
                        <LogOut size={20} />
                        {isSidebarOpen && <span>Sign Out</span>}
                    </button>
                </div>
            </aside>

            {/* ── Main Content ── */}
            <main className="flex-1 relative flex flex-col overflow-hidden">
                {/* Background Blobs */}
                <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] bg-atc-violet/5 blur-[120px] rounded-full -z-10" />
                <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-purple-500/5 blur-[100px] rounded-full -z-10" />

                {/* Header */}
                <header className="h-20 border-b border-white/5 flex items-center justify-between px-8 backdrop-blur-md bg-[#05080f]/40">
                    <h2 className="font-display font-bold text-xl capitalize">{activeTab.replace('-', ' ')}</h2>
                    <div className="flex items-center gap-6">
                        <div className="hidden lg:flex items-center gap-3 bg-white/5 border border-white/5 px-4 py-2 rounded-xl">
                            <Star size={16} className="text-atc-gold" fill="currentColor" />
                            <span className="text-sm font-bold">{profile?.xp || 0} XP</span>
                            <div className="w-px h-4 bg-white/10 mx-1" />
                            <Award size={16} className="text-purple-400" />
                            <span className="text-sm font-bold text-purple-400">{profile?.atcCoins || 0} Coins</span>
                        </div>
                        <div className="w-12 h-12">
                            <AnimatedProfileAvatar 
                                seed={profile?.avatarSeed || profile?.uid || user?.uid || user?.email || 'user'}
                                tier={profile?.tier || 'Bronze'}
                                streakCount={profile?.streakCount || 0}
                                photoURL={profile?.photoURL || null}
                                gender={profile?.gender || 'male'}
                                avatarType={profile?.avatarType || null}
                                size="md"
                                interactive={true}
                                showStats={false}
                            />
                        </div>
                    </div>
                </header>

                <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                    {renderPage()}
                </div>
            </main>

        </div>
    );
}

function NavItem({ id, icon, label, active, setActive, collapsed }) {
    const isActive = active === id;
    return (
        <button
            onClick={() => setActive(id)}
            className={isActive ? 'nav-item-active group' : 'nav-item group'}
        >
            <span className={`${isActive ? 'text-atc-violet' : 'group-hover:text-white'} transition-colors`}>{icon}</span>
            {!collapsed && <span className="text-sm">{label}</span>}
            {isActive && !collapsed && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-atc-violet shadow-[0_0_8px_var(--atc-violet)]" />}
        </button>
    );
}

// ── Sub-Pages ──────────────────────────────────────────────────

function StudentHome({ onNavigate }) {
    const { user, profile, profileReady } = useAuth();
    const [celebration, setCelebration] = useState(false);
    const [encouragement, setEncouragement] = useState(null);
    const [xpGain, setXpGain] = useState(null);
    const [levelUpTier, setLevelUpTier] = useState(null);
    const [recentActivity, setRecentActivity] = useState([]);
    const [activitiesLoading, setActivitiesLoading] = useState(true);
    const [milestoneAlert, setMilestoneAlert] = useState(null);
    const [prevStreakCount, setPrevStreakCount] = useState(profile?.streakCount || 0);
    const lastTxnRef = useRef(null);
    const initializedRef = useRef(false);
    const prevTierRef = useRef(profile?.tier || null);

    const encouragementMessages = [
        "Keep it up! 🔥",
        "Amazing streak! 🌟",
        "You're on fire! 🚀",
        "So close to level up! 💪",
        "Incredible performance! 🏆",
    ];

    const handleXPGain = (amount) => {
        setXpGain({ amount, position: { x: window.innerWidth / 2, y: window.innerHeight / 2 } });
        setCelebration(true);
        setEncouragement(encouragementMessages[Math.floor(Math.random() * encouragementMessages.length)]);
        setTimeout(() => setXpGain(null), 1500);
    };

    useEffect(() => {
        prevTierRef.current = profile?.tier || prevTierRef.current;
    }, [profile?.tier]);

    useEffect(() => {
        if (!user?.uid) {
            setRecentActivity([]);
            setActivitiesLoading(false);
            return;
        }

        const q = query(collection(db, `users/${user.uid}/xpLedger`), orderBy('timestamp', 'desc'), limit(10));
        const unsub = onSnapshot(q, (snap) => {
            const activity = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setRecentActivity(activity);
            setActivitiesLoading(false);

            const latest = activity[0];
            if (!initializedRef.current) {
                initializedRef.current = true;
                lastTxnRef.current = latest?.id || null;
                return;
            }

            if (latest?.id && latest.id !== lastTxnRef.current && Number(latest.amount || 0) > 0) {
                lastTxnRef.current = latest.id;
                handleXPGain(Number(latest.amount || 0));

                if (prevTierRef.current && profile?.tier && profile.tier !== prevTierRef.current) {
                    setLevelUpTier(profile.tier);
                    prevTierRef.current = profile.tier;
                }
            }
        }, () => {
            setActivitiesLoading(false);
        });

        return () => unsub();
    }, [user?.uid, profile?.tier]);

    // Detect streak milestones
    useEffect(() => {
        const currentStreak = profile?.streakCount || 0;
        const milestones = [3, 7, 14, 21, 30, 50, 100];
        
        if (currentStreak > prevStreakCount && milestones.includes(currentStreak)) {
            setMilestoneAlert(currentStreak);
        }
        
        setPrevStreakCount(currentStreak);
    }, [profile?.streakCount, prevStreakCount]);

    const tierToLevel = (tier) => ({ Bronze: 1, Silver: 2, Gold: 3 }[tier] || 1);

    if (!profileReady || activitiesLoading) {
        return <div className="p-10 flex justify-center"><Spinner size="lg" /></div>;
    }

    if (recentActivity.length === 0) {
        return (
            <div className="max-w-3xl mx-auto py-14 space-y-6">
                <div className="glass-card p-10 rounded-3xl text-center border border-white/10">
                    <h2 className="text-3xl font-bold text-white mb-2">No Activities Found</h2>
                    <p className="text-slate-400 mb-6">Your activity feed is empty. Start your first verified action to unlock points and tiers.</p>
                    <button
                        onClick={() => onNavigate?.('events')}
                        className="btn-primary mx-auto"
                    >
                        Scan QR to Start
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="relative min-h-screen">
            <SplashCursor />

            <ColorBends
                colors={["#ff5c7a", "#8a5cff", "#00ffd1"]}
                rotation={0}
                speed={0.2}
                scale={1}
                frequency={1}
                warpStrength={1}
                mouseInfluence={1}
                parallax={0.5}
                noise={0.1}
                transparent
                autoRotate={0}
                color=""
            />

            {/* Aurora Background Effect */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <Aurora 
                    colorStops={["#7cff67", "#B19EEF", "#5227FF"]}
                    blend={0.5}
                    amplitude={1.0}
                    speed={1}
                />
            </div>

            {/* Content Overlay */}
            <div className="relative z-10 space-y-6 max-w-7xl mx-auto animate-fade-in p-4">
            <CelebrationAnimation trigger={celebration} onComplete={() => setCelebration(false)} />
            {encouragement && <EncouragementPopup message={encouragement} onClose={() => setEncouragement(null)} />}
            {xpGain && <XPGainAnimation amount={xpGain.amount} position={xpGain.position} />}
            {levelUpTier && <LevelUpAlert level={tierToLevel(levelUpTier)} onClose={() => setLevelUpTier(null)} />}
            {milestoneAlert && (
                <StreakMilestoneAlert 
                    milestone={milestoneAlert} 
                    type="activity"
                    onComplete={() => setMilestoneAlert(null)}
                />
            )}

            {/* Snapchat Streak Banner */}
            <ScrollReveal baseOpacity={0.05} enableBlur blurStrength={5} baseRotation={1}>
                <SnapchatStreakBanner 
                    activityStreak={profile?.streakCount || 0}
                    loginStreak={profile?.loginStreakCount || 0}
                    longestStreak={profile?.longestStreak || 0}
                    daysUntilBreakActivity={1}
                    daysUntilBreakLogin={1}
                />
            </ScrollReveal>

            {/* Streak Reminder Card */}
            {(profile?.streakCount || 0) >= 3 && (
                <StreakReminderCard 
                    streak={profile?.streakCount || 0} 
                    type="activity"
                    onDismiss={() => {}}
                />
            )}

            {/* Eagle Mascot Welcome Section */}
            <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-atc-violet/20 via-purple-500/10 to-pink-500/20 border border-white/10 p-8 mb-8">
                <div className="absolute inset-0 bg-gradient-to-br from-atc-violet/5 to-transparent pointer-events-none" />
                
                <div className="relative z-10 grid lg:grid-cols-3 gap-8 items-center">
                    <div className="flex justify-center lg:justify-start">
                        <EagleMascot 
                            expression={profile?.xp > 1000 ? 'celebrating' : 'happy'} 
                            size="lg" 
                            floating 
                        />
                    </div>
                    
                    <div className="lg:col-span-2 space-y-4">
                        <div>
                            <h2 className="text-4xl font-bold text-white mb-2">
                                <ScrollFloat
                                    animationDuration={1}
                                    ease='back.inOut(2)'
                                    scrollStart='center bottom+=50%'
                                    scrollEnd='bottom bottom-=40%'
                                    stagger={0.03}
                                >
                                    React Bits
                                </ScrollFloat>
                            </h2>
                            <p className="text-slate-300">Keep your streak going and level up your skills!</p>
                        </div>

                        <div className="flex flex-wrap gap-4 items-center">
                            <StreakCounter 
                                count={profile?.streakCount || 0} 
                                isOnFire={profile?.streakCount >= 3}
                            />
                            <div className="px-4 py-2 rounded-full bg-gradient-to-r from-orange-500/20 to-amber-500/10 border border-orange-400/40">
                                <p className="text-xs font-bold text-orange-300 uppercase tracking-widest">
                                    Daily Login: {profile?.loginStreakCount || 0} Days
                                </p>
                            </div>
                            <div className="px-4 py-2 rounded-full bg-gradient-to-r from-atc-violet/20 to-purple-500/20 border border-atc-violet/50">
                                <p className="text-xs font-bold text-atc-violet uppercase tracking-widest">
                                    {profile?.xp || 0} XP • {profile?.tier || 'Bronze'} Tier
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Progress & Stats Grid - Scroll Reveal */}
            <ScrollReveal baseOpacity={0.1} enableBlur blurStrength={4} baseRotation={3}>
                <div className="grid md:grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
                    <div className="glass-card p-4 rounded-2xl hover:scale-105 transition-transform">
                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-2">Current XP</p>
                        <h3 className="text-2xl font-bold text-white">{profile?.xp || 0}</h3>
                        <p className="text-xs text-slate-400 mt-1">Next tier at {profile?.tier === 'Bronze' ? '500' : '2000'} XP</p>
                    </div>
                    <div className="glass-card p-4 rounded-2xl hover:scale-105 transition-transform">
                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-2">Department Rank</p>
                        <h3 className="text-2xl font-bold text-purple-400">#12</h3>
                        <p className="text-xs text-slate-400 mt-1">{profile?.department || 'CSE'}</p>
                    </div>
                    <div className="glass-card p-4 rounded-2xl hover:scale-105 transition-transform">
                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-2">College Rank</p>
                        <h3 className="text-2xl font-bold text-cyan-400">#48</h3>
                        <p className="text-xs text-slate-400 mt-1">Overall campus leaderboard</p>
                    </div>
                    <div className="glass-card p-4 rounded-2xl hover:scale-105 transition-transform">
                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-2">Coins Earned</p>
                        <h3 className="text-2xl font-bold text-atc-gold">{profile?.atcCoins || 0}</h3>
                        <p className="text-xs text-slate-400 mt-1">Use for discounts</p>
                    </div>
                    <div className="glass-card p-4 rounded-2xl hover:scale-105 transition-transform">
                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-2">Achievements</p>
                        <h3 className="text-2xl font-bold text-orange-400">8/12</h3>
                        <p className="text-xs text-slate-400 mt-1">Unlocked badges</p>
                    </div>
                </div>
            </ScrollReveal>

            {/* Main Content Grid */}
            <div className="grid lg:grid-cols-3 gap-6">
                {/* Left: Progression */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Tier Progression - Scroll Reveal */}
                    <ScrollReveal baseOpacity={0.15} enableBlur blurStrength={3} baseRotation={2}>
                        <div className="glass-card p-6 rounded-3xl">
                            <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                                <span>📈</span> Progression to {profile?.tier === 'Bronze' ? 'Silver' : 'Gold'}
                            </h3>
                            <DuolingoProgressBar 
                            current={profile?.xp || 0} 
                            max={profile?.tier === 'Bronze' ? 500 : 2000}
                            label="Experience Points"
                        />
                        <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-atc-violet/10 to-purple-500/10 border border-white/10">
                            <p className="text-sm text-slate-300">
                                <strong>{profile?.tier === 'Bronze' ? 500 - (profile?.xp || 0) : 2000 - (profile?.xp || 0)}</strong> more XP needed to reach {profile?.tier === 'Bronze' ? 'Silver' : 'Gold'} tier!
                            </p>
                        </div>
                    </div>
                    </ScrollReveal>

                    {/* Quick Actions - Scroll Reveal */}
                    <ScrollReveal baseOpacity={0.12} enableBlur blurStrength={3.5} baseRotation={2}>
                        <div className="space-y-3">
                            <h3 className="text-lg font-bold text-white ml-1">Quick Actions</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <EngagingCard 
                                    icon="📝"
                                    title="Claim Points"
                                    description="Submit invisible labor claims"
                                    onClick={() => onNavigate?.('claims')}
                                />
                                <EngagingCard 
                                    icon="🎯"
                                    title="Join Event"
                                    description="Register for upcoming events"
                                    onClick={() => onNavigate?.('events')}
                                />
                                <EngagingCard 
                                    icon="📖"
                                    title="Read Blog"
                                    description="Earn XP from tech articles"
                                    onClick={() => onNavigate?.('blogs')}
                                />
                                <EngagingCard 
                                    icon="💬"
                                    title="Engage"
                                    description="Participate in discussions"
                                    onClick={() => onNavigate?.('missions')}
                                />
                            </div>
                        </div>
                    </ScrollReveal>
                </div>

                {/* Right: Achievements - Scroll Reveal */}
                <div>
                    <ScrollReveal baseOpacity={0.12} enableBlur blurStrength={3.5} baseRotation={2}>
                        <div className="space-y-6">
                            <h3 className="text-lg font-bold text-white">Achievements</h3>
                            <div className="space-y-3">
                                <AchievementBadge 
                                    icon="🔥"
                                    title="On Fire"
                                    unlocked={profile?.streakCount >= 3}
                                    progress={profile?.streakCount ? (profile.streakCount / 7) * 100 : 0}
                                />
                                <AchievementBadge 
                                    icon="💎"
                                    title="Elite"
                                    unlocked={profile?.tier === 'Gold'}
                                    progress={profile?.tier === 'Bronze' ? (profile?.xp || 0) / 500 * 100 : 100}
                                />
                                <AchievementBadge 
                                    icon="🎓"
                                    title="Scholar"
                                    unlocked={profile?.blogsRead >= 10}
                                    progress={(profile?.blogsRead || 0) / 10 * 100}
                                />
                                <AchievementBadge 
                                    icon="🏆"
                                    title="Champion"
                                    unlocked={profile?.xp >= 2000}
                                    progress={(profile?.xp || 0) / 2000 * 100}
                                />
                            </div>

                            {/* Recent Activity */}
                            <div className="glass-card p-4 rounded-2xl max-h-64 overflow-y-auto">
                                <h4 className="font-bold text-white mb-3 text-sm">Recent Activity</h4>
                                <div className="space-y-3 text-xs">
                                    {recentActivity.slice(0, 6).map((item) => (
                                        <div key={item.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-white/5">
                                            <span>{Number(item.amount || 0) >= 0 ? '🎉' : '🛡️'}</span>
                                            <div>
                                                <p className="text-slate-200">{Number(item.amount || 0) >= 0 ? `+${item.amount} XP` : `${item.amount} XP`}</p>
                                                <p className="text-slate-500">{item.description || item.reason || item.source || 'Activity update'} • TXN {item.id.slice(0, 8)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Daily Streak Checklist */}
                            <DailyStreakChecklist 
                                hasLoggedInToday={true}
                                hasParticipatedToday={false}
                                dailyTasks={[]}
                            />
                        </div>
                    </ScrollReveal>
                </div>
            </div>

            {/* Daily Challenge Banner - Scroll Reveal */}
            <ScrollReveal baseOpacity={0.08} enableBlur blurStrength={2}>
                <div className="glass-card p-6 rounded-3xl border-l-4 border-atc-violet bg-gradient-to-r from-atc-violet/10 to-transparent">
                    <div className="flex items-center justify-between">
                        <div>
                            <h4 className="text-lg font-bold text-white mb-1">🎯 Daily Challenge</h4>
                            <p className="text-slate-300">Attend 1 event today to maintain your streak!</p>
                        </div>
                        <button 
                            onClick={() => onNavigate?.('events')}
                            className="px-6 py-3 rounded-2xl font-bold text-white bg-gradient-to-r from-atc-violet to-purple-600 hover:scale-105 transition-transform shadow-lg shadow-purple-500/30"
                        >
                            Complete
                        </button>
                    </div>
                </div>
            </ScrollReveal>
            </div>
        </div>
    );
}

function StatCard({ icon, title, val, sub }) {
    return (
        <div className="glass-card p-6 group hover:-translate-y-1 transition-transform">
            <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-white/[0.03] border border-white/5 flex items-center justify-center text-xl group-hover:scale-110 transition-transform">
                    {icon}
                </div>
                <div>
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">{title}</h4>
                    <p className="text-2xl font-display font-extrabold text-white">{val}</p>
                </div>
            </div>
            <p className="text-[10px] text-slate-500 font-medium italic">{sub}</p>
        </div>
    );
}

function ActivityItem({ icon, title, sub, time }) {
    return (
        <div className="flex items-start gap-4 p-3 rounded-2xl hover:bg-white/[0.02] transition-colors border border-transparent hover:border-white/5">
            <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-lg flex-shrink-0">
                {icon}
            </div>
            <div className="flex-1">
                <h5 className="text-sm font-bold text-slate-200">{title}</h5>
                <p className="text-xs text-slate-500">{sub}</p>
            </div>
            <span className="text-[10px] text-slate-600 font-medium whitespace-nowrap mt-1">{time}</span>
        </div>
    );
}

function downloadMedalCard({ name, tier, xp, department, rollNumber, sourceLabel }) {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1350;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;

        const bgGradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        if (tier === 'Gold') {
            bgGradient.addColorStop(0, '#1a1200');
            bgGradient.addColorStop(1, '#5a4200');
        } else if (tier === 'Silver') {
            bgGradient.addColorStop(0, '#0f172a');
            bgGradient.addColorStop(1, '#334155');
        } else {
            bgGradient.addColorStop(0, '#2b190f');
            bgGradient.addColorStop(1, '#6b3e1f');
        }
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const frameGradient = ctx.createLinearGradient(120, 120, 960, 1230);
        frameGradient.addColorStop(0, 'rgba(255,255,255,0.16)');
        frameGradient.addColorStop(1, 'rgba(255,255,255,0.05)');
        ctx.fillStyle = frameGradient;
        ctx.fillRect(70, 70, 940, 1210);

        const medalEmoji = tier === 'Gold' ? '🥇' : tier === 'Silver' ? '🥈' : '🥉';
        const tierColor = tier === 'Gold' ? '#fbbf24' : tier === 'Silver' ? '#cbd5e1' : '#d97706';

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 44px Arial';
        ctx.fillText('ALIET ATC GAMIFIED MEDAL', 540, 185);

        ctx.font = '900 190px Arial';
        ctx.fillText(medalEmoji, 540, 430);

        ctx.fillStyle = tierColor;
        ctx.font = '900 82px Arial';
        ctx.fillText(`${tier.toUpperCase()} TIER`, 540, 560);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 58px Arial';
        ctx.fillText(name || 'ALIET Student', 540, 675);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 38px Arial';
        ctx.fillText(`${Number(xp || 0).toLocaleString()} XP`, 540, 748);
        ctx.fillText(`${department || 'Department'} • ${rollNumber || 'Roll N/A'}`, 540, 805);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 28px Arial';
        ctx.fillText(sourceLabel || 'Leaderboard Achievement', 540, 995);
        ctx.fillText(new Date().toLocaleDateString(), 540, 1040);
        ctx.fillText('Keep building. Keep leading. Keep shipping.', 540, 1100);

        const link = document.createElement('a');
        const safeName = String(name || 'student').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
        link.download = `atc_${safeName}_${String(tier || 'bronze').toLowerCase()}_medal.png`;
        link.href = canvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return true;
    } catch (_) {
        return false;
    }
}

function AdminHome({ onNavigate }) {
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        totalUsers: 0,
        totalStudents: 0,
        activeEvents: 0,
        pendingClaims: 0,
        pendingBlogs: 0,
        reviewersOnline: 0,
    });
    const [recentClaims, setRecentClaims] = useState([]);
    const [recentBlogs, setRecentBlogs] = useState([]);

    useEffect(() => {
        let mounted = true;

        const loadAdminOverview = async () => {
            setLoading(true);
            try {
                const [usersSnap, claimsSnap, blogsSnap, eventsSnap] = await Promise.all([
                    getDocs(query(collection(db, 'users'))),
                    getDocs(query(collection(db, 'claims'), where('status', '==', 'pending'), orderBy('submittedAt', 'desc'), limit(6))),
                    getDocs(query(collection(db, 'blogs'), where('status', '==', 'pending_review'), orderBy('createdAt', 'desc'), limit(6))),
                    getDocs(query(collection(db, 'events'))),
                ]);

                const users = usersSnap.docs.map((d) => d.data());
                const students = users.filter((u) => (u.role || 'student') === 'student').length;
                const reviewersOnline = users.filter((u) => ['admin', 'core_member', 'contributor'].includes(u.role)).length;
                const events = eventsSnap.docs.map((d) => d.data());
                const activeEvents = events.filter((e) => e.registrationOpen || e.attendanceQRActive).length;

                if (!mounted) return;

                setStats({
                    totalUsers: usersSnap.size,
                    totalStudents: students,
                    activeEvents,
                    pendingClaims: claimsSnap.size,
                    pendingBlogs: blogsSnap.size,
                    reviewersOnline,
                });

                setRecentClaims(claimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
                setRecentBlogs(blogsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
            } catch (err) {
                console.error('Admin overview fetch failed:', err);
            } finally {
                if (mounted) setLoading(false);
            }
        };

        loadAdminOverview();
        return () => {
            mounted = false;
        };
    }, []);

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="grid md:grid-cols-4 gap-6">
                <StatCard icon={<Users className="text-atc-violet" />} title="Total Users" val={loading ? '...' : stats.totalUsers.toLocaleString()} sub={loading ? 'Loading' : `${stats.totalStudents} students`} color="blue" />
                <StatCard icon={<Calendar className="text-purple-400" />} title="Active Events" val={loading ? '...' : String(stats.activeEvents)} sub="Registration or attendance open" color="purple" />
                <StatCard icon={<Award className="text-atc-gold" />} title="Pending Claims" val={loading ? '...' : String(stats.pendingClaims)} sub="Needs review decision" color="gold" />
                <StatCard icon={<BookOpen className="text-violet-400" />} title="Pending Blogs" val={loading ? '...' : String(stats.pendingBlogs)} sub="Awaiting moderation" color="green" />
            </div>

            <div className="grid lg:grid-cols-3 gap-4">
                <button onClick={() => onNavigate('admin-claims')} className="card text-left hover:border-atc-violet/40 transition-all">
                    <div className="text-xs uppercase tracking-widest text-slate-500">Priority Queue</div>
                    <div className="mt-2 text-lg font-bold text-white">Review Claims</div>
                    <div className="text-xs text-slate-400 mt-1">{stats.pendingClaims} claims waiting for decision</div>
                </button>
                <button onClick={() => onNavigate('admin-scanner')} className="card text-left hover:border-atc-violet/40 transition-all">
                    <div className="text-xs uppercase tracking-widest text-slate-500">Live Event</div>
                    <div className="mt-2 text-lg font-bold text-white">Open Check-In Scanner</div>
                    <div className="text-xs text-slate-400 mt-1">Attendance + XP in one flow</div>
                </button>
                <button onClick={() => onNavigate('admin-students')} className="card text-left hover:border-atc-violet/40 transition-all">
                    <div className="text-xs uppercase tracking-widest text-slate-500">Operations</div>
                    <div className="mt-2 text-lg font-bold text-white">Manage Users</div>
                    <div className="text-xs text-slate-400 mt-1">Roles, profile checks, XP overrides</div>
                </button>
            </div>

            <div className="grid lg:grid-cols-2 gap-8">
                <div className="glass-card p-8">
                    <h3 className="text-xl font-bold mb-6">Admin Capacity Snapshot</h3>
                    <div className="space-y-4">
                        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10">
                            <p className="text-xs text-slate-500 uppercase tracking-widest">Moderation Load</p>
                            <p className="text-2xl font-bold text-white mt-1">{loading ? '...' : stats.pendingClaims + stats.pendingBlogs}</p>
                            <p className="text-xs text-slate-400 mt-1">Claims + blogs currently in queue</p>
                        </div>
                        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10">
                            <p className="text-xs text-slate-500 uppercase tracking-widest">Reviewer Pool</p>
                            <p className="text-2xl font-bold text-atc-violet mt-1">{loading ? '...' : stats.reviewersOnline}</p>
                            <p className="text-xs text-slate-400 mt-1">Contributors/core/admin accounts available</p>
                        </div>
                        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10">
                            <p className="text-xs text-slate-500 uppercase tracking-widest">Events Running</p>
                            <p className="text-2xl font-bold text-purple-300 mt-1">{loading ? '...' : stats.activeEvents}</p>
                            <p className="text-xs text-slate-400 mt-1">Events with registration or attendance active</p>
                        </div>
                    </div>
                </div>

                <div className="glass-card p-8">
                    <h3 className="text-xl font-bold mb-6">Moderation Feed</h3>
                    <div className="space-y-4">
                        {loading && <div className="p-8 text-center"><Spinner /></div>}
                        {!loading && recentClaims.slice(0, 3).map((item) => (
                            <div key={item.id} className="flex items-center gap-4 p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                                <div className="w-10 h-10 rounded-full bg-atc-violet/20 border border-atc-violet/30 flex items-center justify-center text-xs">📝</div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-white truncate">{item.title || 'Untitled claim'}</p>
                                    <p className="text-xs text-slate-500">By: {item.submittedBy || 'unknown user'}</p>
                                </div>
                                <button onClick={() => onNavigate('admin-claims')} className="btn-secondary py-2 px-4 text-[10px] uppercase font-bold">Review</button>
                            </div>
                        ))}

                        {!loading && recentBlogs.slice(0, 2).map((item) => (
                            <div key={item.id} className="flex items-center gap-4 p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                                <div className="w-10 h-10 rounded-full bg-cyan-500/20 border border-cyan-400/30 flex items-center justify-center text-xs">📰</div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-white truncate">{item.title || 'Untitled blog'}</p>
                                    <p className="text-xs text-slate-500">Pending blog moderation</p>
                                </div>
                                <button onClick={() => onNavigate('blogs')} className="btn-secondary py-2 px-4 text-[10px] uppercase font-bold">Open</button>
                            </div>
                        ))}

                        {!loading && recentClaims.length === 0 && recentBlogs.length === 0 && (
                            <div className="text-center py-8 text-slate-500 text-sm">No pending moderation items right now.</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

function ManageUsers() {
    const [search, setSearch] = useState('');
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedUser, setSelectedUser] = useState(null);

    useEffect(() => {
        const q = query(collection(db, 'users'), orderBy('joinedAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
            setUsers(list);
            setLoading(false);
        }, (snapshotErr) => {
            console.error(snapshotErr);
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    const filtered = users.filter(u =>
        u.name?.toLowerCase().includes(search.toLowerCase()) ||
        u.rollNumber?.toLowerCase().includes(search.toLowerCase()) ||
        u.email?.toLowerCase().includes(search.toLowerCase())
    );

    const issueCertificate = (user) => {
        // Simple client-side mock implementation for now
        alert(`Certificate of Merit generated for ${user.name} (Roll: ${user.rollNumber}). A copy has been emailed to them!`);
    };

    return (
        <div className="animate-fade-in space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h3 className="text-2xl font-bold text-white font-display">Member Directory</h3>
                    <p className="text-sm text-slate-400">View student profiles, activity, and issue certificates.</p>
                </div>
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-atc-green transition-colors" size={18} />
                    <input
                        className="form-input pl-12 w-full md:w-80 h-12"
                        placeholder="Search by name, roll no..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                </div>
            </div>

            <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="atc-table">
                        <thead>
                            <tr>
                                <th>Student</th>
                                <th>Roll Number</th>
                                <th>Department</th>
                                <th>Tier / XP</th>
                                <th className="text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="5" className="p-12 text-center"><Spinner /></td></tr>
                            ) : filtered.map(u => (
                                <tr key={u.uid} className="hover:bg-white/[0.01] transition-colors group cursor-pointer" onClick={() => setSelectedUser(u)}>
                                    <td>
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-slate-700 to-slate-600 flex items-center justify-center text-xs font-bold text-white shadow-sm">
                                                {u.name?.[0] || u.email?.[0].toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-white">{u.name || 'Anonymous'}</p>
                                                <p className="text-[10px] text-slate-500">{u.email}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <span className="text-sm font-mono font-medium text-slate-300">{u.rollNumber || 'N/A'}</span>
                                    </td>
                                    <td className="font-medium text-sm text-slate-400">{u.department || 'N/A'}</td>
                                    <td>
                                        <div className="flex gap-2 items-center">
                                            <Badge color={u.tier === 'Gold' ? 'gold' : u.tier === 'Silver' ? 'blue' : 'slate'}>
                                                {u.tier || 'Bronze'}
                                            </Badge>
                                            <span className="text-xs text-atc-green font-bold text-mono">{u.xp || 0} XP</span>
                                        </div>
                                    </td>
                                    <td className="text-right">
                                        <button className="btn-secondary py-1 px-3 text-xs" onClick={(e) => { e.stopPropagation(); setSelectedUser(u); }}>
                                            View Profile →
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {selectedUser && (
                <Modal open={!!selectedUser} onClose={() => setSelectedUser(null)} title="Student Profile">
                    <div className="space-y-6">
                        <div className="flex items-center gap-4 border-b border-white/5 pb-6">
                            <div className="w-16 h-16 rounded-2xl bg-atc-green/20 border-2 border-atc-green/40 flex items-center justify-center text-2xl font-bold text-white shadow-sm">
                                {selectedUser.name?.[0] || selectedUser.email?.[0].toUpperCase()}
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-white">{selectedUser.name || 'Anonymous Student'}</h2>
                                <p className="text-sm text-slate-400 font-mono">{selectedUser.rollNumber}</p>
                                <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-1">{selectedUser.department}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1">Current Tier</p>
                                <div className="text-xl font-bold text-white">{selectedUser.tier || 'Bronze'}</div>
                            </div>
                            <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1">Total XP Earned</p>
                                <div className="text-xl font-bold text-atc-green">{selectedUser.xp || 0} XP</div>
                            </div>
                            <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1">Coins Balance</p>
                                <div className="text-xl font-bold text-atc-gold">{selectedUser.atcCoins || 0} Coins</div>
                            </div>
                            <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1">Activity Streak</p>
                                <div className="text-xl font-bold text-orange-400">{selectedUser.streakCount || 0} Days 🔥</div>
                            </div>
                        </div>

                        <div>
                            <h4 className="text-sm font-bold text-white mb-2 leading-none uppercase">Skills & Badges</h4>
                            <div className="flex flex-wrap gap-2">
                                {selectedUser.pendingBadges?.length > 0 ? (
                                    selectedUser.pendingBadges.map((b, i) => (
                                        <Badge key={i} color="blue">{b}</Badge>
                                    ))
                                ) : (
                                    <p className="text-xs text-slate-500">No active badges yet.</p>
                                )}
                            </div>
                        </div>

                        {selectedUser.tier === 'Gold' ? (
                            <div className="bg-atc-gold/10 border border-atc-gold/30 rounded-xl p-4 text-center mt-6">
                                <p className="text-xs text-atc-gold font-bold mb-3 uppercase tracking-widest">Eligibility: Pro Tier</p>
                                <button className="btn-gold w-full flex items-center justify-center gap-2" onClick={() => issueCertificate(selectedUser)}>
                                    📜 Issue Certificate of Merit
                                </button>
                                <p className="text-[10px] text-slate-400 mt-3">This cryptographically generated PDF will be sent to the student's email.</p>
                            </div>
                        ) : (
                            <div className="bg-slate-800/50 rounded-xl p-4 text-center mt-6">
                                <p className="text-xs text-slate-400 font-bold">Student must reach <span className="text-atc-gold">Gold Tier</span> to be issued an official Certificate of Merit.</p>
                                <progress className="w-full h-2 rounded-full mt-2" value={selectedUser.xp || 0} max="2000"></progress>
                            </div>
                        )}

                    </div>
                </Modal>
            )}
        </div>
    );
}

function Leaderboard() {
    const { role, user, profile } = useAuth();
    const { show } = useToast();
    const [filter, setFilter] = useState('CSE');
    const [rangeFilter, setRangeFilter] = useState('all_time');
    const [topStudents, setTopStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedCandidate, setSelectedCandidate] = useState(null);
    const [candidateClaims, setCandidateClaims] = useState([]);
    const [candidateBlogs, setCandidateBlogs] = useState([]);
    const [candidateLoading, setCandidateLoading] = useState(false);
    const [targetRole, setTargetRole] = useState('contributor');
    const [reviewNotes, setReviewNotes] = useState('');
    const [actionBusy, setActionBusy] = useState(false);
    const [actionMessage, setActionMessage] = useState('');
    const [shareHint, setShareHint] = useState('');
    const [squadPulse, setSquadPulse] = useState({ active: 0, cseEce: 0 });
    const [leaderboardUpdatedAt, setLeaderboardUpdatedAt] = useState(null);
    const [refreshNonce, setRefreshNonce] = useState(0);
    const [animatedTopXp, setAnimatedTopXp] = useState(0);
    const [animatedAvgXp, setAnimatedAvgXp] = useState(0);
    const depts = ['All', 'CSE', 'ECE', 'MECH', 'CIVIL', 'IT'];

    const inferTier = (xp = 0) => {
        if (xp >= 2000) return 'Gold';
        if (xp >= 500) return 'Silver';
        return 'Bronze';
    };

    const resolveStreakCount = (item = {}) => Number(
        item.streakCount ?? item.activityStreak ?? item.streak ?? item.loginStreakCount ?? 0
    );

    const myTier = profile?.tier || inferTier(Number(profile?.xp || 0));
    const medalLabel = myTier === 'Gold' ? 'Gold Medal' : myTier === 'Silver' ? 'Silver Medal' : 'Bronze Medal';
    const medalEmoji = myTier === 'Gold' ? '🥇' : myTier === 'Silver' ? '🥈' : '🥉';
    const portfolioUrl = user?.uid ? `${window.location.origin}/portfolio/${user.uid}` : window.location.origin;
    const shareText = `${medalEmoji} I just unlocked ${medalLabel} on the ALIET ATC Leaderboard with ${(profile?.xp || 0).toLocaleString()} XP. #ALIET #ATC #GamifiedLearning`;

    const shareOnLinkedIn = () => {
        const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(portfolioUrl)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        setShareHint('LinkedIn opened. Add this text in the post: ' + shareText);
        show('LinkedIn share opened.', 'success');
    };

    const shareOnInstagramStory = async () => {
        try {
            if (navigator.share) {
                await navigator.share({
                    title: 'ALIET ATC Medal',
                    text: shareText,
                    url: portfolioUrl,
                });
                setShareHint('Shared successfully using your device share sheet.');
                show('Share sheet opened.', 'success');
                return;
            }

            await navigator.clipboard.writeText(`${shareText}\n${portfolioUrl}`);
            window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
            setShareHint('Caption copied. Paste it in your Instagram story/post after upload.');
            show('Caption copied for Instagram.', 'success');
        } catch (_) {
            setShareHint(`Copy this for Instagram: ${shareText} ${portfolioUrl}`);
            show('Could not auto-share. Use the copied share text manually.', 'error');
        }
    };

    const downloadMyMedalCard = () => {
        const ok = downloadMedalCard({
            name: profile?.displayName || profile?.name || user?.email?.split('@')?.[0] || 'ALIET Student',
            tier: myTier,
            xp: Number(profile?.xp || 0),
            department: profile?.department || filter,
            rollNumber: profile?.rollNumber || 'N/A',
            sourceLabel: 'Leaderboard Medal Achievement',
        });

        if (ok) {
            setShareHint('Medal card downloaded. Upload it to LinkedIn or Instagram Story.');
            show('Medal card downloaded.', 'success');
            return;
        }
        show('Could not generate medal card. Try again.', 'error');
    };

    useEffect(() => {
        let unsub = null;
        let timer = null;
        let active = true;

        const loadPeriodLeaderboard = async () => {
            setLoading(true);
            try {
                if (rangeFilter === 'all_time') {
                    const q = filter === 'All'
                        ? query(collection(db, 'users'), orderBy('xp', 'desc'), limit(10))
                        : query(collection(db, 'users'), where('department', '==', filter), orderBy('xp', 'desc'), limit(10));

                    unsub = onSnapshot(q, (snap) => {
                        if (!active) return;
                        const data = snap.docs.map((d, idx) => {
                            const item = d.data() || {};
                            return {
                                uid: d.id,
                                rank: idx + 1,
                                name: item.displayName || item.name || 'ALIET Student',
                                department: item.department || 'N/A',
                                xp: Number(item.xp || 0),
                                tier: item.tier || inferTier(Number(item.xp || 0)),
                                photoURL: item.photoURL || item.profilePhoto || null,
                                avatarSeed: item.avatarSeed || d.id,
                                streakCount: resolveStreakCount(item),
                                rollNumber: item.rollNumber || 'N/A',
                            };
                        });
                        setTopStudents(data);
                        setLeaderboardUpdatedAt(new Date());
                        setLoading(false);
                    });
                    return;
                }

                const getSnapshot = httpsCallable(functions, 'getLeaderboardSnapshot');
                const fetchRange = async () => {
                    const res = await getSnapshot({ department: filter, range: rangeFilter, topN: 10 });
                    const data = Array.isArray(res?.data?.students) ? res.data.students : [];
                    if (!active) return;
                    setTopStudents(data.map((s, idx) => ({
                        uid: s.uid,
                        rank: Number(s.rank || idx + 1),
                        name: s.name || 'ALIET Student',
                        department: s.department || filter,
                        xp: Number(s.xp || 0),
                        tier: s.tier || inferTier(Number(s.totalXp || 0)),
                        photoURL: s.photoURL || null,
                        avatarSeed: s.avatarSeed || s.uid,
                        streakCount: resolveStreakCount(s),
                        rollNumber: s.rollNumber || 'N/A',
                        totalXp: Number(s.totalXp || 0),
                    })));
                    setLeaderboardUpdatedAt(new Date());
                    setLoading(false);
                };

                await fetchRange();
                timer = setInterval(fetchRange, 30000);
            } catch (err) {
                console.error('Leaderboard fetch failed:', err);
                if (active) {
                    setTopStudents([]);
                    setLoading(false);
                }
            }
        };

        loadPeriodLeaderboard();

        return () => {
            active = false;
            if (unsub) unsub();
            if (timer) clearInterval(timer);
        };
    }, [filter, rangeFilter, refreshNonce]);

    useEffect(() => {
        const loadSquadPulse = async () => {
            try {
                const snap = await getDocs(query(collection(db, 'projectSquads'), orderBy('createdAt', 'desc'), limit(80)));
                const rows = snap.docs.map((d) => d.data() || {});
                const cseEce = rows.filter((r) => ['CSE', 'ECE'].includes(r.requesterDepartment || '')).length;
                setSquadPulse({ active: rows.length, cseEce });
            } catch (_) {
                setSquadPulse({ active: 0, cseEce: 0 });
            }
        };

        loadSquadPulse();
    }, []);

    const exportDepartmentCsv = () => {
        const rows = [['Rank', 'Name', 'Department', 'Roll Number', 'XP', 'Tier']];
        topStudents.forEach((s) => rows.push([s.rank, s.name, s.department, s.rollNumber, s.xp, s.tier]));
        const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ALIET_${filter}_leaderboard.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
    };

    const podium = [topStudents[1], topStudents[0], topStudents[2]].filter(Boolean);
    const topXpTarget = Number(topStudents?.[0]?.xp || 0);
    const avgXpTarget = topStudents.length
        ? Math.round(topStudents.reduce((sum, s) => sum + Number(s.xp || 0), 0) / topStudents.length)
        : 0;

    useEffect(() => {
        const duration = 850;
        const startTime = performance.now();
        const initialTop = animatedTopXp;
        const initialAvg = animatedAvgXp;
        const diffTop = topXpTarget - initialTop;
        const diffAvg = avgXpTarget - initialAvg;

        let rafId = 0;
        const animate = (now) => {
            const t = Math.min(1, (now - startTime) / duration);
            const ease = 1 - Math.pow(1 - t, 3);
            setAnimatedTopXp(Math.round(initialTop + diffTop * ease));
            setAnimatedAvgXp(Math.round(initialAvg + diffAvg * ease));
            if (t < 1) {
                rafId = requestAnimationFrame(animate);
            }
        };

        rafId = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(rafId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [topXpTarget, avgXpTarget]);

    const openEvidenceLog = async (student) => {
        setSelectedCandidate(student);
        setCandidateClaims([]);
        setCandidateBlogs([]);
        setCandidateLoading(true);
        setTargetRole('contributor');
        setReviewNotes('');
        setActionMessage('');

        try {
            const [claimsSnap, blogsSnap] = await Promise.all([
                getDocs(query(collection(db, 'claims'), where('submittedBy', '==', student.uid), orderBy('submittedAt', 'desc'), limit(10))),
                getDocs(query(collection(db, 'blogs'), where('authorUid', '==', student.uid), orderBy('createdAt', 'desc'), limit(6))),
            ]);

            setCandidateClaims(claimsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
            setCandidateBlogs(blogsSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } catch (err) {
            console.error('Evidence log fetch failed:', err);
        } finally {
            setCandidateLoading(false);
        }
    };

    const saveRecruitmentRecord = async (action, extra = {}) => {
        if (!selectedCandidate || !user?.uid) return;
        await addDoc(collection(db, 'recruitmentReviews'), {
            candidateUid: selectedCandidate.uid,
            candidateName: selectedCandidate.name,
            department: selectedCandidate.department,
            reviewerUid: user.uid,
            reviewerEmail: user.email || null,
            action,
            notes: reviewNotes || null,
            targetRole,
            createdAt: new Date(),
            ...extra,
        });
    };

    const shortlistCandidate = async () => {
        if (!selectedCandidate) return;
        setActionBusy(true);
        setActionMessage('');
        try {
            await addDoc(collection(db, 'recruitmentShortlists'), {
                shortlistName: `${filter} Spotlight ${new Date().toISOString().split('T')[0]}`,
                roleTarget: targetRole,
                notes: reviewNotes || null,
                candidates: [{
                    uid: selectedCandidate.uid,
                    name: selectedCandidate.name,
                    department: selectedCandidate.department,
                    xp: selectedCandidate.xp,
                    tier: selectedCandidate.tier,
                }],
                createdBy: user?.uid || null,
                createdAt: new Date(),
            });

            await saveRecruitmentRecord('shortlisted');
            setActionMessage('Candidate shortlisted successfully.');
        } catch (err) {
            console.error(err);
            setActionMessage('Failed to shortlist candidate.');
        } finally {
            setActionBusy(false);
        }
    };

    const assignRoleToCandidate = async () => {
        if (!selectedCandidate) return;
        setActionBusy(true);
        setActionMessage('');
        try {
            const setUserRole = httpsCallable(functions, 'setUserRole');
            await setUserRole({ uid: selectedCandidate.uid, role: targetRole });
            await saveRecruitmentRecord('role_assigned', { assignedRole: targetRole });
            setActionMessage(`Role updated to ${targetRole}.`);
        } catch (err) {
            console.error(err);
            setActionMessage('Role assignment failed. Check admin permissions.');
        } finally {
            setActionBusy(false);
        }
    };

    const saveReviewerNotes = async () => {
        if (!selectedCandidate) return;
        if (!reviewNotes.trim()) {
            setActionMessage('Add a note before saving.');
            return;
        }
        setActionBusy(true);
        setActionMessage('');
        try {
            await saveRecruitmentRecord('notes_saved');
            setActionMessage('Reviewer notes saved with timestamp.');
        } catch (err) {
            console.error(err);
            setActionMessage('Failed to save notes.');
        } finally {
            setActionBusy(false);
        }
    };

    return (
        <div className="animate-fade-in space-y-8">
            <section className="leaderboard-wrapper">
                <div className="leaderboard-card">
                    <div className="lb-header">
                        <button className="back-btn" onClick={() => window.history.back()}>←</button>
                        <h2>Leaderboard</h2>
                        <button className="more-btn" onClick={() => setRefreshNonce((n) => n + 1)}>•••</button>
                    </div>

                    <div className="time-filters">
                        {[
                            { id: 'today', label: 'Today' },
                            { id: 'weekly', label: 'This week' },
                            { id: 'all_time', label: 'All time' },
                        ].map((r) => (
                            <button
                                key={r.id}
                                onClick={() => setRangeFilter(r.id)}
                                className={`filter-chip ${rangeFilter === r.id ? 'active' : ''}`}
                            >
                                {r.label}
                            </button>
                        ))}
                    </div>

                    <div className="time-filters dept-filters">
                        {depts.map((d) => (
                            <button
                                key={d}
                                onClick={() => setFilter(d)}
                                className={`filter-chip ${filter === d ? 'active' : ''}`}
                            >
                                {d}
                            </button>
                        ))}
                    </div>

                    {loading ? (
                        <div className="p-10 flex justify-center"><Spinner size="lg" /></div>
                    ) : (
                        <>
                            <div className="podium-container">
                                {[topStudents[1], topStudents[0], topStudents[2]].map((student, idx) => {
                                    if (!student) return null;
                                    const visualRank = idx === 0 ? 2 : idx === 1 ? 1 : 3;
                                    return (
                                        <div className={`podium-pillar rank-${visualRank}`} key={`${student.uid}-${visualRank}`}>
                                            <div className="avatar-box">
                                                {visualRank === 1 && <div className="crown">👑</div>}
                                                <button onClick={() => window.open(`/portfolio/${student.uid}`, '_blank')} className="podium-avatar-btn">
                                                    {student.photoURL ? (
                                                        <img src={student.photoURL} alt={student.name} />
                                                    ) : (
                                                        <Avatar seed={student.avatarSeed || student.uid || student.name} size="lg" />
                                                    )}
                                                </button>
                                                <span className="xp-badge">● {Number(student.xp || 0).toLocaleString()}</span>
                                                <span className="block text-[11px] font-extrabold text-orange-500">🔥 {Number(student.streakCount || 0)} day streak</span>
                                            </div>
                                            <div className="pillar-base">
                                                <span className="rank-num">{visualRank}</span>
                                                <p className="name">{student.name}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="rank-list">
                                {topStudents.slice(3).map((s, i) => (
                                    <div className="list-item" key={s.uid}>
                                        <span className="rank-pos">{String(s.rank).padStart(2, '0')}</span>
                                        <button onClick={() => window.open(`/portfolio/${s.uid}`, '_blank')} className="list-avatar-btn">
                                            {s.photoURL ? (
                                                <img src={s.photoURL} className="list-avatar" alt={s.name} />
                                            ) : (
                                                <Avatar seed={s.avatarSeed || s.uid || s.name} size="sm" />
                                            )}
                                        </button>
                                        <div className="user-info">
                                            <p className="user-name">{s.name}</p>
                                            <p className="user-xp">{s.xp.toLocaleString()} points</p>
                                            <p className="text-[11px] font-bold text-orange-500">🔥 {Number(s.streakCount || 0)} day streak</p>
                                        </div>
                                        <div className={`trend ${i % 2 === 0 ? 'up' : 'down'}`}>{i % 2 === 0 ? '▲' : '▼'}</div>
                                        {role === 'admin' && (
                                            <button onClick={() => openEvidenceLog(s)} className="btn-secondary text-[10px] py-1.5 px-3 ml-2">
                                                Evidence Log
                                            </button>
                                        )}
                                    </div>
                                ))}

                                {topStudents.length === 0 && (
                                    <div className="text-center text-slate-500 py-8">No students found for {filter}. Invite activity to populate rankings.</div>
                                )}
                            </div>
                        </>
                    )}

                    <div className="flex flex-wrap justify-center items-center gap-3 mt-6">
                        <button onClick={() => setRefreshNonce((n) => n + 1)} className="btn-secondary text-xs">
                            Refresh Board Now
                        </button>
                        <p className="text-[11px] text-slate-400">
                            Last update: {leaderboardUpdatedAt ? leaderboardUpdatedAt.toLocaleTimeString() : 'waiting for first load'}
                        </p>
                        {role === 'admin' && (
                            <button onClick={exportDepartmentCsv} className="btn-secondary text-xs">
                                Export to Excel (CSV)
                            </button>
                        )}
                    </div>

                    {role !== 'admin' && (
                        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4 text-left">
                            <div className="flex items-start justify-between gap-4 flex-wrap">
                                <div>
                                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Share My Medal</p>
                                    <h4 className="text-lg font-bold text-white mt-1">{medalEmoji} {medalLabel}</h4>
                                    <p className="text-xs text-slate-400 mt-1">Current Tier: {myTier} • XP: {(profile?.xp || 0).toLocaleString()}</p>
                                </div>
                                <div className="flex gap-2 flex-wrap">
                                    <button onClick={shareOnLinkedIn} className="btn-secondary text-xs flex items-center gap-2">
                                        <Share2 size={14} /> Share on LinkedIn
                                    </button>
                                    <button onClick={shareOnInstagramStory} className="btn-primary text-xs flex items-center gap-2">
                                        <Share2 size={14} /> Share to Instagram Story
                                    </button>
                                    <button onClick={downloadMyMedalCard} className="btn-secondary text-xs flex items-center gap-2">
                                        <HardDrive size={14} /> Download Medal Card
                                    </button>
                                </div>
                            </div>
                            {shareHint && (
                                <p className="text-[11px] text-slate-300 mt-3 flex items-center gap-2"><Share2 size={12} /> {shareHint}</p>
                            )}
                        </div>
                    )}
                </div>
            </section>

            {selectedCandidate && role === 'admin' && (
                <div className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
                    <div className="w-full max-w-4xl bg-[#0b0f19] border border-white/10 rounded-2xl p-6 max-h-[88vh] overflow-y-auto">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h4 className="text-xl font-bold text-white">Recruitment Evidence Log</h4>
                                <p className="text-xs text-slate-400 mt-1">{selectedCandidate.name} • {selectedCandidate.department} • {selectedCandidate.xp.toLocaleString()} XP</p>
                            </div>
                            <button onClick={() => setSelectedCandidate(null)} className="btn-secondary text-xs">Close</button>
                        </div>

                        <div className="card mb-4 space-y-3">
                            <h5 className="text-sm font-bold text-white">Recruitment Actions</h5>
                            <div className="grid md:grid-cols-3 gap-3">
                                <select className="form-select text-sm" value={targetRole} onChange={(e) => setTargetRole(e.target.value)}>
                                    <option value="contributor">Contributor</option>
                                    <option value="core_member">Core Member</option>
                                    <option value="admin">Admin</option>
                                </select>
                                <button onClick={shortlistCandidate} disabled={actionBusy} className="btn-primary text-xs justify-center">
                                    {actionBusy ? 'Processing...' : 'Shortlist Candidate'}
                                </button>
                                <button onClick={assignRoleToCandidate} disabled={actionBusy} className="btn-secondary text-xs justify-center">
                                    Assign Target Role
                                </button>
                            </div>
                            <textarea
                                className="form-input h-20 resize-none"
                                placeholder="Reviewer notes for recruitment decision..."
                                value={reviewNotes}
                                onChange={(e) => setReviewNotes(e.target.value)}
                            />
                            <div className="flex items-center justify-between">
                                <button onClick={saveReviewerNotes} disabled={actionBusy} className="btn-secondary text-xs">
                                    Save Notes
                                </button>
                                {actionMessage && <p className="text-xs text-slate-300">{actionMessage}</p>}
                            </div>
                        </div>

                        {candidateLoading ? (
                            <div className="p-8 text-center"><Spinner /></div>
                        ) : (
                            <div className="grid md:grid-cols-2 gap-4">
                                <div className="card space-y-3">
                                    <h5 className="text-sm font-bold text-white">Claims & Proof URLs</h5>
                                    {candidateClaims.map((c) => (
                                        <div key={c.id} className="bg-white/5 border border-white/10 rounded-lg p-3">
                                            <p className="text-sm font-bold text-white">{c.title || 'Untitled Claim'}</p>
                                            <p className="text-[11px] text-slate-400 mt-1">{c.claimDescription || c.result || c.type || 'No description'}</p>
                                            <div className="mt-2 flex items-center justify-between">
                                                <span className={`text-[10px] font-bold uppercase tracking-widest ${c.status === 'approved' ? 'text-violet-400' : c.status === 'rejected' ? 'text-red-400' : 'text-amber-400'}`}>
                                                    {c.status || 'pending'}
                                                </span>
                                                {c.proofURL ? (
                                                    <a href={c.proofURL} target="_blank" rel="noreferrer" className="text-xs text-cyan-300 underline">Open Evidence</a>
                                                ) : (
                                                    <span className="text-[10px] text-slate-500">No URL</span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                    {candidateClaims.length === 0 && <p className="text-xs text-slate-500">No claim evidence found.</p>}
                                </div>

                                <div className="card space-y-3">
                                    <h5 className="text-sm font-bold text-white">Blog / Portfolio Signals</h5>
                                    {candidateBlogs.map((b) => (
                                        <div key={b.id} className="bg-white/5 border border-white/10 rounded-lg p-3">
                                            <p className="text-sm font-bold text-white">{b.title || 'Untitled Blog'}</p>
                                            <p className="text-[11px] text-slate-400 mt-1">Status: {b.status || 'pending_review'}</p>
                                            <div className="mt-2 flex items-center justify-between">
                                                <span className="text-[10px] text-slate-500">Author UID: {selectedCandidate.uid.slice(0, 8)}...</span>
                                                <button onClick={() => window.open(`/portfolio/${selectedCandidate.uid}`, '_blank')} className="text-xs text-cyan-300 underline">Full Profile</button>
                                            </div>
                                        </div>
                                    ))}
                                    {candidateBlogs.length === 0 && <p className="text-xs text-slate-500">No blogs submitted yet.</p>}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function RankCard({ pos, name, xp, dept, tier, uid, photoURL }) {
    const glowClass = pos === 1 ? 'gold-glow' : pos === 2 ? 'silver-glow' : 'bronze-glow';
    const crown = pos === 1;
    const scale = pos === 1 ? 1 : pos === 2 ? 0.9 : 0.85;
    return (
        <div className="leader-rank-card flex flex-col items-center animate-slide-up" style={{ transform: `scale(${scale})` }}>
            {crown && <Star className="text-atc-gold mb-2 animate-bounce" fill="currentColor" size={24} />}
            <div className={`relative w-40 h-40 rounded-full border-4 ${crown ? 'border-atc-gold' : 'border-slate-700'} p-3 mb-6 shadow-2xl overflow-hidden group ${glowClass}`}>
                <button onClick={() => window.open(`/portfolio/${uid}`, '_blank')} className="w-full h-full rounded-full bg-slate-800 overflow-hidden flex items-center justify-center text-4xl group-hover:scale-110 transition-transform duration-700">
                    {photoURL ? (
                        <img src={photoURL} alt={name} className="w-full h-full object-cover" />
                    ) : (
                        <Avatar seed={uid || name} size="lg" />
                    )}
                </button>
                <div className={`absolute bottom-0 right-0 w-12 h-12 rounded-full border-4 border-[#05080f] ${crown ? 'bg-atc-gold text-black' : 'bg-slate-700 text-white'} flex items-center justify-center font-black text-xl`}>{pos}</div>
            </div>
            <h4 className="text-xl font-bold text-white text-center mb-1">{name}</h4>
            <p className="text-xs text-slate-500 font-bold mb-4 uppercase tracking-widest">{dept} Department</p>
            <div className="px-6 py-2 rounded-full bg-white/5 border border-white/10 text-atc-violet font-black tracking-wider shadow-inner">{Number(xp).toLocaleString()} XP</div>
            <div className="mt-2 text-[10px] text-atc-gold font-bold uppercase tracking-widest">{tier} Tier</div>
        </div>
    );
}

function UserProfile() {
    const { profile, user, role, setProfile } = useAuth();
    const { show } = useToast();
    const [previewLeaders, setPreviewLeaders] = useState([]);
    const [previewLoading, setPreviewLoading] = useState(true);
    const [avatarGender, setAvatarGender] = useState(profile?.gender || 'male');
    const [savingAvatarPref, setSavingAvatarPref] = useState(false);
    const [graphAnim, setGraphAnim] = useState(0);

    const inferTier = (xp = 0) => {
        if (xp >= 2000) return 'Gold';
        if (xp >= 500) return 'Silver';
        return 'Bronze';
    };

    const myTier = profile?.tier || inferTier(Number(profile?.xp || 0));
    const medalLabel = myTier === 'Gold' ? 'Gold Medal' : myTier === 'Silver' ? 'Silver Medal' : 'Bronze Medal';
    const medalEmoji = myTier === 'Gold' ? '🥇' : myTier === 'Silver' ? '🥈' : '🥉';
    const portfolioUrl = user?.uid ? `${window.location.origin}/portfolio/${user.uid}` : window.location.origin;
    const shareText = `${medalEmoji} I just unlocked ${medalLabel} on the ALIET ATC Portal with ${(profile?.xp || 0).toLocaleString()} XP. #ALIET #ATC #GamifiedLearning`;

    const xp = Number(profile?.xp || 0);
    const points = xp;
    const streak = Number(profile?.streakCount || 0);
    const myRankIndex = previewLeaders.findIndex((u) => u.uid === user?.uid);
    const rankLabel = myRankIndex >= 0 ? `#${myRankIndex + 1}` : 'Unranked';
    const level = Math.max(1, Math.floor(xp / 250) + 1);
    const levelFloorXp = (level - 1) * 250;
    const nextLevelXp = level * 250;
    const levelProgress = Math.max(0, Math.min(((xp - levelFloorXp) / 250) * 100, 100));
    const smartScore = Math.round(points + streak * 25 + Number(profile?.atcCoins || 0) * 2);
    const loginStreak = Number(profile?.loginStreakCount || 0);
    const eventsAttended = Number(profile?.eventsAttended || 0);
    const approvedClaims = Number(profile?.approvedClaims || 0);
    const coinBalance = Number(profile?.atcCoins || 0);
    const activeDaysEstimate = Math.max(7, loginStreak * 2, eventsAttended * 3, 14);
    const contributionVelocity = Math.round(xp / activeDaysEstimate);
    const consistencyIndex = Math.min(100, Math.round((streak * 6) + (loginStreak * 2.8) + (eventsAttended * 2)));
    const influenceScore = Math.min(100, Math.round((approvedClaims * 7) + (eventsAttended * 4) + (coinBalance * 0.8)));
    const rankImpact = Math.max(0, 100 - ((myRankIndex >= 0 ? myRankIndex : 25) * 4));
    const potentialIndex = Math.min(100, Math.round((smartScore * 0.025) + (consistencyIndex * 0.35) + (influenceScore * 0.25) + (rankImpact * 0.15)));
    const projected30dXp = xp + contributionVelocity * 30;
    const nextTierTarget = myTier === 'Bronze' ? 500 : myTier === 'Silver' ? 2000 : 3500;
    const nextTierLabel = myTier === 'Bronze' ? 'Silver' : myTier === 'Silver' ? 'Gold' : 'Legend';
    const tierGap = Math.max(0, nextTierTarget - xp);
    const etaDays = contributionVelocity > 0 ? Math.ceil(tierGap / contributionVelocity) : null;
    const velocityTrend = [
        Math.max(2, Math.round(contributionVelocity * 0.45)),
        Math.max(3, Math.round(contributionVelocity * 0.58)),
        Math.max(4, Math.round(contributionVelocity * 0.71)),
        Math.max(5, Math.round(contributionVelocity * 0.83)),
        Math.max(6, Math.round(contributionVelocity * 0.95)),
        Math.max(7, Math.round(contributionVelocity * 1.02)),
        Math.max(8, Math.round(contributionVelocity * 1.1)),
    ];
    const trendMax = Math.max(...velocityTrend, 10);
    const sparklinePoints = velocityTrend.map((v, i) => {
        const x = Math.round((i / (velocityTrend.length - 1)) * 100);
        const y = Math.round(100 - ((v / trendMax) * 100));
        return `${x},${y}`;
    }).join(' ');
    const performanceBars = velocityTrend.map((v, i) => ({
        label: `W${i + 1}`,
        value: v,
        heightPct: Math.max(8, Math.round((v / trendMax) * 100)),
    }));
    const contributionMix = {
        events: Math.max(1, eventsAttended * 12),
        claims: Math.max(1, approvedClaims * 10),
        streak: Math.max(1, streak * 7),
    };
    const mixTotal = contributionMix.events + contributionMix.claims + contributionMix.streak;
    const mixAngles = {
        events: Math.round((contributionMix.events / mixTotal) * 360),
        claims: Math.round((contributionMix.claims / mixTotal) * 360),
    };
    const donutStyle = {
        background: `conic-gradient(#22d3ee 0deg ${Math.round(mixAngles.events * graphAnim)}deg, #a78bfa ${Math.round(mixAngles.events * graphAnim)}deg ${Math.round((mixAngles.events + mixAngles.claims) * graphAnim)}deg, #f59e0b ${Math.round((mixAngles.events + mixAngles.claims) * graphAnim)}deg ${Math.round(360 * graphAnim)}deg)`,
    };
    const projectionSeries = [
        xp,
        xp + contributionVelocity * 7,
        xp + contributionVelocity * 14,
        xp + contributionVelocity * 21,
        xp + contributionVelocity * 30,
    ];
    const projectionMax = Math.max(...projectionSeries, 100);
    const projectionPoints = projectionSeries.map((v, i) => {
        const x = Math.round((i / (projectionSeries.length - 1)) * 100);
        const y = Math.round(100 - ((v / projectionMax) * 100));
        return `${x},${y}`;
    }).join(' ');

    useEffect(() => {
        setAvatarGender(profile?.gender || 'male');
    }, [profile?.gender]);

    useEffect(() => {
        let rafId = 0;
        const start = performance.now();
        const duration = 900;
        const animate = (now) => {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            setGraphAnim(eased);
            if (t < 1) {
                rafId = requestAnimationFrame(animate);
            }
        };
        setGraphAnim(0);
        rafId = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(rafId);
    }, [xp, streak, eventsAttended, approvedClaims, myRankIndex]);

    useEffect(() => {
        let alive = true;

        const loadPreviewLeaderboard = async () => {
            setPreviewLoading(true);
            try {
                const department = profile?.department || '';
                const candidates = await getLeadershipCandidates(department);
                if (!alive) return;

                const leaders = candidates.map((candidate, idx) => {
                    const data = candidate || {};
                    return {
                        uid: data.id,
                        rank: idx + 1,
                        name: data.displayName || data.name || 'ALIET Student',
                        xp: Number(data.xp || 0),
                        streakCount: Number(data.streakCount || data.activityStreak || data.streak || 0),
                        avatarSeed: data.avatarSeed || data.id,
                        eventsCount: Number(data.eventsAttended || data.eventCount || 0),
                        claimsCount: Number(data.approvedClaims || data.claimsApproved || data.claimCount || 0),
                    };
                });
                setPreviewLeaders(leaders);
            } catch (err) {
                console.error('Profile leaderboard preview failed:', err);
                if (alive) setPreviewLeaders([]);
            } finally {
                if (alive) setPreviewLoading(false);
            }
        };

        loadPreviewLeaderboard();
        return () => {
            alive = false;
        };
    }, [profile?.department]);

    const recentActivity = [
        {
            label: 'Daily login streak',
            value: `${Number(profile?.loginStreakCount || 0)} day${Number(profile?.loginStreakCount || 0) === 1 ? '' : 's'}`,
            time: 'Today',
        },
        {
            label: 'Tier progress',
            value: `${myTier} Tier • ${(profile?.xp || 0).toLocaleString()} XP`,
            time: 'Live',
        },
        {
            label: 'ATC coins balance',
            value: `${Number(profile?.atcCoins || 0)} coins`,
            time: 'Updated now',
        },
    ];

    const shareOnLinkedIn = () => {
        const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(portfolioUrl)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        show('LinkedIn share opened.', 'success');
    };

    const shareOnInstagramStory = async () => {
        try {
            if (navigator.share) {
                await navigator.share({
                    title: 'ALIET ATC Medal',
                    text: shareText,
                    url: portfolioUrl,
                });
                show('Share sheet opened.', 'success');
                return;
            }

            await navigator.clipboard.writeText(`${shareText}\n${portfolioUrl}`);
            window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
            show('Caption copied for Instagram.', 'success');
        } catch (_) {
            show('Could not auto-share. Please copy your medal details manually.', 'error');
        }
    };

    const downloadMyMedalCard = () => {
        const ok = downloadMedalCard({
            name: profile?.displayName || profile?.name || user?.email?.split('@')?.[0] || 'ALIET Student',
            tier: myTier,
            xp: Number(profile?.xp || 0),
            department: profile?.department || 'Department',
            rollNumber: profile?.rollNumber || 'N/A',
            sourceLabel: 'Profile Medal Achievement',
        });

        if (ok) {
            show('Medal card downloaded.', 'success');
            return;
        }
        show('Could not generate medal card. Try again.', 'error');
    };

    const saveAvatarPreference = async () => {
        if (!user?.uid || savingAvatarPref) return;
        const normalized = avatarGender === 'female' ? 'female' : 'male';

        setSavingAvatarPref(true);
        try {
            await updateDoc(doc(db, 'users', user.uid), {
                gender: normalized,
                avatarType: normalized === 'female' ? 'girl_3d' : 'boy_3d',
                updatedAt: serverTimestamp(),
            });

            try {
                window.localStorage.setItem('alietGenderSelection', normalized);
            } catch {
                // no-op
            }

            setProfile((prev) => prev ? {
                ...prev,
                gender: normalized,
                avatarType: normalized === 'female' ? 'girl_3d' : 'boy_3d',
            } : prev);

            show('Avatar preference updated.', 'success');
        } catch (err) {
            console.error('Avatar preference save failed:', err);
            show('Could not save avatar preference.', 'error');
        } finally {
            setSavingAvatarPref(false);
        }
    };

    return (
        <div className="animate-fade-in max-w-5xl mx-auto space-y-6">
            <div className="glass-card p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                        <AnimatedProfileAvatar
                            seed={profile?.avatarSeed || profile?.uid || user?.uid || user?.email || 'user'}
                            tier={profile?.tier || 'Bronze'}
                            streakCount={profile?.streakCount || 0}
                            photoURL={profile?.photoURL || null}
                            gender={profile?.gender || 'male'}
                            avatarType={profile?.avatarType || null}
                            size="lg"
                            interactive={true}
                            showStats={false}
                        />
                        <div className="min-w-0">
                            <h2 className="text-2xl sm:text-3xl font-extrabold text-white truncate">{profile?.displayName || profile?.name || 'Portal User'}</h2>
                            <p className="text-sm text-slate-300 mt-1 truncate">{profile?.department || 'Department'} • {profile?.rollNumber || 'Roll Number'}</p>
                            <p className="text-xs font-bold text-atc-gold mt-2 uppercase tracking-wider">Rank {rankLabel}</p>
                        </div>
                    </div>
                    <Badge color="gold" size="sm" dot>{medalLabel}</Badge>
                </div>

                <div className="rounded-3xl border border-orange-400/30 bg-gradient-to-r from-orange-500/20 via-amber-400/10 to-red-500/15 p-5 sm:p-6">
                    <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-orange-200/90">🔥 Smart Score</p>
                    <p className="text-5xl sm:text-6xl font-black text-white mt-2 leading-none">{smartScore.toLocaleString()}</p>
                    <p className="text-xs text-orange-100/90 mt-3">Built from Points + Streak + Coin momentum</p>
                </div>

                <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Points</p>
                        <p className="text-2xl font-black text-white mt-1">{points.toLocaleString()}</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Streak</p>
                        <p className="text-2xl font-black text-orange-400 mt-1">{streak}</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Level</p>
                        <p className="text-2xl font-black text-atc-gold mt-1">{level}</p>
                    </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
                    <div className="flex items-center justify-between text-xs mb-3">
                        <p className="font-bold text-slate-300 uppercase tracking-wider">📊 Progress To Next Level</p>
                        <p className="text-slate-400">{xp.toLocaleString()} / {nextLevelXp.toLocaleString()} XP</p>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-700/60 overflow-hidden">
                        <div
                            className="h-full rounded-full bg-gradient-to-r from-atc-violet via-cyan-400 to-atc-gold transition-all duration-700"
                            style={{ width: `${levelProgress}%` }}
                        />
                    </div>
                </div>

                <div className="rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-cyan-500/10 via-slate-900/40 to-violet-500/10 p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div>
                            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-cyan-200/90">📡 Advanced Potential Signal</p>
                            <p className="text-2xl sm:text-3xl font-black text-white mt-1">{Math.round(potentialIndex * graphAnim)}/100</p>
                        </div>
                        <div className="text-right">
                            <p className="text-[11px] text-slate-300 font-bold uppercase tracking-wider">30-Day Projection</p>
                            <p className="text-xl font-black text-cyan-300">{Math.round(projected30dXp * graphAnim).toLocaleString()} XP</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-center">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Velocity</p>
                            <p className="text-lg font-black text-white mt-1">{Math.round(contributionVelocity * graphAnim)}</p>
                            <p className="text-[10px] text-slate-500">XP / day</p>
                        </div>
                        <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-center">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Consistency</p>
                            <p className="text-lg font-black text-orange-300 mt-1">{Math.round(consistencyIndex * graphAnim)}%</p>
                            <p className="text-[10px] text-slate-500">habit strength</p>
                        </div>
                        <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-center">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Influence</p>
                            <p className="text-lg font-black text-violet-300 mt-1">{Math.round(influenceScore * graphAnim)}%</p>
                            <p className="text-[10px] text-slate-500">impact score</p>
                        </div>
                        <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-center">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Next Tier ETA</p>
                            <p className="text-lg font-black text-cyan-300 mt-1">{tierGap === 0 ? 'Now' : (etaDays ? `${etaDays}d` : '—')}</p>
                            <p className="text-[10px] text-slate-500">to {nextTierLabel}</p>
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-950/40 border border-white/10 p-3">
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">7-Step Momentum Curve</p>
                            <p className="text-[11px] text-slate-500">higher is better</p>
                        </div>
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-20">
                            <polyline
                                fill="none"
                                stroke="rgba(34,211,238,0.95)"
                                strokeWidth="3"
                                points={sparklinePoints}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                style={{ strokeDasharray: 320, strokeDashoffset: Math.round(320 * (1 - graphAnim)) }}
                            />
                        </svg>
                        <div className="grid grid-cols-3 gap-2 mt-2">
                            <div>
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Target Gap</p>
                                <p className="text-sm font-bold text-white">{tierGap.toLocaleString()} XP</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Current Rank</p>
                                <p className="text-sm font-bold text-white">{rankLabel}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Focus</p>
                                <p className="text-sm font-bold text-cyan-300">Events + Claims</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid lg:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                        <h4 className="text-sm font-bold text-white mb-3">📈 Performance Graphs</h4>
                        <div className="grid sm:grid-cols-2 gap-4">
                            <div className="rounded-xl border border-white/10 bg-slate-950/40 p-3">
                                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-2">Weekly Velocity Bars</p>
                                <div className="h-28 flex items-end gap-2">
                                    {performanceBars.map((b) => (
                                        <div key={b.label} className="flex-1 flex flex-col items-center gap-1">
                                            <div
                                                className="w-full rounded-t-md bg-gradient-to-t from-cyan-500/40 to-cyan-300 origin-bottom transition-all duration-700"
                                                style={{ height: `${Math.max(6, Math.round(b.heightPct * graphAnim))}%` }}
                                                title={`${b.value} XP/day`}
                                            />
                                            <span className="text-[9px] text-slate-500 font-bold">{b.label}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-slate-950/40 p-3">
                                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-2">Contribution Mix</p>
                                <div className="flex items-center gap-3">
                                    <div className="w-20 h-20 rounded-full p-[7px]" style={donutStyle}>
                                        <div className="w-full h-full rounded-full bg-slate-900/95" />
                                    </div>
                                    <div className="space-y-1 text-[10px]">
                                        <p className="text-cyan-300 font-bold">Events: {Math.round((contributionMix.events / mixTotal) * 100)}%</p>
                                        <p className="text-violet-300 font-bold">Claims: {Math.round((contributionMix.claims / mixTotal) * 100)}%</p>
                                        <p className="text-amber-300 font-bold">Streak: {Math.round((contributionMix.streak / mixTotal) * 100)}%</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-slate-950/40 p-3 mt-4">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-2">30-Day XP Runway</p>
                            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-20">
                                <polyline
                                    fill="none"
                                    stroke="rgba(167,139,250,0.95)"
                                    strokeWidth="3"
                                    points={projectionPoints}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    style={{ strokeDasharray: 320, strokeDashoffset: Math.round(320 * (1 - graphAnim)) }}
                                />
                            </svg>
                            <p className="text-[10px] text-slate-500 mt-1">Projected from current contribution velocity trend.</p>
                        </div>
                    </div>

                    <div className="leadership-arena rounded-2xl border border-amber-300/20 bg-gradient-to-br from-amber-500/10 via-slate-900/50 to-yellow-500/10 p-4">
                        <div className="arena-header mb-3">
                            <span className="badge inline-flex px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.14em] border border-amber-300/30 bg-amber-300/10 text-amber-200">A-HACKS 2026 Special</span>
                            <h4 className="text-base sm:text-lg font-black text-white mt-2">
                                The Leadership Race:{' '}
                                <span className="dept-name text-amber-200">{profile?.department || 'Department'}</span>
                            </h4>
                            <p className="text-xs text-slate-300 mt-1">Only Gold-Tier legends qualify for the Core Team.</p>
                        </div>

                        {previewLoading ? (
                            <div className="py-6 flex justify-center"><Spinner size="md" /></div>
                        ) : (
                            <div className="candidates-grid space-y-3">
                                {previewLeaders.map((l) => (
                                    <div
                                        key={l.uid}
                                        className="candidate-card gold-glow rounded-2xl border border-amber-300/25 bg-black/25 backdrop-blur-sm px-3 py-3"
                                        style={{ opacity: 0.75 + (graphAnim * 0.25), transform: `translateY(${Math.round((1 - graphAnim) * 8)}px)` }}
                                    >
                                        <div className="profile-section flex items-center gap-3">
                                            <div className="avatar-container relative">
                                                <Avatar seed={l.avatarSeed || l.uid || l.name} size="md" className="contestant-img" />
                                                {l.rank === 1 && <div className="crown-icon absolute -top-2 -right-2 text-lg">👑</div>}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs text-amber-200 font-black uppercase tracking-wider">Rank #{l.rank}</p>
                                                <h5 className="text-sm text-white font-bold truncate">{l.name}</h5>
                                                <span className="xp-display text-xs font-black text-orange-300">🔥 {l.xp.toLocaleString()} XP</span>
                                            </div>
                                        </div>

                                        <div className="stats-breakdown grid grid-cols-2 gap-2 mt-3">
                                            <div className="stat rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-slate-300">
                                                <span className="text-slate-400">Events:</span> {Number(l.eventsCount || 0)}
                                            </div>
                                            <div className="stat rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-slate-300">
                                                <span className="text-slate-400">Claims:</span> {Number(l.claimsCount || 0)}
                                            </div>
                                        </div>

                                        <button type="button" className="btn-vote mt-3 w-full rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs font-black text-amber-100 hover:bg-amber-300/20 transition-colors">
                                            Vote for Lead
                                        </button>
                                    </div>
                                ))}
                                {previewLeaders.length === 0 && <p className="text-xs text-slate-500 py-3">No gold-tier candidates found for this department right now.</p>}
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                        <h4 className="text-sm font-bold text-white mb-3">📌 Recent Activity</h4>
                        <div className="space-y-2">
                            {recentActivity.map((item, idx) => (
                                <div key={`${item.label}-${idx}`} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                                    <p className="text-xs font-bold text-slate-300">{item.label}</p>
                                    <div className="flex items-center justify-between mt-1">
                                        <p className="text-sm text-white font-semibold">{item.value}</p>
                                        <p className="text-[10px] text-slate-500 uppercase tracking-wider">{item.time}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <h4 className="text-sm font-bold text-white mb-3">Avatar Settings</h4>
                    <p className="text-xs text-slate-400 mb-3">Choose your default 3D avatar style when no custom photo is available.</p>
                    <div className="flex gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={() => setAvatarGender('male')}
                            className={`px-4 py-2 text-xs font-bold rounded-lg border transition-all ${avatarGender === 'male'
                                ? 'bg-atc-violet/20 border-atc-violet/60 text-white'
                                : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'}`}
                        >
                            Boy Avatar
                        </button>
                        <button
                            type="button"
                            onClick={() => setAvatarGender('female')}
                            className={`px-4 py-2 text-xs font-bold rounded-lg border transition-all ${avatarGender === 'female'
                                ? 'bg-atc-violet/20 border-atc-violet/60 text-white'
                                : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'}`}
                        >
                            Girl Avatar
                        </button>
                        <button
                            type="button"
                            onClick={saveAvatarPreference}
                            disabled={savingAvatarPref}
                            className="btn-secondary text-xs"
                        >
                            {savingAvatarPref ? 'Saving...' : 'Save Avatar Preference'}
                        </button>
                    </div>
                </div>

                {role !== 'admin' && (
                    <div className="mt-2 p-4 rounded-2xl border border-white/10 bg-white/5">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Share My Medal</p>
                                <h4 className="text-lg font-bold text-white mt-1">{medalEmoji} {medalLabel}</h4>
                                <p className="text-xs text-slate-400 mt-1">Tier: {myTier} • XP: {(profile?.xp || 0).toLocaleString()}</p>
                            </div>
                            <div className="flex gap-2 flex-wrap">
                                <button onClick={shareOnLinkedIn} className="btn-secondary text-xs flex items-center gap-2">
                                    <Share2 size={14} /> LinkedIn
                                </button>
                                <button onClick={shareOnInstagramStory} className="btn-primary text-xs flex items-center gap-2">
                                    <Share2 size={14} /> Instagram Story
                                </button>
                                <button onClick={downloadMyMedalCard} className="btn-secondary text-xs flex items-center gap-2">
                                    <HardDrive size={14} /> Medal Card
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="flex justify-between items-center px-2">
                <p className="text-xs text-slate-600 italic">Member since {profile?.joinedAt?.toDate?.()?.toLocaleDateString() || 'Recently'}</p>
                <button className="text-xs font-bold text-red-500/50 hover:text-red-500 transition-colors uppercase tracking-widest">Request Account Deletion</button>
            </div>
        </div>
    );
}

function EventsPage() {
    const { role } = useAuth();
    const [activeTab, setActiveTab] = useState('browse');
    const canSelfCheckIn = role !== 'admin';
    const canScanAttendance = role === 'admin' || role === 'contributor' || role === 'core_member';

    if (role === 'admin') {
        return <AdminEventManager />;
    }

    const tabs = [
        { id: 'browse', label: 'Browse Events' },
        { id: 'my-events', label: 'My Registrations' },
    ];
    if (canSelfCheckIn) {
        tabs.push({ id: 'self-checkin', label: 'Scan Event QR' });
    }
    if (canScanAttendance) {
        tabs.push({ id: 'scan', label: 'Attendance Scanner' });
    }

    return (
        <div className="animate-fade-in space-y-8">
            <div className="flex items-center justify-between">
                <h3 className="text-3xl font-bold">Club Events</h3>
                <div className="flex gap-2 flex-wrap">
                    {tabs.map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${activeTab === tab.id
                                ? 'bg-atc-violet/20 border-atc-violet/50 text-white'
                                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            <div>
                {activeTab === 'browse' && <EventsBrowser />}
                {activeTab === 'my-events' && <MyEventsPage />}
                {activeTab === 'self-checkin' && canSelfCheckIn && <StudentCheckInScanner />}
                {activeTab === 'scan' && canScanAttendance && <QRScanner />}
            </div>
        </div>
    );
}

