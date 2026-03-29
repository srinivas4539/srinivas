import { useState, useEffect } from 'react';

// Smooth page transition animation
export const pageTransitionVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.3 } },
    exit: { opacity: 0, y: -20, transition: { duration: 0.3 } }
};

// Button hover effects (Duolingo-inspired)
export const buttonHoverClass = `
    transition-all duration-200 
    hover:scale-105 
    active:scale-95 
    hover:shadow-lg 
    hover:shadow-purple-500/50
`;

// Gradient animations
export const gradientAnimation = `
    bg-gradient-to-r from-atc-violet via-purple-500 to-pink-500 
    bg-size-200 
    animate-gradient
`;

// Floating animation keyframes CSS
export const animationStyles = `
    @keyframes float {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-10px); }
    }
    
    @keyframes slideInLeft {
        from { 
            opacity: 0; 
            transform: translateX(-20px); 
        }
        to { 
            opacity: 1; 
            transform: translateX(0); 
        }
    }
    
    @keyframes slideInRight {
        from { 
            opacity: 0; 
            transform: translateX(20px); 
        }
        to { 
            opacity: 1; 
            transform: translateX(0); 
        }
    }
    
    @keyframes scaleIn {
        from { 
            opacity: 0; 
            transform: scale(0.9); 
        }
        to { 
            opacity: 1; 
            transform: scale(1); 
        }
    }
    
    @keyframes pulse-glow {
        0%, 100% { 
            box-shadow: 0 0 20px rgba(139, 92, 246, 0.3); 
        }
        50% { 
            box-shadow: 0 0 40px rgba(139, 92, 246, 0.6); 
        }
    }
    
    @keyframes shimmer {
        0% { 
            background-position: -1000px 0; 
        }
        100% { 
            background-position: 1000px 0; 
        }
    }
    
    @keyframes bounce-gentle {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-5px); }
    }
    
    .animate-float {
        animation: float 3s ease-in-out infinite;
    }
    
    .animate-slide-in-left {
        animation: slideInLeft 0.5s ease-out;
    }
    
    .animate-slide-in-right {
        animation: slideInRight 0.5s ease-out;
    }
    
    .animate-scale-in {
        animation: scaleIn 0.4s ease-out;
    }
    
    .animate-pulse-glow {
        animation: pulse-glow 2s ease-in-out infinite;
    }
    
    .animate-shimmer {
        animation: shimmer 2s ease-in-out infinite;
    }
    
    .animate-bounce-gentle {
        animation: bounce-gentle 2s ease-in-out infinite;
    }
`;

// XP Gain Animation Component
export function XPGainAnimation({ amount, position = { x: 0, y: 0 } }) {
    const [show, setShow] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => setShow(false), 1500);
        return () => clearTimeout(timer);
    }, []);

    if (!show) return null;

    return (
        <div
            className="fixed pointer-events-none font-bold text-xl text-transparent bg-clip-text bg-gradient-to-r from-atc-violet to-purple-400 animate-fade-out"
            style={{
                left: `${position.x}px`,
                top: `${position.y}px`,
                animation: 'float 1.5s ease-out forwards'
            }}
        >
            +{amount} XP
        </div>
    );
}

// Level Up Alert (Duolingo-inspired)
export function LevelUpAlert({ level, onClose }) {
    useEffect(() => {
        setTimeout(onClose, 3000);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in">
            <div className="bg-gradient-to-b from-atc-violet to-purple-600 rounded-3xl p-8 text-center text-white animate-scale-in shadow-2xl shadow-purple-500/50">
                <div className="text-6xl mb-4 animate-bounce">📈</div>
                <h2 className="text-4xl font-bold mb-2">Level Up!</h2>
                <p className="text-3xl font-black text-purple-200">Level {level}</p>
                <p className="text-sm text-purple-100 mt-4">Keep up the amazing streak!</p>
            </div>
        </div>
    );
}

// Progress Bar (Duolingo-inspired)
export function DuolingoProgressBar({ current, max, label = 'Progress' }) {
    const percentage = (current / max) * 100;

    return (
        <div className="w-full space-y-2">
            <div className="flex justify-between items-center text-sm">
                <span className="font-bold text-slate-300">{label}</span>
                <span className="text-xs text-atc-violet font-bold">
                    {current} / {max}
                </span>
            </div>
            <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden border border-white/20">
                <div
                    className="h-full bg-gradient-to-r from-atc-violet via-purple-400 to-pink-500 transition-all duration-500 ease-out rounded-full relative"
                    style={{ width: `${percentage}%` }}
                >
                    <div className="absolute inset-0 bg-white/30 animate-shimmer" />
                </div>
            </div>
        </div>
    );
}

// Engaging Card Component (Duolingo-inspired)
export function EngagingCard({ 
    icon, 
    title, 
    description, 
    onClick, 
    disabled = false,
    interactive = true 
}) {
    const [hovered, setHovered] = useState(false);

    return (
        <button
            onClick={onClick}
            disabled={disabled}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`
                relative p-6 rounded-3xl text-left transition-all duration-300
                ${interactive
                    ? 'cursor-pointer hover:scale-105 hover:shadow-2xl hover:shadow-purple-500/50'
                    : 'cursor-default'
                }
                ${disabled
                    ? 'bg-white/5 opacity-50 cursor-not-allowed'
                    : 'bg-gradient-to-br from-white/10 via-white/5 to-white/10 border border-white/20 hover:border-atc-violet/50 hover:from-white/20'
                }
            `}
        >
            <div className="relative z-10 flex items-start gap-4">
                <div className={`text-4xl transition-transform ${
                    hovered && interactive ? 'scale-125 animate-bounce-gentle' : ''
                }`}>
                    {icon}
                </div>
                <div className="flex-1">
                    <h3 className="font-bold text-white mb-1">{title}</h3>
                    <p className="text-sm text-slate-300">{description}</p>
                </div>
            </div>

            {/* Animated background glow */}
            {interactive && (
                <div
                    className="absolute inset-0 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    style={{
                        background: 'radial-gradient(circle, rgba(139, 92, 246, 0.2) 0%, transparent 70%)'
                    }}
                />
            )}
        </button>
    );
}
