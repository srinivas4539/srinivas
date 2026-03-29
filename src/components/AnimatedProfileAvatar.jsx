import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

// 🎭 Animated Avatar with 3D Rotating Effect
export function AnimatedProfileAvatar({ 
    seed, 
    tier = 'Bronze',
    streakCount = 0,
    photoURL = null,
    gender = 'male',
    avatarType = null,
    size = 'lg',
    interactive = true,
    showStats = true
}) {
    const containerRef = useRef(null);
    const avatarRef = useRef(null);
    const [isHovered, setIsHovered] = useState(false);
    const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

    const sizeMap = {
        sm: 'w-16 h-16',
        md: 'w-24 h-24',
        lg: 'w-32 h-32',
        xl: 'w-48 h-48'
    };

    const borderMap = {
        Bronze: 'from-amber-600 to-amber-400',
        Silver: 'from-slate-400 to-slate-300',
        Gold: 'from-yellow-400 to-yellow-200'
    };

    const getTierGlow = (tier) => {
        const glows = {
            Bronze: 'shadow-[0_0_30px_rgba(217,119,6,0.6)]',
            Silver: 'shadow-[0_0_30px_rgba(148,163,184,0.6)]',
            Gold: 'shadow-[0_0_30px_rgba(250,204,21,0.8)]'
        };
        return glows[tier] || glows.Bronze;
    };

    // Animate entrance
    useEffect(() => {
        if (avatarRef.current) {
            gsap.fromTo(
                avatarRef.current,
                { 
                    scale: 0.8,
                    opacity: 0,
                    rotateZ: -10
                },
                {
                    scale: 1,
                    opacity: 1,
                    rotateZ: 0,
                    duration: 0.8,
                    ease: 'back.out(1.5)'
                }
            );
        }
    }, []);

    // Handle mouse move for interactive 3D effect
    useEffect(() => {
        if (!interactive || !containerRef.current) return;

        const handleMouseMove = (e) => {
            const rect = containerRef.current.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            
            const x = e.clientX - centerX;
            const y = e.clientY - centerY;
            
            setMousePos({ x: x / 20, y: y / 20 });

            if (avatarRef.current && isHovered) {
                gsap.to(avatarRef.current, {
                    rotateY: -x / 10,
                    rotateX: y / 10,
                    duration: 0.3,
                });
            }
        };

        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, [interactive, isHovered]);

    const handleHoverEnter = () => {
        setIsHovered(true);
        gsap.to(avatarRef.current, {
            scale: 1.1,
            duration: 0.3,
        });
    };

    const handleHoverExit = () => {
        setIsHovered(false);
        gsap.to(avatarRef.current, {
            rotateX: 0,
            rotateY: 0,
            scale: 1,
            duration: 0.5,
            ease: 'elastic.out(1, 0.5)'
        });
    };

    const styles = ['bottts-neutral', 'adventurer', 'identicon', 'thumbs'];
    const hash = String(seed || 'guest').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const style = styles[hash % styles.length];
    const safeSeed = encodeURIComponent(String(seed || 'guest'));
    const initial = String(seed || 'G').trim().charAt(0).toUpperCase();

    const normalizedGender = String(gender || '').toLowerCase();
    const prefersGirl = avatarType === 'girl_3d' || ['female', 'girl', 'f', 'woman'].includes(normalizedGender);
    const default3DAsset = prefersGirl ? '/avatars/girl-3d.svg' : '/avatars/boy-3d.svg';
    const dicebearSrc = `https://api.dicebear.com/7.x/${style}/svg?seed=${safeSeed}`;
    const avatarSrc = photoURL || default3DAsset || dicebearSrc;

    const tierEffects = {
        Bronze: {
            ring: 'border border-amber-400/60',
            ringStyle: { animation: 'tierBronzePulse 2.4s ease-in-out infinite' },
            aura: 'bg-amber-400/20',
        },
        Silver: {
            ring: 'border-2 border-slate-300/80',
            ringStyle: { animation: 'tierSilverRotate 6s linear infinite' },
            aura: 'bg-slate-300/15',
        },
        Gold: {
            ring: 'border-2 border-yellow-300/80',
            ringStyle: { animation: 'tierGoldRadiance 2.1s ease-in-out infinite' },
            aura: 'bg-yellow-300/20',
        },
    };
    const tierEffect = tierEffects[tier] || tierEffects.Bronze;

    return (
        <div 
            ref={containerRef}
            className="relative flex flex-col items-center gap-4"
            onMouseEnter={handleHoverEnter}
            onMouseLeave={handleHoverExit}
        >
            {/* Avatar Container with 3D effect */}
            <div 
                className={`relative ${sizeMap[size]} cursor-pointer`}
                style={{
                    perspective: '1200px',
                }}
            >
                <div
                    ref={avatarRef}
                    className={`
                        w-full h-full rounded-3xl overflow-hidden
                        bg-gradient-to-br ${borderMap[tier]} p-1
                        flex items-center justify-center
                        ${getTierGlow(tier)}
                        transition-all
                    `}
                    style={{
                        transformStyle: 'preserve-3d',
                        boxShadow: isHovered 
                            ? `0 0 40px 20px ${tier === 'Gold' ? 'rgba(250,204,21,0.3)' : tier === 'Silver' ? 'rgba(148,163,184,0.3)' : 'rgba(217,119,6,0.3)'}` 
                            : undefined
                    }}
                >
                    <div
                        className={`absolute -inset-1 rounded-[1.7rem] pointer-events-none ${tierEffect.ring}`}
                        style={tierEffect.ringStyle}
                    />
                    <div className={`absolute -inset-2 rounded-[2rem] blur-xl pointer-events-none ${tierEffect.aura}`} />

                    {/* Inner Avatar Frame */}
                    <div className="w-full h-full rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 border border-white/20 flex items-center justify-center overflow-hidden backdrop-blur-sm">
                        {/* Animated background pattern */}
                        <div className="absolute inset-0 opacity-30">
                            <div 
                                className="w-full h-full"
                                style={{
                                    backgroundImage: `radial-gradient(circle at ${50 + mousePos.x}% ${50 - mousePos.y}%, rgba(139, 92, 246, 0.4) 0%, transparent 60%)`,
                                    transition: 'background 0.2s ease',
                                }}
                            />
                        </div>

                        {/* Avatar Image */}
                        {!avatarLoadFailed ? (
                            <img 
                                src={avatarSrc} 
                                alt="avatar" 
                                className="w-full h-full relative z-10 object-cover"
                                style={{
                                    filter: isHovered ? 'brightness(1.1) saturate(1.2)' : 'brightness(1) saturate(1)',
                                    transition: 'filter 0.3s ease'
                                }}
                                onError={(e) => {
                                    if (e.currentTarget.src.includes('dicebear')) {
                                        setAvatarLoadFailed(true);
                                        return;
                                    }
                                    e.currentTarget.src = dicebearSrc;
                                }}
                            />
                        ) : (
                            <div className="w-full h-full relative z-10 grid place-items-center bg-gradient-to-br from-slate-700 to-slate-900 text-3xl font-black text-white/90">
                                {initial}
                            </div>
                        )}
                    </div>
                </div>

                {/* Tier Badge - Floating */}
                <div className={`absolute -bottom-2 -right-2 w-12 h-12 rounded-full border-4 border-slate-900 flex items-center justify-center font-bold text-white text-xs z-20 ${
                    tier === 'Gold' 
                        ? 'bg-gradient-to-br from-yellow-400 to-yellow-600 shadow-lg shadow-yellow-500/50'
                        : tier === 'Silver'
                        ? 'bg-gradient-to-br from-slate-300 to-slate-500 shadow-lg shadow-slate-400/50'
                        : 'bg-gradient-to-br from-amber-500 to-amber-700 shadow-lg shadow-amber-600/50'
                }`}
                style={{
                    animation: 'float 3s ease-in-out infinite',
                    animationDelay: '0s'
                }}
                >
                    {tier === 'Gold' ? '⭐' : tier === 'Silver' ? '✨' : '🔥'}
                </div>

                {tier === 'Gold' && (
                    <div
                        className="absolute -top-7 left-1/2 -translate-x-1/2 text-xl z-30 pointer-events-none"
                        style={{ animation: 'tierCrownFloat 2.8s ease-in-out infinite' }}
                    >
                        👑
                    </div>
                )}

                {/* Streak Indicator - Pulsing */}
                {streakCount > 0 && (
                    <div className="absolute -top-2 -left-2 w-10 h-10 rounded-full border-4 border-slate-900 flex items-center justify-center font-bold text-xs z-20 bg-gradient-to-br from-orange-400 to-red-600 text-white shadow-lg shadow-orange-500/50"
                    style={{
                        animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite'
                    }}
                    >
                        {Number(streakCount)}
                    </div>
                )}

                {/* Shine effect on hover */}
                {isHovered && (
                    <div 
                        className="absolute inset-0 rounded-3xl pointer-events-none"
                        style={{
                            background: 'linear-gradient(135deg, rgba(255,255,255,0.3) 0%, transparent 50%, transparent 100%)',
                            animation: 'shimmer 2s infinite',
                        }}
                    />
                )}
            </div>

            {/* Stats Display */}
            {showStats && (
                <div className="w-full flex flex-col gap-2">
                    <div className="text-center">
                        <p className="text-xs text-slate-400 uppercase tracking-widest font-bold">Tier</p>
                        <p className={`text-sm font-bold ${
                            tier === 'Gold' ? 'text-yellow-400' : 
                            tier === 'Silver' ? 'text-slate-300' : 
                            'text-amber-600'
                        }`}>{tier}</p>
                    </div>
                    {streakCount > 0 && (
                        <div className="text-center">
                            <p className="text-xs text-slate-400 uppercase tracking-widest font-bold">Current Streak</p>
                            <p className="text-sm font-bold text-orange-400">{streakCount}🔥</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// 🌀 Enhanced Profile Card with Animation
export function AnimatedProfileCard({ 
    profile,
    stats = {}
}) {
    const cardRef = useRef(null);
    const [isHovered, setIsHovered] = useState(false);

    useEffect(() => {
        if (cardRef.current && isHovered) {
            gsap.to(cardRef.current, {
                y: -10,
                boxShadow: '0 20px 50px rgba(139, 92, 246, 0.3)',
                duration: 0.4,
                ease: 'power2.out'
            });
        } else if (cardRef.current) {
            gsap.to(cardRef.current, {
                y: 0,
                boxShadow: '0 10px 30px rgba(0, 0, 0, 0.3)',
                duration: 0.4,
                ease: 'power2.out'
            });
        }
    }, [isHovered]);

    return (
        <div
            ref={cardRef}
            className="relative bg-gradient-to-br from-slate-800/50 to-slate-900/50 border border-white/10 rounded-3xl p-8 backdrop-blur-sm hover:border-atc-violet/50 transition-colors"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            {/* Animated background gradient */}
            <div className="absolute inset-0 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                style={{
                    background: 'radial-gradient(circle at var(--x, 50%) var(--y, 50%), rgba(139, 92, 246, 0.1) 0%, transparent 80%)',
                }}
            />

            <div className="relative z-10">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                    {/* Avatar */}
                    <div className="flex-shrink-0">
                        <AnimatedProfileAvatar 
                            seed={profile?.avatarSeed || profile?.uid || 'user'}
                            tier={profile?.tier || 'Bronze'}
                            streakCount={profile?.streakCount || 0}
                            photoURL={profile?.photoURL || null}
                            gender={profile?.gender || 'male'}
                            avatarType={profile?.avatarType || null}
                            size="lg"
                            interactive={true}
                        />
                    </div>

                    {/* Profile Info */}
                    <div className="flex-1 text-center sm:text-left">
                        <h1 className="text-3xl font-bold text-white mb-1">{profile?.displayName || 'Student'}</h1>
                        <p className="text-slate-400 mb-4">{profile?.rollNumber || 'ALIET'} • {profile?.department || 'CSE'}</p>

                        {/* Status Badges */}
                        <div className="flex flex-wrap gap-2 justify-center sm:justify-start mb-4">
                            <span className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                                profile?.tier === 'Gold'
                                    ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'
                                    : profile?.tier === 'Silver'
                                    ? 'bg-slate-400/20 text-slate-300 border border-slate-400/30'
                                    : 'bg-amber-600/20 text-amber-300 border border-amber-600/30'
                            }`}>
                                {profile?.tier || 'Bronze'} Tier
                            </span>
                            {profile?.streakCount >= 3 && (
                                <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-500/20 text-orange-300 border border-orange-500/30 whitespace-nowrap">
                                    {profile?.streakCount}🔥 On Fire
                                </span>
                            )}
                            {stats?.eventsAttended > 0 && (
                                <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 whitespace-nowrap">
                                    {stats.eventsAttended} Events
                                </span>
                            )}
                        </div>

                        {/* Bio */}
                        {profile?.bio && (
                            <p className="text-sm text-slate-300 leading-relaxed mb-4 italic">"{profile.bio}"</p>
                        )}

                        {/* Quick Stats Row */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <StatPill 
                                icon="⭐" 
                                label="XP" 
                                value={profile?.xp || 0}
                                color="purple"
                            />
                            <StatPill 
                                icon="🏆" 
                                label="Rank" 
                                value={stats?.rank || '-'}
                                color="gold"
                            />
                            <StatPill 
                                icon="🔥" 
                                label="Streak" 
                                value={profile?.streakCount || 0}
                                color="orange"
                            />
                            <StatPill 
                                icon="💡" 
                                label="Claims" 
                                value={stats?.claims || 0}
                                color="blue"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// 📊 Stat Pill Component
function StatPill({ icon, label, value, color = 'purple' }) {
    const colorMap = {
        purple: 'from-purple-600/30 to-purple-700/10 border-purple-500/30 text-purple-300',
        gold: 'from-yellow-600/30 to-yellow-700/10 border-yellow-500/30 text-yellow-300',
        orange: 'from-orange-600/30 to-orange-700/10 border-orange-500/30 text-orange-300',
        blue: 'from-blue-600/30 to-blue-700/10 border-blue-500/30 text-blue-300',
    };

    return (
        <div className={`bg-gradient-to-br ${colorMap[color]} border rounded-lg p-2 text-center transition-all hover:scale-105`}>
            <div className="text-lg">{icon}</div>
            <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">{label}</p>
            <p className="text-sm font-bold">{value}</p>
        </div>
    );
}

// 🎬 Profile Header with Animated Background
export function AnimatedProfileHeader({ profile, onBack }) {
    const headerRef = useRef(null);

    useEffect(() => {
        // Animate header elements on mount
        if (headerRef.current) {
            const elements = headerRef.current.querySelectorAll('[data-animate]');
            gsap.fromTo(
                elements,
                { y: 20, opacity: 0 },
                { 
                    y: 0, 
                    opacity: 1, 
                    duration: 0.6, 
                    stagger: 0.1,
                    ease: 'power2.out'
                }
            );
        }
    }, []);

    return (
        <div 
            ref={headerRef}
            className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-slate-800 to-slate-900 border border-white/10 p-8"
        >
            {/* Animated background elements */}
            <div className="absolute inset-0 overflow-hidden">
                <div className="absolute top-0 right-0 w-96 h-96 bg-atc-violet/5 blur-3xl rounded-full animate-pulse" />
                <div className="absolute bottom-0 left-0 w-96 h-96 bg-purple-600/5 blur-3xl rounded-full animate-pulse" style={{ animationDelay: '1s' }} />
            </div>

            <div className="relative z-10 flex items-start justify-between">
                <div data-animate>
                    <h2 className="text-4xl font-bold text-white mb-2">{profile?.displayName}</h2>
                    <p className="text-slate-400">{profile?.rollNumber || 'Student'}</p>
                </div>
                {onBack && (
                    <button 
                        onClick={onBack}
                        data-animate
                        className="px-6 py-2 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-all hover:scale-105 text-slate-300 font-bold"
                    >
                        ← Back
                    </button>
                )}
            </div>
        </div>
    );
}
