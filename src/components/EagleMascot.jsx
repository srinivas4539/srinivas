import { useState, useEffect } from 'react';

// 🦅 Eagle Mascot Component with Duolingo-inspired animations
export function EagleMascot({ expression = 'happy', size = 'md', floating = true }) {
    const [bounce, setBounce] = useState(false);

    useEffect(() => {
        if (floating) {
            const interval = setInterval(() => setBounce(prev => !prev), 2000);
            return () => clearInterval(interval);
        }
    }, [floating]);

    const sizes = {
        sm: 'w-16 h-16',
        md: 'w-24 h-24',
        lg: 'w-40 h-40',
        xl: 'w-56 h-56'
    };

    const expressions = {
        happy: '😊',
        excited: '🤩',
        celebrating: '🎉',
        encouraging: '👍',
        thinking: '🤔',
        proud: '😌'
    };

    return (
        <div
            className={`${sizes[size]} transition-all duration-500 ${
                bounce && floating ? 'transform translate-y-2' : ''
            }`}
        >
            <div className="relative w-full h-full flex items-center justify-center">
                {/* Eagle SVG */}
                <svg
                    viewBox="0 0 100 100"
                    className="w-full h-full drop-shadow-lg"
                    style={{
                        filter: 'drop-shadow(0 10px 20px rgba(139, 92, 246, 0.3))'
                    }}
                >
                    {/* Eagle Body */}
                    <ellipse cx="50" cy="60" rx="20" ry="25" fill="#8B5CF6" />
                    
                    {/* Eagle Head */}
                    <circle cx="50" cy="35" r="18" fill="#9F7AEA" />
                    
                    {/* Eyes */}
                    <circle cx="45" cy="32" r="4" fill="#FFFFFF" />
                    <circle cx="55" cy="32" r="4" fill="#FFFFFF" />
                    <circle cx="45" cy="32" r="2.5" fill="#000000" />
                    <circle cx="55" cy="32" r="2.5" fill="#000000" />
                    
                    {/* Beak */}
                    <polygon points="58,35 68,33 58,37" fill="#F59E0B" />
                    
                    {/* Wings */}
                    <path
                        d="M 35 55 Q 25 50 20 60 Q 25 65 35 60"
                        fill="#7C3AED"
                        opacity="0.8"
                    />
                    <path
                        d="M 65 55 Q 75 50 80 60 Q 75 65 65 60"
                        fill="#7C3AED"
                        opacity="0.8"
                    />
                    
                    {/* Talons */}
                    <line x1="45" y1="85" x2="45" y2="95" stroke="#8B5CF6" strokeWidth="2" />
                    <line x1="55" y1="85" x2="55" y2="95" stroke="#8B5CF6" strokeWidth="2" />
                </svg>

                {/* Expression Emoji */}
                <div className="absolute -top-2 -right-2 text-3xl animate-bounce">
                    {expressions[expression]}
                </div>
            </div>
        </div>
    );
}

// 🎉 Celebration Animation
export function CelebrationAnimation({ trigger, onComplete }) {
    const [show, setShow] = useState(false);

    useEffect(() => {
        if (trigger) {
            setShow(true);
            setTimeout(() => {
                setShow(false);
                onComplete?.();
            }, 2000);
        }
    }, [trigger, onComplete]);

    if (!show) return null;

    return (
        <div className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center">
            {/* Confetti particles */}
            {[...Array(20)].map((_, i) => (
                <div
                    key={i}
                    className="absolute animate-pulse"
                    style={{
                        left: `${Math.random() * 100}%`,
                        top: `${Math.random() * 100}%`,
                        animation: `celebrate 2s ease-out forwards`,
                        animationDelay: `${i * 0.1}s`
                    }}
                >
                    <span className="text-3xl">
                        {['🎉', '⭐', '💜', '🎊', '✨'][i % 5]}
                    </span>
                </div>
            ))}

            {/* Center celebration message */}
            <div className="absolute animate-bounce text-center">
                <div className="text-5xl mb-4">🎉</div>
                <p className="text-white font-bold text-2xl drop-shadow-lg">
                    Amazing Work!
                </p>
            </div>

            <style>{`
                @keyframes celebrate {
                    0% {
                        transform: translateY(0) rotate(0deg) scale(1);
                        opacity: 1;
                    }
                    100% {
                        transform: translateY(-200px) rotate(360deg) scale(0);
                        opacity: 0;
                    }
                }
            `}</style>
        </div>
    );
}

// 🔥 Streak Counter Component (Duolingo-inspired)
export function StreakCounter({ count = 0, isOnFire = false }) {
    return (
        <div className={`flex items-center gap-2 px-4 py-2 rounded-full font-bold text-sm transition-all ${
            isOnFire
                ? 'bg-gradient-to-r from-orange-400 to-red-500 text-white shadow-lg shadow-orange-500/50 scale-110'
                : 'bg-white/10 text-atc-violet border border-white/20'
        }`}>
            <span className="text-lg">
                {isOnFire ? '🔥' : '📅'}
            </span>
            <span>{count}</span>
        </div>
    );
}

// ⭐ Achievement Badge (Duolingo-inspired)
export function AchievementBadge({ title, icon = '⭐', unlocked = false, progress = 0 }) {
    return (
        <div className={`flex flex-col items-center gap-2 p-4 rounded-2xl transition-all ${
            unlocked
                ? 'bg-gradient-to-b from-amber-300 to-amber-500 shadow-lg scale-105'
                : 'bg-white/5 border border-white/10 opacity-50'
        }`}>
            <div className={`text-4xl transition-transform ${
                unlocked ? 'animate-bounce' : ''
            }`}>
                {icon}
            </div>
            <p className={`text-xs font-bold text-center ${
                unlocked ? 'text-amber-900' : 'text-slate-400'
            }`}>
                {title}
            </p>
            {!unlocked && progress > 0 && (
                <div className="w-12 h-1 bg-white/10 rounded-full overflow-hidden">
                    <div
                        className="h-full bg-gradient-to-r from-atc-violet to-purple-400 transition-all"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            )}
        </div>
    );
}

// 💬 Encouragement Messages (Duolingo-inspired)
export function EncouragementPopup({ message, duration = 3000, onClose }) {
    useEffect(() => {
        const timer = setTimeout(onClose, duration);
        return () => clearTimeout(timer);
    }, [duration, onClose]);

    return (
        <div className="fixed bottom-8 left-1/2 transform -translate-x-1/2 z-40 animate-bounce">
            <div className="bg-gradient-to-r from-atc-violet to-purple-500 text-white px-6 py-4 rounded-full shadow-xl shadow-purple-500/50 font-bold text-center max-w-xs">
                {message}
            </div>
        </div>
    );
}
