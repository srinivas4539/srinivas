import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/UI';

export default function Login() {
    const { loginEmail, loginGoogle, registerEmail, user, authError, setAuthError, loading } = useAuth();
    const navigate = useNavigate();
    const [params] = useSearchParams();

    const [mode, setMode] = useState('login');   // 'login' | 'register'
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [selectedGender, setSelectedGender] = useState(() => {
        try {
            return window.localStorage.getItem('alietGenderSelection') || 'male';
        } catch {
            return 'male';
        }
    });
    const [busy, setBusy] = useState(false);
    const [showPwd, setShowPwd] = useState(false);
    const [localError, setLocalError] = useState('');

    // Redirect if already logged in
    useEffect(() => {
        if (!loading && user) navigate('/dashboard', { replace: true });
    }, [user, loading, navigate]);

    // Pre-fill from URL param hint (e.g., ?role=admin shows a note)
    const roleHint = params.get('role');

    const clearErrors = () => { setLocalError(''); setAuthError(null); };
    const error = localError || authError;

    // ── Email / Password submit ────────────────────────────────
    const handleEmailSubmit = async (e) => {
        e.preventDefault();
        clearErrors();
        if (!email || !password) { setLocalError('Please fill in all fields.'); return; }
        if (mode === 'register') {
            if (password !== confirm) { setLocalError('Passwords do not match.'); return; }
            if (password.length < 6) { setLocalError('Password must be at least 6 characters.'); return; }
        }
        setBusy(true);
        try {
            if (mode === 'login') await loginEmail(email, password);
            else await registerEmail(email, password);
            navigate('/dashboard');
        } catch { /* error handled by context */ }
        finally { setBusy(false); }
    };

    // ── Google sign-in ─────────────────────────────────────────
    const handleGoogle = async () => {
        clearErrors();
        setBusy(true);
        try {
            try {
                window.localStorage.setItem('alietGenderSelection', selectedGender);
            } catch {
                // no-op
            }
            await loginGoogle(selectedGender);
            navigate('/dashboard');
        } catch { /* error handled by context */ }
        finally { setBusy(false); }
    };

    return (
        <div className="min-h-screen bg-[#060911] flex items-center justify-center px-4 py-16">
            {/* Background gradient */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-atc-violet/15 rounded-full blur-3xl" />
                <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-atc-gold/5 rounded-full blur-3xl" />
            </div>

            <div className="relative w-full max-w-md">
                {/* Brand */}
                <div className="text-center mb-8">
                    <Link to="/" className="inline-flex items-center gap-3 mb-5 group">
                        <div className="relative w-12 h-12">
                            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-atc-violet to-atc-gold p-[2px]">
                                <div className="w-full h-full rounded-full bg-[#060911] flex items-center justify-center">
                                    <span className="font-display text-sm font-extrabold blue-text">ATC</span>
                                </div>
                            </div>
                        </div>
                        <div className="text-left">
                            <div className="font-display font-extrabold text-white text-lg leading-tight">ATC Portal</div>
                            <div className="text-[11px] text-slate-500">ALIET · Vijayawada</div>
                        </div>
                    </Link>
                    <h1 className="font-display text-3xl font-extrabold text-white mb-2">
                        {mode === 'login' ? 'Welcome Back' : 'Join ATC'}
                    </h1>
                    <p className="text-slate-400 text-sm">
                        {mode === 'login' ? 'Login to track your journey at ALIET' : 'Create your ALIET ATC account'}
                    </p>
                </div>

                {/* Card */}
                <div className="card border-white/[0.1] shadow-[0_0_60px_rgba(0,0,0,0.5)] relative overflow-hidden">
                    {/* Top accent strip */}
                    <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-atc-violet via-atc-gold to-atc-violet" />

                    {/* Role hint */}
                    {roleHint === 'admin' && (
                        <div className="mb-5 p-3 bg-atc-gold/10 border border-atc-gold/25 rounded-xl text-xs text-atc-gold font-medium">
                            ⚡ Admin access — use your assigned admin credentials to login.
                        </div>
                    )}

                    {/* Mode toggle */}
                    <div className="flex p-1 bg-white/[0.03] rounded-xl mb-6">
                        {['login', 'register'].map(m => (
                            <button key={m} onClick={() => { setMode(m); clearErrors(); }}
                                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all
                  ${mode === m ? 'bg-atc-violet text-white shadow' : 'text-slate-400 hover:text-white'}`}>
                                {m === 'login' ? '🔑 Sign In' : '✨ Register'}
                            </button>
                        ))}
                    </div>

                    {/* Google button */}
                    <div className="mb-3">
                        <p className="form-label mb-2">Avatar Gender Selection</p>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedGender('male')}
                                className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-all ${selectedGender === 'male'
                                    ? 'bg-atc-violet/20 border-atc-violet/60 text-white'
                                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'}`}
                            >
                                Boy Avatar
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedGender('female')}
                                className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-all ${selectedGender === 'female'
                                    ? 'bg-atc-violet/20 border-atc-violet/60 text-white'
                                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'}`}
                            >
                                Girl Avatar
                            </button>
                        </div>
                    </div>
                    <button onClick={handleGoogle} disabled={busy}
                        className="btn-secondary w-full justify-center mb-4 py-3 hover:bg-white/[0.06] disabled:opacity-50">
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                            <path fill="#EA4335" d="M5.27 9.76A7.08 7.08 0 0 1 12 4.93c1.69 0 3.21.6 4.4 1.58L19.9 3A11.84 11.84 0 0 0 12 0C8.45 0 5.35 1.69 3.28 4.33l2 5.43z" />
                            <path fill="#FBBC05" d="M16.04 18.01A7.08 7.08 0 0 1 12 19.06a7.07 7.07 0 0 1-6.72-4.84L3.3 9.76A11.84 11.84 0 0 0 .15 12C.15 18.77 5.48 24 12 24s11.85-5.23 11.85-12a11.81 11.81 0 0 0-.2-2.15l-7.61.01z" />
                            <path fill="#4285F4" d="M23.65 9.85H12v4.5h6.6a5.64 5.64 0 0 1-2.56 3.66L18 22.01C21.4 19.94 23.85 16.3 23.85 12c0-.72-.06-1.43-.2-2.15z" />
                            <path fill="#34A853" d="M5.27 14.24A7.08 7.08 0 0 1 4.93 12c0-.78.13-1.54.34-2.24L3.28 4.33A11.84 11.84 0 0 0 .15 12c0 1.93.46 3.74 1.27 5.35l3.85-3.11z" />
                        </svg>
                        Continue with Google (@aliet.ac.in)
                    </button>

                    <div className="flex items-center gap-3 mb-5">
                        <div className="flex-1 h-px bg-white/[0.06]" />
                        <span className="text-xs text-slate-600 font-medium">or</span>
                        <div className="flex-1 h-px bg-white/[0.06]" />
                    </div>

                    {/* Email form */}
                    <form onSubmit={handleEmailSubmit} className="space-y-4">
                        <div>
                            <label className="form-label">Roll Number / Email</label>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="e.g. 22GC1A0564 or john@aliet.ac.in"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                autoComplete="username"
                            />
                        </div>

                        <div>
                            <label className="form-label">Password</label>
                            <div className="relative">
                                <input
                                    className="form-input pr-10"
                                    type={showPwd ? 'text' : 'password'}
                                    placeholder="Enter your password"
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                                />
                                <button type="button" onClick={() => setShowPwd(p => !p)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors">
                                    {showPwd ? '🙈' : '👁'}
                                </button>
                            </div>
                        </div>

                        {mode === 'register' && (
                            <div>
                                <label className="form-label">Confirm Password</label>
                                <input
                                    className="form-input"
                                    type="password"
                                    placeholder="Repeat password"
                                    value={confirm}
                                    onChange={e => setConfirm(e.target.value)}
                                />
                            </div>
                        )}

                        {/* Error display */}
                        {error && (
                            <div className="p-3 bg-red-500/10 border border-red-500/25 rounded-xl text-xs text-red-400 font-medium">
                                ❌ {error}
                            </div>
                        )}

                        {/* Demo credentials hint */}
                        <div className="p-3 bg-atc-violet/10 border border-atc-violet/20 rounded-xl text-xs text-purple-300">
                            <strong>Demo:</strong> Use any email + password. Firebase Emulator runs locally.
                            <br />
                            <span className="text-slate-500 text-[10px]">admin@aliet.ac.in | Password: admin123</span>
                        </div>

                        <button type="submit" disabled={busy}
                            className="btn-primary w-full justify-center py-3.5 text-sm disabled:opacity-60">
                            {busy ? <Spinner size="sm" /> : (mode === 'login' ? 'Enter the Arena →' : 'Create Account →')}
                        </button>
                    </form>

                    {mode === 'login' && (
                        <p className="text-center text-xs text-slate-500 mt-4">
                            <button className="text-purple-400 hover:text-atc-gold transition-colors">Forgot password?</button>
                        </p>
                    )}
                </div>

                <p className="text-center text-sm text-slate-600 mt-6">
                    {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                    <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); clearErrors(); }}
                        className="text-atc-gold font-semibold hover:underline">
                        {mode === 'login' ? 'Register Here' : 'Sign In'}
                    </button>
                </p>
            </div>
        </div>
    );
}
