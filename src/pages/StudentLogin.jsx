import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { useNavigate, Link } from "react-router-dom";
import { GraduationCap, ArrowLeft, ShieldCheck, AlertCircle } from "lucide-react";

export default function StudentLogin() {
    const [rollNumber, setRollNumber] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const isAllowedMemberRoll = (value) => /^23HP1A04\d{2}$/i.test(String(value || '').trim());

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        const normalizedRoll = String(rollNumber || '').trim().toUpperCase();

        if (!isAllowedMemberRoll(normalizedRoll)) {
            setError("Allowed roll numbers: 23HP1A0400 to 23HP1A0499 only.");
            setLoading(false);
            return;
        }

        if (password !== '8888') {
            setError("Common password is 8888.");
            setLoading(false);
            return;
        }

        const email = `${normalizedRoll.toLowerCase()}@atc.aliet.ac.in`;

        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const uid = userCredential.user.uid;

            let userDoc;
            try {
                userDoc = await Promise.race([
                    getDoc(doc(db, "users", uid)),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("Database timeout")), 8000))
                ]);
            } catch (dbErr) {
                console.warn("Profile fetch timeout:", dbErr);
                setError("Database connection delayed. Login might take a moment...");
                // Fallback for session persistence if profile fetch fails
                navigate("/dashboard");
                return;
            }

            if (!userDoc.exists()) {
                setError("Profile not found. Contact ATC admin.");
                setLoading(false);
                return;
            }

            const { role, passwordChanged } = userDoc.data();
            const redirectMap = {
                student: "/student/dashboard",
                contributor: "/contributor/dashboard",
                core_member: "/core/dashboard",
                admin: "/admin/dashboard",
            };

            if (!passwordChanged) {
                navigate("/change-password", { state: { uid, forced: true, tempPassword: password } });
            } else {
                navigate(redirectMap[role] || "/dashboard");
            }

        } catch (err) {
            console.error(err);
            if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password" || err.code === "auth/user-not-found") {
                setError("Invalid credentials. Try again.");
            } else {
                setError("Auth system is busy. Please retry.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#05080f] flex items-center justify-center p-6 relative overflow-hidden">
            {/* Background Ambience */}
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_20%_30%,_rgba(0,102,255,0.1)_0%,_transparent_50%)]" />
            <div className="absolute bottom-0 right-0 w-full h-full bg-[radial-gradient(circle_at_80%_70%,_rgba(255,214,0,0.05)_0%,_transparent_50%)]" />

            <div className="w-full max-w-[420px] relative z-10">
                <Link to="/" className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 hover:text-white transition-colors mb-8 group ml-1">
                    <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" /> Back to Terminal
                </Link>

                <div className="glass-card p-10 border-white/[0.08] bg-[#0c121e]/90 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
                    <div className="text-center mb-10">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-atc-violet to-purple-400 mx-auto flex items-center justify-center mb-6 shadow-2xl shadow-atc-violet/20">
                            <GraduationCap className="text-white" size={32} />
                        </div>
                        <h2 className="font-display font-black text-3xl text-white italic uppercase tracking-tight">Member <span className="blue-text text-white">Login</span></h2>
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-3">Enter roll number to authorize</p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div>
                            <label className="form-label">System Identity (Roll No)</label>
                            <input
                                type="text"
                                className="form-input"
                                placeholder="e.g. 23HP1A0400"
                                value={rollNumber}
                                onChange={e => setRollNumber(e.target.value.toUpperCase())}
                                required
                            />
                            <p className="text-[10px] text-slate-500 font-bold mt-2 uppercase tracking-widest">Allowed range: 23HP1A0400-23HP1A0499</p>
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Access Token (Password)</label>
                            </div>
                            <input
                                type="password"
                                className="form-input"
                                placeholder="••••••••"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                required
                            />
                            <p className="text-[10px] text-slate-500 font-bold mt-2 uppercase tracking-widest">Common password: 8888</p>
                        </div>

                        {error && (
                            <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/5 border border-red-500/10 text-red-500 text-[10px] font-black uppercase tracking-widest animate-shake">
                                <AlertCircle size={16} /> {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="btn-primary w-full h-14 justify-center text-sm font-black uppercase tracking-[0.1em]"
                        >
                            {loading ? <span className="animate-spin text-xl italic">Authorize...</span> : "Establish Link →"}
                        </button>
                    </form>

                    <div className="mt-10 pt-8 border-t border-white/5 text-center">
                        <p className="text-[10px] text-slate-600 font-bold uppercase tracking-widest">
                            <ShieldCheck size={12} className="inline mr-1 text-atc-violet" /> Restricted Area. Unauthorized access is monitored.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
