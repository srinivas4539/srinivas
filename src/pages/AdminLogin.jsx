import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { useNavigate, Link } from "react-router-dom";
import { Fingerprint, ArrowLeft, ShieldAlert } from "lucide-react";

export default function AdminLogin() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const uid = userCredential.user.uid;

            const userDoc = await getDoc(doc(db, "users", uid));
            if (!userDoc.exists() || userDoc.data().role !== "admin") {
                setError("Unauthorized device. Admin privileges required.");
                setLoading(false);
                return;
            }

            navigate("/admin/dashboard");
        } catch (err) {
            console.error(err);
            setError("Invalid administrator credentials.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#05080f] flex items-center justify-center p-6 relative overflow-hidden">
            {/* Background Ambience */}
            <div className="absolute top-0 right-0 w-full h-full bg-[radial-gradient(circle_at_80%_20%,_rgba(0,102,255,0.05)_0%,_transparent_50%)]" />

            <div className="w-full max-w-[420px] relative z-10">
                <Link to="/" className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 hover:text-white transition-colors mb-8 group ml-1">
                    <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" /> Exit to Public Space
                </Link>

                <div className="glass-card p-10 border-white/[0.08] bg-[#0c121e]/90 shadow-[0_0_50px_rgba(0,0,0,0.5)] border-t-2 border-t-atc-violet/30">
                    <div className="text-center mb-10">
                        <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 mx-auto flex items-center justify-center mb-6 shadow-2xl">
                            <Fingerprint className="text-atc-violet" size={32} />
                        </div>
                        <h2 className="font-display font-black text-3xl text-white italic uppercase tracking-tight">Govern <span className="blue-text text-white">Entry</span></h2>
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-3">Personnel Authorization Required</p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div>
                            <label className="form-label">Email Key</label>
                            <input
                                type="email"
                                className="form-input"
                                placeholder="admin@atc.aliet.ac.in"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                required
                            />
                        </div>

                        <div>
                            <label className="form-label">Auth Token</label>
                            <input
                                type="password"
                                className="form-input"
                                placeholder="••••••••"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                required
                            />
                        </div>

                        {error && (
                            <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/5 border border-red-500/10 text-red-500 text-[10px] font-black uppercase tracking-widest italic animate-shake">
                                <ShieldAlert size={16} /> {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="btn-primary w-full h-14 justify-center text-sm font-black uppercase tracking-[0.2em]"
                        >
                            {loading ? "Verifying..." : "Validate Permissions"}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
