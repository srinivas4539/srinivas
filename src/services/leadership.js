import { db } from '../firebase/config';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';

// ALIET ATC protocol: only Gold Tier (2000+ XP) are eligible.
export const getLeadershipCandidates = async (department) => {
    if (!department) return [];

    const q = query(
        collection(db, 'users'),
        where('department', '==', department),
        where('xp', '>=', 2000),
        orderBy('xp', 'desc'),
        limit(5)
    );

    const querySnapshot = await getDocs(q);
    const candidates = [];

    querySnapshot.forEach((docSnap) => {
        candidates.push({ id: docSnap.id, ...docSnap.data() });
    });

    return candidates;
};