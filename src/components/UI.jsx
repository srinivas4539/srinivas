import { useState, useEffect } from 'react';
import { X, CheckCircle, AlertCircle, Info, Loader2 } from 'lucide-react';

export function Spinner({ size = 'md', color = 'blue' }) {
    const sizeMap = {
        sm: 'w-4 h-4',
        md: 'w-8 h-8',
        lg: 'w-12 h-12'
    };
    const colorMap = {
        violet: 'text-atc-violet',
        gold: 'text-atc-gold',
        white: 'text-white'
    };
    return (
        <Loader2 className={`${sizeMap[size]} ${colorMap[color]} animate-spin`} />
    );
}

export function Badge({ children, color = 'blue', dot = false, size = 'sm' }) {
    const styles = {
        violet: 'bg-atc-violet/10 text-atc-violet border-atc-violet/20',
        gold: 'bg-atc-gold/10 text-atc-gold border-atc-gold/20',
        green: 'bg-violet-500/10 text-violet-500 border-violet-500/20',
        red: 'bg-red-500/10 text-red-500 border-red-500/20',
        slate: 'bg-slate-500/10 text-slate-400 border-slate-500/20'
    };

    const sizes = {
        sm: 'text-[10px] px-2.5 py-0.5',
        md: 'text-xs px-3 py-1',
        lg: 'text-sm px-4 py-1.5'
    };

    return (
        <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-widest border rounded-full ${styles[color]} ${sizes[size]}`}>
            {dot && <span className="w-1 h-1 rounded-full bg-current" />}
            {children}
        </span>
    );
}

export function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-2xl' }) {
    useEffect(() => {
        if (isOpen) document.body.style.overflow = 'hidden';
        else document.body.style.overflow = 'unset';
        return () => { document.body.style.overflow = 'unset'; };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-[#05080f]/80 backdrop-blur-sm animate-fade-in" onClick={onClose} />
            <div className={`relative w-full ${maxWidth} glass-panel rounded-[2rem] p-8 shadow-2xl animate-scale-in overflow-hidden border-white/10`}>
                <div className="absolute top-0 right-0 p-6">
                    <button onClick={onClose} className="p-2 rounded-full bg-white/5 text-slate-400 hover:text-white transition-colors">
                        <X size={20} />
                    </button>
                </div>
                {title && <h3 className="text-2xl font-bold mb-8">{title}</h3>}
                <div className="custom-scrollbar max-h-[80vh] overflow-y-auto pr-2">
                    {children}
                </div>
            </div>
        </div>
    );
}

export function Toast({ message, type = 'info', visible, onClose }) {
    useEffect(() => {
        if (visible) {
            const timer = setTimeout(onClose, 4000);
            return () => clearTimeout(timer);
        }
    }, [visible, onClose]);

    if (!visible) return null;

    const icons = {
        success: <CheckCircle size={18} />,
        error: <AlertCircle size={18} />,
        info: <Info size={18} />
    };

    const colors = {
        success: 'border-violet-500/20 bg-violet-500/10 text-violet-400',
        error: 'border-red-500/20 bg-red-500/10 text-red-400',
        info: 'border-atc-violet/20 bg-atc-violet/10 text-atc-violet'
    };

    return (
        <div className={`fixed bottom-8 right-8 z-[200] flex items-center gap-3 px-5 py-4 border rounded-2xl backdrop-blur-xl animate-slide-up ${colors[type]}`}>
            {icons[type]}
            <p className="text-sm font-bold tracking-wide">{message}</p>
            <button onClick={onClose} className="ml-2 hover:opacity-70 transition-opacity">
                <X size={14} />
            </button>
        </div>
    );
}

export function TierBadge({ tier }) {
    const config = {
        Bronze: { color: 'slate', icon: '🥉' },
        Silver: { color: 'violet', icon: '🥈' },
        Gold: { color: 'gold', icon: '🥇' },
        Platinum: { color: 'gold', icon: '💎' }
    };
    const c = config[tier] || config.Bronze;
    return <Badge color={c.color} size="sm">{c.icon} {tier}</Badge>;
}

export function RoleBadge({ role }) {
    const config = {
        admin: { color: 'red', label: 'Admin' },
        core_member: { color: 'gold', label: 'Core' },
        contributor: { color: 'violet', label: 'Contrib' },
        student: { color: 'slate', label: 'Student' }
    };
    const c = config[role] || config.student;
    return <Badge color={c.color} size="sm">{c.label}</Badge>;
}

export function StatusPill({ status, label }) {
    const config = {
        approved: { color: 'green', label: 'Approved' },
        pending: { color: 'violet', label: 'Pending' },
        rejected: { color: 'red', label: 'Rejected' },
    };
    const c = config[status] || { color: 'slate', label: status };
    return <Badge color={c.color} dot size="sm">{label || c.label}</Badge>;
}

export function EmptyState({ icon, title, message }) {
    return (
        <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed border-white/5 rounded-3xl">
            <span className="text-4xl mb-4">{icon}</span>
            {title && <h3 className="text-white font-bold mb-1">{title}</h3>}
            <p className="text-slate-500 text-sm max-w-xs">{message}</p>
        </div>
    );
}

export function Avatar({ seed, size = 'md' }) {
    const styles = ['bottts-neutral', 'adventurer', 'identicon', 'thumbs'];
    const hash = String(seed || 'guest').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const style = styles[hash % styles.length];
    const safeSeed = encodeURIComponent(String(seed || 'guest'));
    const sizes = { sm: 'w-8 h-8', md: 'w-12 h-12', lg: 'w-20 h-20' };
    return (
        <div className={`${sizes[size]} rounded-2xl bg-gradient-to-br from-atc-violet/20 to-purple-500/20 border border-white/10 flex items-center justify-center overflow-hidden`}>
            <img src={`https://api.dicebear.com/7.x/${style}/svg?seed=${safeSeed}`} alt="avatar" className="w-full h-full" />
        </div>
    );
}

export function ParticleCanvas({ className }) {
    return <div className={`absolute inset-0 pointer-events-none ${className}`} style={{ background: 'radial-gradient(circle at 50% 50%, rgba(20, 30, 60, 0.2) 0%, transparent 100%)' }} />;
}

export function useToast() {
    const [toast, setToast] = useState({ visible: false, message: '', type: 'info' });
    const show = (message, type = 'info') => setToast({ visible: true, message, type });
    const hide = () => setToast({ ...toast, visible: false });
    return { toast, show, hide };
}

