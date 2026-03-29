import { useState, useEffect } from 'react';

// 🔥 Snapchat-style Streak Banner
export function SnapchatStreakBanner({ 
    activityStreak = 0, 
    loginStreak = 0, 
    longestStreak = 0,
    daysUntilBreakActivity = 1,
    daysUntilBreakLogin = 1
}) {
    const [fireIntensity, setFireIntensity] = useState(0);
    const [pulseActive, setPulseActive] = useState(false);

    useEffect(() => {
        // Determine fire intensity based on streak length
        if (activityStreak >= 100) setFireIntensity(4); // Legendary
        else if (activityStreak >= 50) setFireIntensity(3); // Epic
        else if (activityStreak >= 21) setFireIntensity(2); // Strong
        else if (activityStreak >= 7) setFireIntensity(1); // Active
        else setFireIntensity(0); // Building

        // Add pulse effect for high streaks
        const interval = activityStreak >= 7 ? setInterval(() => setPulseActive(p => !p), 1500) : null;
        return () => interval && clearInterval(interval);
    }, [activityStreak]);

    const getStreakEmoji = () => {
        if (activityStreak === 0) return '❄️'; // Cold streak
        if (activityStreak < 3) return '🌡️'; // Warming up
        if (activityStreak < 7) return '🔥'; // Getting hot
        if (activityStreak < 21) return '🔥🔥'; // Hot
        if (activityStreak < 50) return '🔥🔥🔥'; // Very hot
        return '🔥🔥🔥🔥'; // Legendary
    };

    const getStreakColor = () => {
        if (activityStreak === 0) return 'from-slate-400 to-slate-500';
        if (activityStreak < 7) return 'from-yellow-400 to-orange-500';
        if (activityStreak < 21) return 'from-orange-400 to-red-500';
        if (activityStreak < 50) return 'from-red-500 to-pink-600';
        return 'from-pink-600 to-purple-700';
    };

    const getMotivationalText = () => {
        if (activityStreak === 0) return 'Start your streak today! 🚀';
        if (daysUntilBreakActivity === 0) return '⚠️ Log in now to keep your streak alive!';
        if (daysUntilBreakActivity === 1) return '⏰ Log in tomorrow to maintain your streak!';
        if (activityStreak < 3) return 'You got this! Keep it going! 💪';
        if (activityStreak < 7) return 'Nice start! 3 more days to unlock fire! 🎯';
        if (activityStreak < 21) return 'On fire! 🔥 Keep the momentum!';
        if (activityStreak < 50) return 'Unstoppable! 🚀 You\'re a legend!';
        return '👑 LEGENDARY STREAK! You\'re unstoppable!';
    };

    return (
        <div className={`relative w-full overflow-hidden rounded-2xl bg-gradient-to-r ${getStreakColor()} p-6 shadow-2xl transition-all duration-500 ${
            pulseActive ? 'shadow-[0_0_30px_rgba(244,63,94,0.6)]' : 'shadow-[0_0_15px_rgba(244,63,94,0.3)]'
        }`}>
            {/* Background animated glow */}
            <div className="absolute inset-0 opacity-30">
                <div className="absolute top-0 left-0 w-40 h-40 bg-white/20 rounded-full blur-3xl animate-pulse" />
                <div className="absolute bottom-0 right-0 w-40 h-40 bg-white/20 rounded-full blur-3xl animate-pulse" />
            </div>

            {/* Content */}
            <div className="relative z-10 flex items-center justify-between gap-6">
                {/* Left: Emoji and count */}
                <div className="flex items-center gap-4">
                    <div className={`text-7xl animate-bounce transition-all ${
                        pulseActive && activityStreak >= 7 ? 'scale-110' : 'scale-100'
                    }`}>
                        {getStreakEmoji()}
                    </div>
                    <div className="flex flex-col">
                        <div className="text-4xl font-black text-white drop-shadow-lg">{activityStreak}</div>
                        <div className="text-sm font-bold text-white/90">Day Streak</div>
                    </div>
                </div>

                {/* Right: Stats and motivation */}
                <div className="flex flex-col gap-2 text-right">
                    <div className="text-lg font-bold text-white">{getMotivationalText()}</div>
                    <div className="flex gap-4 justify-end text-sm font-semibold text-white/80">
                        {longestStreak > activityStreak && (
                            <div className="flex items-center gap-1 bg-white/20 px-3 py-1 rounded-full">
                                <span>🏆 Best: {longestStreak}</span>
                            </div>
                        )}
                        <div className="flex items-center gap-1 bg-white/20 px-3 py-1 rounded-full">
                            <span>📊 Login: {loginStreak}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Stats bar */}
            {activityStreak > 0 && (
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/20">
                    <div
                        className="h-full bg-white/50 transition-all duration-500"
                        style={{ width: `${Math.min((activityStreak / 100) * 100, 100)}%` }}
                    />
                </div>
            )}
        </div>
    );
}

// ⏰ Streak Reminder Card (appears when streak is at risk)
export function StreakReminderCard({ streak = 0, type = 'activity', onDismiss = () => {} }) {
    const [dismissed, setDismissed] = useState(false);

    if (dismissed || streak === 0) return null;

    const isActivity = type === 'activity';
    const title = isActivity ? '🔥 Keep Your Activity Streak!' : '📱 Keep Your Login Streak!';
    const message = isActivity 
        ? `Your ${streak}-day activity streak is amazing! Don't break it now.`
        : `Your ${streak}-day login streak is on fire! Come back tomorrow.`;
    const action = isActivity ? 'Participate Now' : 'See You Tomorrow';

    return (
        <div className="relative w-full bg-gradient-to-r from-yellow-400/20 to-orange-400/20 border-2 border-orange-400 rounded-xl p-4 backdrop-blur-sm">
            <div className="flex items-start gap-3">
                <div className="text-3xl animate-bounce">🔥</div>
                <div className="flex-1">
                    <h3 className="font-bold text-orange-300 mb-1">{title}</h3>
                    <p className="text-sm text-orange-100/90 mb-3">{message}</p>
                    <div className="flex gap-2">
                        <button className="px-3 py-1 bg-gradient-to-r from-orange-400 to-red-500 text-white text-xs font-bold rounded-full hover:shadow-lg transition-all">
                            {action}
                        </button>
                        <button
                            onClick={() => {
                                setDismissed(true);
                                onDismiss?.();
                            }}
                            className="px-3 py-1 bg-white/10 text-orange-200 text-xs font-bold rounded-full hover:bg-white/20 transition-all"
                        >
                            Later
                        </button>
                    </div>
                </div>
                <button
                    onClick={() => {
                        setDismissed(true);
                        onDismiss?.();
                    }}
                    className="text-orange-300 hover:text-orange-500"
                >
                    ✕
                </button>
            </div>
        </div>
    );
}

// 🎉 Milestone Achievement Animation
export function StreakMilestoneAlert({ 
    milestone = 0, 
    type = 'activity',
    onComplete = () => {} 
}) {
    const [show, setShow] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => {
            setShow(false);
            onComplete?.();
        }, 4000);
        return () => clearTimeout(timer);
    }, [onComplete]);

    if (!show) return null;

    const getMilestoneConfig = () => {
        const configs = {
            3: { emoji: '🔥', title: 'Fire Starter!', desc: 'You started a streak!' },
            7: { emoji: '🎯', title: 'One Week Wonder!', desc: 'Keep the fire burning!' },
            14: { emoji: '🌟', title: 'Fortnight Champion!', desc: 'You\'re unstoppable!' },
            21: { emoji: '🏆', title: 'Triple Week Master!', desc: 'Legendary consistency!' },
            30: { emoji: '👑', title: 'Monthly Royalty!', desc: 'You\'re a true legend!' },
            50: { emoji: '💎', title: 'Diamond Tier!', desc: 'Absolutely incredible!' },
            100: { emoji: '🚀', title: 'Centennial Icon!', desc: '100 days of excellence!' },
        };
        return configs[milestone] || { emoji: '⭐', title: 'Milestone Unlocked!', desc: 'You\'ve reached day ' + milestone };
    };

    const config = getMilestoneConfig();

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
            <div className="animate-bounce">
                <div className="relative">
                    {/* Outer glow circles */}
                    <div className="absolute inset-0 -m-4 bg-gradient-to-r from-purple-500/30 to-pink-500/30 rounded-full blur-xl animate-pulse" />
                    <div className="absolute inset-0 -m-8 bg-gradient-to-r from-yellow-400/20 to-orange-500/20 rounded-full blur-2xl animate-pulse" />
                    
                    {/* Card */}
                    <div className="relative bg-gradient-to-b from-slate-900 to-slate-800 border-2 border-purple-400 rounded-3xl p-8 w-80 shadow-2xl backdrop-blur-sm">
                        {/* Confetti-like decorations */}
                        <div className="absolute top-2 left-4 text-2xl animate-bounce" style={{ animationDelay: '0s' }}>✨</div>
                        <div className="absolute top-2 right-4 text-2xl animate-bounce" style={{ animationDelay: '0.2s' }}>✨</div>
                        <div className="absolute bottom-2 left-4 text-2xl animate-bounce" style={{ animationDelay: '0.4s' }}>✨</div>
                        <div className="absolute bottom-2 right-4 text-2xl animate-bounce" style={{ animationDelay: '0.6s' }}>✨</div>

                        <div className="text-center">
                            <div className="text-7xl mb-4 animate-spin" style={{ animationDuration: '2s' }}>
                                {config.emoji}
                            </div>
                            <h2 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 via-pink-400 to-purple-400 mb-2">
                                {config.title}
                            </h2>
                            <p className="text-lg text-purple-200 mb-4">{config.desc}</p>
                            <div className="text-5xl font-black text-yellow-400">{milestone} 🔥</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// 📊 Streak Leaderboard
export function StreakLeaderboard({ users = [] }) {
    const [sortBy, setSortBy] = useState('activity'); // 'activity' or 'login'
    
    const sortedUsers = [...users].sort((a, b) => {
        if (sortBy === 'activity') {
            return (b.streakCount || 0) - (a.streakCount || 0);
        } else {
            return (b.loginStreakCount || 0) - (a.loginStreakCount || 0);
        }
    });

    const getMedalEmoji = (index) => {
        if (index === 0) return '🥇';
        if (index === 1) return '🥈';
        if (index === 2) return '🥉';
        return `#${index + 1}`;
    };

    return (
        <div className="w-full bg-gradient-to-b from-slate-800/50 to-slate-900/50 rounded-2xl p-6 border border-purple-400/30">
            <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">
                    🔥 Streak Leaders
                </h3>
                <div className="flex gap-2">
                    <button
                        onClick={() => setSortBy('activity')}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                            sortBy === 'activity'
                                ? 'bg-gradient-to-r from-orange-400 to-red-500 text-white'
                                : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                    >
                        Activity
                    </button>
                    <button
                        onClick={() => setSortBy('login')}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                            sortBy === 'login'
                                ? 'bg-gradient-to-r from-blue-400 to-cyan-500 text-white'
                                : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                    >
                        Login
                    </button>
                </div>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
                {sortedUsers.slice(0, 10).map((user, idx) => {
                    const streak = sortBy === 'activity' ? (user.streakCount || 0) : (user.loginStreakCount || 0);
                    const isOnFire = streak >= 3;
                    
                    return (
                        <div
                            key={user.id}
                            className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
                                isOnFire
                                    ? 'bg-gradient-to-r from-orange-400/20 to-red-500/20 border border-orange-400/50'
                                    : 'bg-white/5 border border-white/10'
                            }`}
                        >
                            <div className="text-xl font-bold w-6">{getMedalEmoji(idx)}</div>
                            <div className="flex-1 min-w-0">
                                <div className="font-semibold text-white truncate">{user.name || 'Anonymous'}</div>
                                <div className="text-xs text-slate-400">{user.department || 'N/A'}</div>
                            </div>
                            <div className={`flex items-center gap-1 font-bold ${
                                isOnFire ? 'text-orange-400' : 'text-slate-300'
                            }`}>
                                {isOnFire && '🔥'}
                                {streak}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// 🎯 Daily Streak Checklist
export function DailyStreakChecklist({ 
    hasLoggedInToday = false,
    hasParticipatedToday = false,
    dailyTasks = []
}) {
    const tasks = [
        { id: 'login', label: 'Daily Login', completed: hasLoggedInToday, emoji: '📱' },
        { id: 'participate', label: 'Participate in Event', completed: hasParticipatedToday, emoji: '🎯' },
        ...dailyTasks,
    ];

    const completionPercent = Math.round((tasks.filter(t => t.completed).length / tasks.length) * 100);

    return (
        <div className="w-full bg-gradient-to-b from-purple-900/30 to-slate-900/30 rounded-xl p-4 border border-purple-400/20">
            <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-purple-300 text-sm">Today's Streak Quest</h3>
                <div className={`text-sm font-bold px-2 py-1 rounded-full ${
                    completionPercent === 100 ? 'bg-green-400/30 text-green-300' : 'bg-blue-400/30 text-blue-300'
                }`}>
                    {completionPercent}%
                </div>
            </div>
            
            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden mb-3">
                <div
                    className="h-full bg-gradient-to-r from-purple-400 to-pink-400 transition-all duration-500"
                    style={{ width: `${completionPercent}%` }}
                />
            </div>

            <div className="space-y-2">
                {tasks.map(task => (
                    <div key={task.id} className="flex items-center gap-2 text-sm">
                        <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                            task.completed
                                ? 'bg-green-500 border-green-500'
                                : 'border-white/30'
                        }`}>
                            {task.completed ? '✓' : task.emoji}
                        </div>
                        <span className={task.completed ? 'text-slate-400 line-through' : 'text-slate-300'}>
                            {task.label}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}
