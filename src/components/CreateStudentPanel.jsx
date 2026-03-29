import { useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { X, UserPlus, Mail, Shield, BookOpen, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Modal, Spinner } from './UI';

export default function CreateStudentPanel({ isOpen, onClose }) {
    const [formData, setFormData] = useState({
        rollNumber: '',
        personalEmail: '',
        name: '',
        role: 'student',
        department: 'HP',
        domain: 'Tech'
    });
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState({ type: null, message: '' });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setStatus({ type: null, message: '' });

        try {
            const functions = getFunctions();
            const createStudent = httpsCallable(functions, 'createStudentAccount');
            const result = await createStudent(formData);

            if (result.data.success) {
                setStatus({ type: 'success', message: `Identity ${formData.rollNumber} authorized successfully.` });
                setFormData({ rollNumber: '', personalEmail: '', name: '', role: 'student', department: 'HP', domain: 'Tech' });
            } else {
                throw new Error(result.data.error || 'Provisioning failed');
            }
        } catch (err) {
            console.error(err);
            setStatus({ type: 'error', message: err.message || 'System error during provisioning.' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Member Provisioning">
            <div className="space-y-8 p-1">
                <p className="text-slate-500 text-sm">Initialize new club identities across the distributed terminal. This will create Auth credentials and a Firestore profile.</p>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label className="form-label">System ID (Roll Number)</label>
                            <div className="relative">
                                <input
                                    className="form-input pl-12"
                                    placeholder="23HP1A0401"
                                    value={formData.rollNumber}
                                    onChange={e => setFormData({ ...formData, rollNumber: e.target.value.toUpperCase() })}
                                    required
                                />
                                <Shield className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-700" size={18} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="form-label">Full Name</label>
                            <input
                                className="form-input"
                                placeholder="John Doe"
                                value={formData.name}
                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="form-label">Personal Email Receiver</label>
                        <div className="relative">
                            <input
                                type="email"
                                className="form-input pl-12"
                                placeholder="student@gmail.com"
                                value={formData.personalEmail}
                                onChange={e => setFormData({ ...formData, personalEmail: e.target.value })}
                                required
                            />
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-700" size={18} />
                        </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                            <label className="form-label">Department</label>
                            <select
                                className="form-input"
                                value={formData.department}
                                onChange={e => setFormData({ ...formData, department: e.target.value })}
                            >
                                <option value="HP">HP</option>
                                <option value="CSE">CSE</option>
                                <option value="IT">IT</option>
                                <option value="ECE">ECE</option>
                                <option value="ME">ME</option>
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label className="form-label">Sector (Domain)</label>
                            <select
                                className="form-input"
                                value={formData.domain}
                                onChange={e => setFormData({ ...formData, domain: e.target.value })}
                            >
                                <option value="Tech">Tech</option>
                                <option value="Business">Business</option>
                                <option value="Design">Design</option>
                                <option value="Management">Management</option>
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label className="form-label">Privilege Level</label>
                            <select
                                className="form-input"
                                value={formData.role}
                                onChange={e => setFormData({ ...formData, role: e.target.value })}
                            >
                                <option value="student">Member</option>
                                <option value="contributor">Contributor</option>
                                <option value="core_member">Core Team</option>
                                <option value="admin">Governor (Admin)</option>
                            </select>
                        </div>
                    </div>

                    {status.message && (
                        <div className={`p-4 rounded-2xl flex items-center gap-3 border ${status.type === 'success' ? 'bg-violet-500/5 border-violet-500/10 text-violet-500' : 'bg-red-500/5 border-red-500/10 text-red-500'}`}>
                            {status.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                            <p className="text-xs font-bold uppercase tracking-widest">{status.message}</p>
                        </div>
                    )}

                    <div className="pt-4 flex gap-4">
                        <button type="submit" disabled={loading} className="btn-primary flex-1 h-14 justify-center">
                            {loading ? <Spinner size="sm" color="white" /> : "Authorize Identity"}
                        </button>
                        <button type="button" onClick={onClose} className="btn-secondary px-8">Cancel</button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}

