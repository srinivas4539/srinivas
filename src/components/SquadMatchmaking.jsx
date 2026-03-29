import { useEffect, useMemo, useState } from 'react';
import { collection, addDoc, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useToast, Spinner, EmptyState, Avatar, Badge } from './UI';

const DOMAIN_OPTIONS = ['Tech', 'Media', 'Events'];
const DEPT_OPTIONS = ['Any', 'CSE', 'ECE', 'IT', 'EEE', 'MECH', 'CIVIL'];

function normalizeTier(xp, tier) {
    if (tier) return tier;
    const score = Number(xp || 0);
    if (score >= 2000) return 'Gold';
    if (score >= 500) return 'Silver';
    return 'Bronze';
}

function computeMatchScore(candidate, requesterDept, domainNeeded) {
    const tier = normalizeTier(candidate.xp, candidate.tier);
    const xp = Number(candidate.xp || 0);
    const domainBonus = candidate.domain === domainNeeded ? 30 : 0;
    const tierBonus = tier === 'Gold' ? 40 : tier === 'Silver' ? 20 : 0;

    // Encourage CSE-ECE collaboration as requested.
    const isCseEcePair =
        (requesterDept === 'CSE' && candidate.department === 'ECE') ||
        (requesterDept === 'ECE' && candidate.department === 'CSE');

    const crossDeptBonus = isCseEcePair ? 25 : (candidate.department !== requesterDept ? 10 : 0);
    const xpBandBonus = Math.min(25, Math.floor(xp / 250));

    return domainBonus + tierBonus + crossDeptBonus + xpBandBonus;
}

export function SquadMatchmaking() {
    const { user, profile } = useAuth();
    const { show } = useToast();

    const [form, setForm] = useState({
        projectTitle: '',
        projectSummary: '',
        neededDomain: 'Media',
        preferredDepartment: 'Any',
        requiredRole: '',
    });

    const [loadingMatches, setLoadingMatches] = useState(false);
    const [postingProject, setPostingProject] = useState(false);
    const [matches, setMatches] = useState([]);
    const [recentProjects, setRecentProjects] = useState([]);

    const requesterDept = profile?.department || 'CSE';
    const requesterName = profile?.displayName || profile?.name || user?.email?.split('@')?.[0] || 'ALIET Student';

    const squadCount = useMemo(() => recentProjects.length, [recentProjects]);

    useEffect(() => {
        const q = query(collection(db, 'projectSquads'), orderBy('createdAt', 'desc'), limit(20));
        const unsub = onSnapshot(q, (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            setRecentProjects(rows);
        }, () => {
            setRecentProjects([]);
        });

        return () => unsub();
    }, []);

    const findMatches = async () => {
        if (!user?.uid) return;
        setLoadingMatches(true);
        try {
            let q;
            if (form.neededDomain) {
                q = query(collection(db, 'users'), where('domain', '==', form.neededDomain), orderBy('xp', 'desc'), limit(80));
            } else {
                q = query(collection(db, 'users'), orderBy('xp', 'desc'), limit(80));
            }

            const snap = await getDocs(q);
            const rows = snap.docs
                .map((d) => ({ uid: d.id, ...d.data() }))
                .filter((r) => r.uid !== user.uid)
                .map((r) => ({ ...r, tier: normalizeTier(r.xp, r.tier) }))
                .filter((r) => r.tier === 'Gold' || r.tier === 'Silver')
                .filter((r) => form.preferredDepartment === 'Any' || r.department === form.preferredDepartment)
                .map((r) => ({
                    ...r,
                    matchScore: computeMatchScore(r, requesterDept, form.neededDomain),
                    cseEceBoost:
                        (requesterDept === 'CSE' && r.department === 'ECE') ||
                        (requesterDept === 'ECE' && r.department === 'CSE'),
                }))
                .sort((a, b) => b.matchScore - a.matchScore)
                .slice(0, 12);

            setMatches(rows);
            show(rows.length ? 'Squad suggestions ready.' : 'No Silver/Gold matches for this filter.', rows.length ? 'success' : 'info');
        } catch (err) {
            console.error('findMatches failed', err);
            show('Unable to fetch squad suggestions right now.', 'error');
            setMatches([]);
        }
        setLoadingMatches(false);
    };

    const postProject = async () => {
        if (!user?.uid) return;
        if (!form.projectTitle.trim() || !form.projectSummary.trim()) {
            show('Add project title and summary first.', 'error');
            return;
        }

        setPostingProject(true);
        try {
            await addDoc(collection(db, 'projectSquads'), {
                projectTitle: form.projectTitle.trim(),
                projectSummary: form.projectSummary.trim(),
                neededDomain: form.neededDomain,
                preferredDepartment: form.preferredDepartment,
                requiredRole: form.requiredRole?.trim() || null,
                requestedByUid: user.uid,
                requestedByName: requesterName,
                requesterDepartment: requesterDept,
                requesterTier: normalizeTier(profile?.xp, profile?.tier),
                createdAt: new Date(),
            });
            show('Project posted to Team Builder.', 'success');
            setForm((prev) => ({ ...prev, projectTitle: '', projectSummary: '', requiredRole: '' }));
        } catch (err) {
            console.error('postProject failed', err);
            show('Failed to post project.', 'error');
        }
        setPostingProject(false);
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-2xl font-bold text-white">🤝 Skill-Based Squad Matchmaking</h1>
                <p className="text-slate-400 text-sm mt-1">Build project squads with Silver/Gold experts by domain, with CSE↔ECE collaboration boosts.</p>
            </div>

            <div className="card space-y-4">
                <div className="grid md:grid-cols-2 gap-3">
                    <div>
                        <label className="form-label">Project Title</label>
                        <input className="form-input" value={form.projectTitle} onChange={(e) => setForm({ ...form, projectTitle: e.target.value })} placeholder="Need a Media expert for a VLSI video" />
                    </div>
                    <div>
                        <label className="form-label">Required Role (Optional)</label>
                        <input className="form-input" value={form.requiredRole} onChange={(e) => setForm({ ...form, requiredRole: e.target.value })} placeholder="Video Editor / UI Designer / ML Developer" />
                    </div>
                </div>

                <div>
                    <label className="form-label">Project Summary</label>
                    <textarea className="form-input min-h-24" value={form.projectSummary} onChange={(e) => setForm({ ...form, projectSummary: e.target.value })} placeholder="Describe outcomes, timeline, and what kind of contributor you need." />
                </div>

                <div className="grid md:grid-cols-3 gap-3">
                    <div>
                        <label className="form-label">Needed Domain</label>
                        <select className="form-select" value={form.neededDomain} onChange={(e) => setForm({ ...form, neededDomain: e.target.value })}>
                            {DOMAIN_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="form-label">Preferred Department</label>
                        <select className="form-select" value={form.preferredDepartment} onChange={(e) => setForm({ ...form, preferredDepartment: e.target.value })}>
                            {DEPT_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                    </div>
                    <div className="flex items-end gap-2">
                        <button onClick={findMatches} disabled={loadingMatches} className="btn-secondary w-full justify-center">
                            {loadingMatches ? <Spinner size="sm" /> : 'Find Squad Matches'}
                        </button>
                    </div>
                </div>

                <div className="flex justify-end">
                    <button onClick={postProject} disabled={postingProject} className="btn-primary justify-center">
                        {postingProject ? <Spinner size="sm" /> : 'Post to Team Builder'}
                    </button>
                </div>
            </div>

            <div className="grid lg:grid-cols-3 gap-4">
                <div className="card lg:col-span-2 space-y-3">
                    <h3 className="text-lg font-bold text-white">Suggested Squad Members</h3>
                    {loadingMatches && <div className="py-8 flex justify-center"><Spinner /></div>}
                    {!loadingMatches && matches.length === 0 && <EmptyState title="No matches yet" message="Run Find Squad Matches to get Silver/Gold suggestions." />}
                    {!loadingMatches && matches.map((m) => (
                        <div key={m.uid} className="bg-white/5 border border-white/10 rounded-xl p-3 flex items-center gap-3">
                            <Avatar seed={m.avatarSeed || m.uid || m.displayName || m.name} size="sm" />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-white truncate">{m.displayName || m.name || 'ALIET Student'}</p>
                                <p className="text-[11px] text-slate-400 truncate">{m.department || 'N/A'} • {m.domain || 'General'} • {(Number(m.xp || 0)).toLocaleString()} XP</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Badge color={m.tier === 'Gold' ? 'gold' : 'blue'}>{m.tier}</Badge>
                                {m.cseEceBoost && <Badge color="violet">CSE↔ECE Boost</Badge>}
                                <span className="text-xs text-violet-300 font-bold">Score {m.matchScore}</span>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="card space-y-3">
                    <h3 className="text-lg font-bold text-white">Team Builder Feed</h3>
                    <p className="text-xs text-slate-400">Active squad posts: {squadCount}</p>
                    <div className="space-y-2 max-h-[420px] overflow-y-auto">
                        {recentProjects.map((p) => (
                            <div key={p.id} className="bg-white/5 border border-white/10 rounded-lg p-3">
                                <p className="text-sm font-bold text-white">{p.projectTitle}</p>
                                <p className="text-[11px] text-slate-400 mt-1">{p.neededDomain} • {p.preferredDepartment || 'Any Dept'}</p>
                                <p className="text-[11px] text-slate-500 mt-1">By {p.requestedByName || 'Student'} ({p.requesterDepartment || 'N/A'})</p>
                            </div>
                        ))}
                        {recentProjects.length === 0 && <EmptyState title="No squad posts" message="Be the first to post a collaboration request." />}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default SquadMatchmaking;
