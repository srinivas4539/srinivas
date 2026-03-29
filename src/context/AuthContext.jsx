// ─────────────────────────────────────────────────────────────
//  AuthContext.jsx — Firebase Auth + Role Detection
//
//  ROLES (Firebase custom claims):
//    student      — default for every ALIET student
//    contributor  — trusted club member (scan QRs, approve claims)
//    core_member  — ATC core team
//    admin        — full platform access
//
//  Role is read from the ID token's custom claims on every auth
//  state change, keeping role checks server-authoritative.
// ─────────────────────────────────────────────────────────────

import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithPopup,
    GoogleAuthProvider,
    signOut,
    sendPasswordResetEmail,
    updatePassword,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '../firebase/config';

// ─── Constants ───────────────────────────────────────────────
export const ROLES = {
    STUDENT: 'student',
    CONTRIBUTOR: 'contributor',
    CORE_MEMBER: 'core_member',
    ADMIN: 'admin',
};

const ROLE_HIERARCHY = {
    student: 1,
    contributor: 2,
    core_member: 3,
    admin: 4,
};

// ─── Context ─────────────────────────────────────────────────
const AuthContext = createContext(null);

function normalizeGender(input) {
    const value = String(input || '').trim().toLowerCase();
    if (['female', 'girl', 'f', 'woman'].includes(value)) return 'female';
    if (['male', 'boy', 'm', 'man'].includes(value)) return 'male';
    return 'male';
}

function readSelectedGender() {
    try {
        return normalizeGender(window.localStorage.getItem('alietGenderSelection'));
    } catch {
        return 'male';
    }
}

function saveSelectedGender(gender) {
    try {
        window.localStorage.setItem('alietGenderSelection', normalizeGender(gender));
    } catch {
        // no-op: storage may be blocked in strict browser privacy mode
    }
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
    return ctx;
}

// ─── Provider ────────────────────────────────────────────────
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);   // Firebase User object
    const [profile, setProfile] = useState(null);   // Firestore /users/{uid}
    const [role, setRole] = useState(null);   // e.g. 'student'
    const [loading, setLoading] = useState(true);
    const [profileReady, setProfileReady] = useState(false);
    const [authError, setAuthError] = useState(null);
    const markedLoginRef = useRef(null);

    // ── Extract role from ID token custom claims ───────────────
    const fetchRole = useCallback(async (firebaseUser) => {
        if (!firebaseUser) return null;
        // Force refresh ensures we get the latest custom claims after admin sets them
        const tokenResult = await firebaseUser.getIdTokenResult(true);
        return tokenResult.claims.role || ROLES.STUDENT;   // default: student
    }, []);

    // ── Fetch / create Firestore user profile ─────────────────
    const fetchProfile = useCallback(async (firebaseUser, detectedRole) => {
        const ref = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(ref);

        if (snap.exists()) {
            const existing = snap.data();
            if (!existing?.gender) {
                const selectedGender = readSelectedGender();
                try {
                    await updateDoc(ref, {
                        gender: selectedGender,
                        avatarType: selectedGender === 'female' ? 'girl_3d' : 'boy_3d',
                        updatedAt: serverTimestamp(),
                    });
                    return {
                        ...existing,
                        gender: selectedGender,
                        avatarType: selectedGender === 'female' ? 'girl_3d' : 'boy_3d',
                    };
                } catch {
                    return existing;
                }
            }
            return existing;
        }

        // First-time login: create profile document
        const selectedGender = readSelectedGender();
        const newProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'ALIET Student',
            photoURL: firebaseUser.photoURL || null,
            role: detectedRole,
            department: 'CSE',     // can be updated in profile settings
            rollNumber: '',
            domain: 'Tech',    // Tech | Media | Events
            xp: 0,
            tier: 'Bronze',
            streakCount: 0,
            longestStreak: 0,
            lastActiveDate: null,
            loginStreakCount: 0,
            longestLoginStreak: 0,
            lastLoginDate: null,
            avatarSeed: `${firebaseUser.uid}_${(firebaseUser.email || 'user').split('@')[0]}`,
            avatarStyle: ['bottts-neutral', 'adventurer', 'identicon', 'thumbs'][firebaseUser.uid.charCodeAt(0) % 4],
            gender: selectedGender,
            avatarType: selectedGender === 'female' ? 'girl_3d' : 'boy_3d',
            eventsAttended: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        };

        await setDoc(ref, newProfile);
        return newProfile;
    }, []);

    // ── Auth State Listener ────────────────────────────────────
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            try {
                if (firebaseUser) {
                    try {
                        const detectedRole = await Promise.race([
                            fetchRole(firebaseUser),
                            new Promise((_, reject) => setTimeout(() => reject(new Error('Role fetch timeout')), 5000))
                        ]);
                        const userProfile = await Promise.race([
                            fetchProfile(firebaseUser, detectedRole),
                            new Promise((_, reject) => setTimeout(() => reject(new Error('Profile fetch timeout')), 5000))
                        ]);
                        setRole(detectedRole);
                        setProfile(userProfile);
                        setProfileReady(true);
                    } catch (fetchErr) {
                        console.warn('[AuthContext] Profile fetch failed (offline?):', fetchErr);
                        setRole(ROLES.STUDENT);
                        setProfile(null);
                        setProfileReady(false);
                    }
                    setUser(firebaseUser);
                } else {
                    setUser(null);
                    setRole(null);
                    setProfile(null);
                    setProfileReady(false);
                }
            } catch (err) {
                console.error('[AuthContext] Error loading user:', err);
                // In demo mode (no Firebase), set mock user
                if (err.code === 'auth/network-request-failed' || err.message?.includes('demo')) {
                    setUser(null);
                }
            } finally {
                setLoading(false);
            }
        });
        return unsubscribe;
    }, [fetchRole, fetchProfile]);

    useEffect(() => {
        if (!user?.uid) return;
        const ref = doc(db, 'users', user.uid);
        const unsub = onSnapshot(ref, (snap) => {
            if (snap.exists()) {
                setProfile(snap.data());
                setProfileReady(true);
            }
        }, (err) => {
            console.warn('[AuthContext] Live profile sync failed:', err);
        });
        return () => unsub();
    }, [user?.uid]);

    useEffect(() => {
        if (!user?.uid) return;
        if (markedLoginRef.current === user.uid) return;

        const markDailyLogin = httpsCallable(functions, 'markDailyLogin');
        markDailyLogin({}).catch((err) => {
            console.warn('[AuthContext] markDailyLogin failed:', err?.message || err);
        }).finally(() => {
            markedLoginRef.current = user.uid;
        });
    }, [user?.uid]);

    // ── Auth Actions ───────────────────────────────────────────
    const loginEmail = async (identifier, password) => {
        setAuthError(null);
        let finalEmail = identifier;

        // If it's a roll number (no @), map it to the internal ATC domain
        if (!identifier.includes('@')) {
            finalEmail = `${identifier.toLowerCase()}@atc.aliet.ac.in`;
        }

        try {
            const userCredential = await signInWithEmailAndPassword(auth, finalEmail, password);
            return userCredential;
        } catch (err) {
            setAuthError(mapAuthError(err.code));
            throw err;
        }
    };

    const registerEmail = async (email, password) => {
        setAuthError(null);
        try {
            return await createUserWithEmailAndPassword(auth, email, password);
        } catch (err) {
            setAuthError(mapAuthError(err.code));
            throw err;
        }
    };

    const loginGoogle = async (selectedGender = 'male') => {
        setAuthError(null);
        try {
            saveSelectedGender(selectedGender);
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ hd: 'aliet.ac.in' }); // restrict to ALIET domain
            return await signInWithPopup(auth, provider);
        } catch (err) {
            setAuthError(mapAuthError(err.code));
            throw err;
        }
    };

    const logout = () => signOut(auth);

    const resetPassword = (email) => sendPasswordResetEmail(auth, email);

    const changePassword = (newPassword) => {
        if (!user) throw new Error('Must be logged in');
        return updatePassword(user, newPassword);
    };

    // ── Role Helpers ───────────────────────────────────────────
    const hasRole = (requiredRole) => {
        if (!role) return false;
        return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[requiredRole];
    };

    const isAdmin = () => hasRole(ROLES.ADMIN);
    const isCoreMember = () => hasRole(ROLES.CORE_MEMBER);
    const isContributor = () => hasRole(ROLES.CONTRIBUTOR);
    const isStudent = () => !!role; // any authenticated user

    // Refresh token (call after admin changes role via Cloud Function)
    const refreshRole = async () => {
        if (user) {
            const newRole = await fetchRole(user);
            setRole(newRole);
        }
    };

    const value = {
        // State
        user,
        profile,
        role,
        loading,
        profileReady,
        authError,

        // Auth actions
        loginEmail,
        registerEmail,
        loginGoogle,
        logout,
        resetPassword,
        changePassword,

        // Role checks
        hasRole,
        isAdmin,
        isCoreMember,
        isContributor,
        isStudent,
        refreshRole,

        // Setters (for profile updates)
        setProfile,
        setAuthError,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

// ─── Error Mapping ────────────────────────────────────────────
function mapAuthError(code) {
    const map = {
        'auth/user-not-found': 'No account found with this email.',
        'auth/wrong-password': 'Incorrect password. Try again.',
        'auth/email-already-in-use': 'This email is already registered.',
        'auth/weak-password': 'Password must be at least 6 characters.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/too-many-requests': 'Too many attempts. Please wait a moment.',
        'auth/network-request-failed': 'Network error. Check your connection.',
        'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
    };
    return map[code] || `Authentication error: ${code}`;
}

export default AuthContext;
