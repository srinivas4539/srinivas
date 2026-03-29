import { useState } from "react";
import { updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { useNavigate, useLocation } from "react-router-dom";
import { ShieldAlert, KeyRound, CheckCircle2, Lock } from "lucide-react";

export default function ChangePassword() {
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();
    const user = auth.currentUser;

    const handleUpdate = async (e) => {
        e.preventDefault();
        setError("");

        if (newPassword !== confirmPassword) {
            setError("New passwords do not match.");
            return;
        }

        if (newPassword.length < 6) {
            setError("Password must be at least 6 characters.");
            return;
        }

        setLoading(true);
        try {
            // 1. Re-authenticate
            const credential = EmailAuthProvider.credential(user.email, currentPassword || location.state?.tempPassword || "");
            await reauthenticateWithCredential(user, credential);

            // 2. Update Auth password
            await updatePassword(user, newPassword);

            // 3. Update Firestore status
            await updateDoc(doc(db, "users", user.uid), {
                passwordChanged: true,
                updatedAt: new Date()
            });

            setSuccess(true);
            setTimeout(() => navigate("/dashboard"), 2000);
        } catch (err) {
            console.error(err);
            setError("Security validation failed. Check current password.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#05080f] flex items-center justify-center p-6 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-blue-900/10 via-transparent to-transparent pointer-events-none" />

            <div className="w-full max-w-[440px] relative z-10">
                <div className="glass-card p-10 border-white/[0.08] shadow-[0_0_80px_rgba(0,0,0,0.6)]">
                    <div className="text-center mb-10">
                        <div className="w-16 h-16 rounded-2xl bg-atc-violet/10 border border-atc-violet/30 mx-auto flex items-center justify-center mb-6 shadow-xl">
                            <Lock className="text-atc-violet" size={30} />
                        </div>
                        <h2 className="font-display font-black text-3xl text-white italic uppercase tracking-tight">Security <span className="blue-text text-white">Update</span></h2>
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-3">Personalize your credentials</p>
                    </div>

                    {success ? (
                        <div className="text-center py-12 animate-fade-in">
                            <div className="w-20 h-20 rounded-full bg-violet-500/10 border border-violet-500/20 mx-auto flex items-center justify-center mb-6">
                                <CheckCircle2 className="text-violet-500" size={40} />
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">Account Secured</h3>
                            <p className="text-slate-500 text-sm">Synchronizing your profile...</p>
                        </div>
                    ) : (
                        <form onSubmit={handleUpdate} className="space-y-6">
                            <div>
                                <label className="form-label">Current Token</label>
                                <div className="relative">
                                    <input
                                        type="password"
                                        className="form-input"
                                        placeholder="Existing password"
                                        value={currentPassword || location.state?.tempPassword || ""}
                                        onChange={e => setCurrentPassword(e.target.value)}
                                        required
                                    />
                                    <KeyRound className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-700" size={16} />
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="form-label">New Secret Key</label>
                                    <input
                                        type="password"
                                        className="form-input"
                                        placeholder="Min 6 characters"
                                        value={newPassword}
                                        onChange={e => setNewPassword(e.target.value)}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="form-label">Confirm Key</label>
                                    <input
                                        type="password"
                                        className="form-input"
                                        placeholder="Repeat new password"
                                        value={confirmPassword}
                                        onChange={e => setConfirmPassword(e.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/5 border border-red-500/10 text-red-500 text-[10px] font-black uppercase tracking-widest animate-shake">
                                    <ShieldAlert size={16} /> {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={loading}
                                className="btn-primary w-full h-14 justify-center text-sm font-black uppercase tracking-[0.1em]"
                            >
                                {loading ? "Encrypting..." : "Finalize Security →"}
                            </button>
                        </form>
                    )}

                    <div className="mt-10 pt-8 border-t border-white/5">
                        <p className="text-[10px] text-slate-600 font-bold uppercase tracking-widest text-center">
                            This update is mandatory for first-time login sessions.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}

