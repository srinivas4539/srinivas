import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, Flame, Trophy, Star, ChevronRight, Sparkles } from 'lucide-react';

const TIERS = [
    {
        name: 'Bronze',
        icon: '🥉',
        xp: '0–499 XP',
        color: 'border-orange-700/40 bg-orange-900/10',
        textColor: 'text-orange-400',
        perks: ['Member Badge', 'Join Events', 'Basic Portfolio'],
        emoji: '🌱',
    },
    {
        name: 'Silver',
        icon: '🥈',
        xp: '500–1,999 XP',
        color: 'border-violet-600/40 bg-violet-900/10',
        textColor: 'text-violet-400',
        perks: ['Priority Registration', 'Special Workshops', 'Merit Certificate'],
        emoji: '⚡',
    },
    {
        name: 'Gold',
        icon: '🥇',
        xp: '2,000+ XP',
        color: 'border-yellow-500/40 bg-yellow-900/10',
        textColor: 'text-yellow-400',
        perks: ['Core Team Eligibility', 'Premium Workshops', 'Gold Member ID Card'],
        emoji: '🔥',
    },
];

const STATS = [
    { icon: '🎓', num: '2k+', label: 'Active Members' },
    { icon: '📅', num: '50+', label: 'Events Hosted' },
    { icon: '⚡', num: '120k', label: 'Total XP Earned' },
    { icon: '🔥', num: '4.8★', label: 'Member Rating' },
];

const FEATURES = [
    { icon: '📱', title: 'Scan & Earn', desc: 'Attend events, scan QR codes, and collect XP instantly.' },
    { icon: '🏆', title: 'Climb the Ranks', desc: 'Rise through Bronze, Silver, and Gold tiers.' },
    { icon: '🔥', title: 'Keep your Streak', desc: 'Attend 3 consecutive events to unlock fire bonuses.' },
    { icon: '💎', title: 'Coin Rewards', desc: 'Spend coins on event discounts and exclusive perks.' },
];

function FeatureCard({ icon, title, desc }) {
    return (
        <div className="duo-card p-6 flex flex-col items-start gap-4 hover:border-violet-500/40 group transition-all">
            <div className="text-4xl">{icon}</div>
            <div>
                <p className="text-white font-black text-lg mb-1">{title}</p>
                <p className="text-sm font-semibold" style={{ color: 'var(--duo-muted)' }}>{desc}</p>
            </div>
            <ChevronRight size={18} className="text-violet-400 mt-auto group-hover:translate-x-1 transition-transform" />
        </div>
    );
}

function TierCard({ tier }) {
    return (
        <div className={`duo-card p-8 group hover:-translate-y-2 border-2 ${tier.color} transition-all duration-300`}>
            <div className="flex items-center justify-between mb-6">
                <span className="text-5xl">{tier.icon}</span>
                <span className="text-3xl">{tier.emoji}</span>
            </div>
            <h4 className={`text-2xl font-black uppercase mb-1 ${tier.textColor}`}>{tier.name}</h4>
            <p className="text-xs font-black uppercase tracking-widest mb-6" style={{ color: 'var(--duo-muted)' }}>{tier.xp}</p>
            <ul className="space-y-3 mb-8 border-t border-white/5 pt-6">
                {tier.perks.map((perk, i) => (
                    <li key={i} className="flex items-center gap-3 text-sm font-bold text-white">
                        <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs" style={{ background: 'var(--duo-green)', color: 'white' }}>✓</span>
                        {perk}
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default function Landing() {
    const navigate = useNavigate();
    const [scrolled, setScrolled] = useState(false);
    const [xp] = useState(348);
    const [streak] = useState(7);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 50);
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    return (
        <div className="min-h-screen overflow-x-hidden" style={{ background: 'var(--duo-bg)', color: 'var(--duo-text)' }}>

            {/* ── Navbar ── */}
            <nav className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 px-6 py-4 flex items-center justify-between
                ${scrolled ? 'border-b border-white/5' : ''}`}
                style={{ backdropFilter: scrolled ? 'blur(20px)' : 'none', backgroundColor: scrolled ? 'rgba(19,31,36,0.9)' : 'transparent' }}>

                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl flex items-center justify-center font-black text-white text-lg shadow-lg"
                        style={{ background: 'var(--duo-green)' }}>A</div>
                    <span className="font-black text-xl tracking-tight text-white">ATC<span className="font-black" style={{ color: 'var(--duo-green)' }}>.</span></span>
                </div>

                <div className="hidden md:flex items-center gap-8 text-xs font-black uppercase tracking-widest" style={{ color: 'var(--duo-muted)' }}>
                    <a href="#features" className="hover:text-white transition-colors">Features</a>
                    <a href="#tiers" className="hover:text-white transition-colors">Tiers</a>
                    <a href="#join" className="hover:text-white transition-colors">Join</a>
                </div>

                <button onClick={() => navigate('/student/login')} className="btn-primary py-2.5 px-6 text-xs">
                    Log In
                </button>
            </nav>

            {/* ── Hero ── */}
            <section className="relative pt-36 pb-24 px-6 text-center overflow-hidden">
                {/* Glow orbs */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full pointer-events-none -z-10"
                    style={{ background: 'radial-gradient(ellipse, rgba(139,92,246,0.08) 0%, transparent 70%)' }} />

                {/* Live indicator */}
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full mb-10 text-xs font-black uppercase tracking-widest"
                    style={{ background: 'rgba(139,92,246,0.1)', border: '1.5px solid rgba(139,92,246,0.25)', color: 'var(--duo-green)' }}>
                    <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: 'var(--duo-green)' }} />
                    New Events Announced • Check Dashboard
                </div>

                {/* Headline */}
                <h1 className="text-6xl md:text-8xl font-black leading-tight tracking-tight mb-6 animate-slide-up">
                    Level Up Your{' '}
                    <span className="inline-block" style={{ color: 'var(--duo-green)' }}>
                        Campus Life
                    </span>
                </h1>
                <p className="max-w-xl mx-auto text-lg font-semibold mb-10 animate-fade-in"
                    style={{ color: 'var(--duo-muted)' }}>
                    The gamified platform of <strong className="text-white">ALIET Techpreneur Club</strong>. Earn XP, climb the leaderboard, and unlock your potential.
                </p>

                {/* Hero CTA */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-slide-up mb-20">
                    <button onClick={() => navigate('/student/login')} className="btn-primary text-base h-14 px-10 w-full sm:w-auto">
                        🚀 Get Started — It's Free
                    </button>
                    <button onClick={() => navigate('/admin/login')} className="btn-secondary text-base h-14 px-10 w-full sm:w-auto">
                        🔑 Admin Login
                    </button>
                </div>

                {/* Sample XP Card */}
                <div className="max-w-sm mx-auto duo-card p-6 text-left animate-bounce-in">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl" style={{ background: 'rgba(139,92,246,0.1)', border: '2px solid rgba(139,92,246,0.2)' }}>
                                🎓
                            </div>
                            <div>
                                <p className="font-black text-white">Your Profile</p>
                                <p className="text-xs font-bold" style={{ color: 'var(--duo-muted)' }}>Silver Tier Member</p>
                            </div>
                        </div>
                        <div className="streak-badge">
                            🔥 {streak} day
                        </div>
                    </div>
                    {/* XP Bar */}
                    <div className="mb-3">
                        <div className="flex justify-between text-xs font-black mb-2" style={{ color: 'var(--duo-muted)' }}>
                            <span>XP Progress</span>
                            <span style={{ color: 'var(--duo-green)' }}>{xp} / 500</span>
                        </div>
                        <div className="xp-bar-track">
                            <div className="xp-bar-fill" style={{ width: `${(xp / 500) * 100}%` }} />
                        </div>
                    </div>
                    <div className="flex gap-2 mt-4">
                        <div className="xp-badge">⚡ {xp} XP</div>
                        <div className="tier-badge">🥈 Silver</div>
                    </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl mx-auto mt-16">
                    {STATS.map((s, i) => (
                        <div key={i} className="stat-box">
                            <div className="text-2xl mb-1">{s.icon}</div>
                            <p className="text-2xl font-black text-white">{s.num}</p>
                            <p className="text-[10px] font-black uppercase tracking-wider mt-1" style={{ color: 'var(--duo-muted)' }}>{s.label}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* ── Features ── */}
            <section id="features" className="py-24 px-6">
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-14">
                        <p className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: 'var(--duo-green)' }}>How it works</p>
                        <h2 className="text-4xl font-black text-white">Built for Club Warriors</h2>
                    </div>
                    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
                        {FEATURES.map((f, i) => <FeatureCard key={i} {...f} />)}
                    </div>
                </div>
            </section>

            <section className="how-it-works">
                <h2>Turn Work into Points</h2>
                <div className="steps-grid">
                    <div className="step"><span>01</span><p>Scan QR at ALIET Events</p></div>
                    <div className="step"><span>02</span><p>Log "Invisible Labor" (Coding/Design)</p></div>
                    <div className="step"><span>03</span><p>Admin Verifies &amp; XP Awarded</p></div>
                </div>
            </section>

            {/* ── Tiers ── */}
            <section id="tiers" className="py-24 px-6" style={{ background: 'rgba(0,0,0,0.2)' }}>
                <div className="max-w-5xl mx-auto">
                    <div className="text-center mb-14">
                        <p className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: 'var(--duo-gold)' }}>Ascension System</p>
                        <h2 className="text-4xl font-black text-white">Your Journey Awaits</h2>
                        <p className="mt-3 font-semibold" style={{ color: 'var(--duo-muted)' }}>Earn XP. Climb tiers. Unlock exclusive privileges.</p>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        {TIERS.map((t, i) => <TierCard key={i} tier={t} />)}
                    </div>
                </div>
            </section>

            {/* ── CTA Join ── */}
            <section id="join" className="py-24 px-6">
                <div className="max-w-2xl mx-auto text-center duo-card p-12 border-violet-500/20"
                    style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.06) 0%, rgba(19,31,36,1) 100%)' }}>
                    <div className="text-6xl mb-6 animate-float">🎖️</div>
                    <h2 className="text-4xl font-black text-white mb-4">Ready to Start Your Journey?</h2>
                    <p className="font-semibold mb-8" style={{ color: 'var(--duo-muted)' }}>Join 2,000+ ALIET students already on the leaderboard. Log in with your roll number to begin.</p>
                    <button onClick={() => navigate('/student/login')} className="btn-primary text-lg h-14 px-12">
                        🚀 Join Now
                    </button>
                </div>
            </section>

            {/* ── Footer ── */}
            <footer className="py-12 px-6 border-t" style={{ borderColor: 'var(--duo-card-border)' }}>
                <div className="max-w-5xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-white"
                            style={{ background: 'var(--duo-green)' }}>A</div>
                        <span className="font-black text-white text-lg">ATC Portal</span>
                    </div>
                    <p className="text-xs font-bold" style={{ color: 'var(--duo-muted)' }}>
                        © 2026 ALIET Techpreneur Club • Andhra Loyola Institute, Vijayawada
                    </p>
                    <div className="flex gap-6 text-xs font-black uppercase tracking-widest" style={{ color: 'var(--duo-muted)' }}>
                        <a href="#" className="hover:text-white transition-colors">Privacy</a>
                        <a href="#" className="hover:text-white transition-colors">Terms</a>
                    </div>
                </div>
            </footer>
        </div>
    );
}

