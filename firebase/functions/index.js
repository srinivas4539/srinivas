/* eslint-disable */
// ═══════════════════════════════════════════════════════════════
//  Cloud Functions — ATC Portal
//  ALIET Techpreneur Club, Vijayawada
// ═══════════════════════════════════════════════════════════════

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentUpdated, onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { auth, firestore } = require('firebase-admin');
const admin = require('firebase-admin');
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');

admin.initializeApp();
const db = admin.firestore();

// ─── Role Hierarchy ───────────────────────────────────────────
const ROLE_LEVEL = { student: 1, contributor: 2, core_member: 3, admin: 4 };
const VALID_ROLES = Object.keys(ROLE_LEVEL);

const TIER_THRESHOLDS = { Bronze: 0, Silver: 500, Gold: 2000 };
const TIER_DISCOUNT_RULES = {
    Bronze: { discountPct: 0, xpCost: 0 },
    Silver: { discountPct: 10, xpCost: 20 },
    Gold: { discountPct: 25, xpCost: 0 },
};

const DEFAULT_GEOFENCE = {
    centerLat: 16.5062,
    centerLng: 80.6480,
    radiusMeters: 100,
};

const ATTENDANCE_TOKEN_WINDOW_MS = 30 * 1000;
const ATTENDANCE_TOKEN_SECRET = process.env.ATTENDANCE_TOKEN_SECRET || 'atc-attendance-dev-secret';
const PAYMENT_TIME_TOLERANCE_MS = 15 * 60 * 1000;

const ANTICHEAT = {
    submissionBurstWindowMs: 30 * 60 * 1000,
    submissionBurstThreshold: 3,
    reviewerBiasWindowMs: 24 * 60 * 60 * 1000,
    reviewerBiasThreshold: 4,
    reciprocalWindowMs: 30 * 24 * 60 * 60 * 1000,
};

const SMART_SCORE_CONFIG = {
    enabled: true,
    effortWeight: 0.35,
    impactWeight: 0.35,
    consistencyWeight: 0.30,
    maxMultiplier: 3,
    minMultiplier: 0.6,
};

const STREAK_CONFIG = {
    streakMultiplierThreshold: 21, // 3 weeks in days
    baseMultiplier: 1.2,
    maxStreakDays: 100,
};

const BURNOUT_CONFIG = {
    weeklyActivityHoursThreshold: 20,
    lockoutDurationMs: 24 * 60 * 60 * 1000, // 24 hours
    trackingWindowMs: 7 * 24 * 60 * 60 * 1000, // 7 days
};

function computeTier(xp) {
    if (xp >= TIER_THRESHOLDS.Gold) return 'Gold';
    if (xp >= TIER_THRESHOLDS.Silver) return 'Silver';
    return 'Bronze';
}

function getTierDiscountRule(tier) {
    return TIER_DISCOUNT_RULES[tier] || TIER_DISCOUNT_RULES.Bronze;
}

function signAttendanceToken(eventId, rollNumber, slot) {
    const payload = `${eventId}:${String(rollNumber || '').toUpperCase()}:${slot}`;
    return crypto
        .createHmac('sha256', ATTENDANCE_TOKEN_SECRET)
        .update(payload)
        .digest('hex')
        .slice(0, 16);
}

function buildAttendanceToken(eventId, rollNumber, slot) {
    const cleanRoll = String(rollNumber || '').toUpperCase();
    const sig = signAttendanceToken(eventId, cleanRoll, slot);
    return `${eventId}:${cleanRoll}:${slot}:${sig}`;
}

function signEventGateToken(eventId, slot) {
    const payload = `event_gate:${eventId}:${slot}`;
    return crypto
        .createHmac('sha256', ATTENDANCE_TOKEN_SECRET)
        .update(payload)
        .digest('hex')
        .slice(0, 16);
}

function buildEventGateToken(eventId, slot) {
    const sig = signEventGateToken(eventId, slot);
    return `EVT:${eventId}:${slot}:${sig}`;
}

function parseAttendanceToken(qrData) {
    const parts = String(qrData || '').split(':');
    if (parts.length !== 4) return null;
    const [eventId, rollNumberRaw, slotRaw, sig] = parts;
    const slot = Number(slotRaw);
    const rollNumber = String(rollNumberRaw || '').toUpperCase();
    if (!eventId || !rollNumber || !Number.isFinite(slot) || !sig) return null;
    return { eventId, rollNumber, slot, sig };
}

function parseEventGateToken(qrData) {
    const parts = String(qrData || '').split(':');
    if (parts.length !== 4 || parts[0] !== 'EVT') return null;
    const [, eventId, slotRaw, sig] = parts;
    const slot = Number(slotRaw);
    if (!eventId || !Number.isFinite(slot) || !sig) return null;
    return { eventId, slot, sig };
}

function verifyAttendanceToken(parsedToken) {
    const nowSlot = Math.floor(Date.now() / ATTENDANCE_TOKEN_WINDOW_MS);
    const acceptedSlots = [nowSlot, nowSlot - 1, nowSlot + 1];
    if (!acceptedSlots.includes(parsedToken.slot)) return false;
    const expectedSig = signAttendanceToken(parsedToken.eventId, parsedToken.rollNumber, parsedToken.slot);
    return expectedSig === parsedToken.sig;
}

function normalizeRollNumber(value) {
    return String(value || '').trim().toUpperCase();
}

async function resolveStudentUidFromRoll(rollNumber) {
    const normalized = normalizeRollNumber(rollNumber);
    if (!normalized) return null;

    const usersByRoll = await db.collection('users').where('rollNumber', '==', normalized).limit(1).get();
    if (!usersByRoll.empty) return usersByRoll.docs[0].id;

    const usersByLegacyRoll = await db.collection('users').where('rollNo', '==', normalized).limit(1).get();
    if (!usersByLegacyRoll.empty) return usersByLegacyRoll.docs[0].id;

    return null;
}

function verifyEventGateToken(parsedToken) {
    const nowSlot = Math.floor(Date.now() / ATTENDANCE_TOKEN_WINDOW_MS);
    const acceptedSlots = [nowSlot, nowSlot - 1, nowSlot + 1];
    if (!acceptedSlots.includes(parsedToken.slot)) return false;
    const expectedSig = signEventGateToken(parsedToken.eventId, parsedToken.slot);
    return expectedSig === parsedToken.sig;
}

function classifyRisk(score) {
    if (score >= 80) return 'high';
    if (score >= 40) return 'medium';
    return 'low';
}

function buildRiskResult(signals) {
    const score = signals.reduce((sum, s) => sum + (s.weight || 0), 0);
    return {
        score,
        level: classifyRisk(score),
        reasons: signals.map((s) => s.code),
        details: signals,
        evaluatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
}

function signal(code, weight, meta = {}) {
    return { code, weight, ...meta };
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function haversineMeters(lat1, lon1, lat2, lon2) {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function resolveGeofence(eventData = {}, settings = {}) {
    const cfg = settings?.attendanceGeofence || {};
    const eventFence = eventData?.geofence || {};

    const centerLat = Number(eventFence.centerLat ?? cfg.centerLat ?? DEFAULT_GEOFENCE.centerLat);
    const centerLng = Number(eventFence.centerLng ?? cfg.centerLng ?? DEFAULT_GEOFENCE.centerLng);
    const radiusMeters = Number(eventFence.radiusMeters ?? cfg.radiusMeters ?? DEFAULT_GEOFENCE.radiusMeters);

    return {
        centerLat,
        centerLng,
        radiusMeters,
    };
}

function ensureGeofence({ latitude, longitude, eventData, settings }) {
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new HttpsError('invalid-argument', 'Valid latitude and longitude are required for attendance.');
    }

    const geofence = resolveGeofence(eventData, settings);
    const distanceMeters = haversineMeters(lat, lng, geofence.centerLat, geofence.centerLng);
    if (distanceMeters > geofence.radiusMeters) {
        throw new HttpsError(
            'permission-denied',
            `Outside attendance geofence. You are ${Math.round(distanceMeters)}m away; allowed radius is ${Math.round(geofence.radiusMeters)}m.`
        );
    }

    return { geofence, distanceMeters: Math.round(distanceMeters) };
}

async function logGeofenceViolation({
    eventId,
    attemptedBy,
    actorRole,
    latitude,
    longitude,
    geofence,
    distanceMeters,
    source,
    reason,
}) {
    const payload = {
        type: 'attendance_geofence_violation',
        eventId: eventId || null,
        attemptedBy: attemptedBy || null,
        actorRole: actorRole || 'student',
        source: source || 'attendance',
        reason: reason || 'outside_geofence',
        geofence: geofence || DEFAULT_GEOFENCE,
        attemptedLocation: {
            latitude: Number(latitude),
            longitude: Number(longitude),
        },
        distanceMeters: Number.isFinite(distanceMeters) ? Math.round(distanceMeters) : null,
        status: 'open',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    await Promise.all([
        db.collection('securityFlags').add(payload),
        db.collection('auditLogs').add({
            type: 'attendance_geofence_violation',
            actorUid: attemptedBy || null,
            actorName: attemptedBy || 'unknown',
            eventId: eventId || null,
            source: source || 'attendance',
            reason: reason || 'outside_geofence',
            distanceMeters: Number.isFinite(distanceMeters) ? Math.round(distanceMeters) : null,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }),
    ]);
}

async function enforceGeofenceWithAudit({
    eventId,
    attemptedBy,
    actorRole,
    latitude,
    longitude,
    eventData,
    settings,
    source,
}) {
    const geofence = resolveGeofence(eventData, settings);
    try {
        const result = ensureGeofence({ latitude, longitude, eventData, settings });
        return result;
    } catch (err) {
        if (err instanceof HttpsError && ['permission-denied', 'invalid-argument'].includes(err.code)) {
            const lat = Number(latitude);
            const lng = Number(longitude);
            const distanceMeters = Number.isFinite(lat) && Number.isFinite(lng)
                ? haversineMeters(lat, lng, geofence.centerLat, geofence.centerLng)
                : null;

            await logGeofenceViolation({
                eventId,
                attemptedBy,
                actorRole,
                latitude,
                longitude,
                geofence,
                distanceMeters,
                source,
                reason: err.code === 'invalid-argument' ? 'missing_or_invalid_coordinates' : 'outside_geofence',
            });
        }
        throw err;
    }
}

function parseHostname(urlStr) {
    try {
        return new URL(String(urlStr || '').trim()).hostname.toLowerCase();
    } catch (_) {
        return '';
    }
}

function tokenizeIdentity(user = {}) {
    const raw = [
        user.displayName,
        user.name,
        user.email,
        user.rollNumber,
        user.department,
        user.domain,
    ].filter(Boolean).join(' ').toLowerCase();

    return raw
        .split(/[^a-z0-9]+/g)
        .map((t) => t.trim())
        .filter((t) => t.length >= 3);
}

async function fetchJsonWithTimeout(url, timeoutMs = 3500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: 'GET',
            headers: { 'User-Agent': 'ATC-Portal-Validator' },
            signal: controller.signal,
        });
        if (!res.ok) return null;
        return await res.json();
    } catch (_) {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

async function inspectGithubEvidence(proofURL) {
    try {
        const parsed = new URL(String(proofURL));
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length < 2) {
            return { valid: false, owner: '', repo: '', language: '', stars: 0, hasReadme: false, signals: ['github_path_invalid'] };
        }

        const owner = parts[0];
        const repo = parts[1].replace(/\.git$/i, '');
        const repoMeta = await fetchJsonWithTimeout(`https://api.github.com/repos/${owner}/${repo}`);
        const readmeMeta = await fetchJsonWithTimeout(`https://api.github.com/repos/${owner}/${repo}/readme`);

        return {
            valid: !!repoMeta,
            owner,
            repo,
            language: repoMeta?.language || '',
            stars: Number(repoMeta?.stargazers_count || 0),
            hasReadme: !!readmeMeta,
            signals: [
                repoMeta ? 'github_repo_found' : 'github_repo_not_found',
                readmeMeta ? 'github_readme_found' : 'github_readme_missing',
            ],
        };
    } catch (_) {
        return { valid: false, owner: '', repo: '', language: '', stars: 0, hasReadme: false, signals: ['github_parse_failed'] };
    }
}

function inferDomainMatch({ claimType, proofURL }) {
    const host = parseHostname(proofURL);
    const isGithub = host.includes('github.com');
    const isFigma = host.includes('figma.com');

    if (claimType === 'coding') return isGithub;
    if (claimType === 'design') return isFigma;
    if (claimType === 'event_support') return isFigma || isGithub || host.length > 0;
    return host.length > 0;
}

function computeOriginalityLikelihood({ identityTokens, githubInspection, proofURL, claimText }) {
    let score = 45;
    const signals = [];

    const host = parseHostname(proofURL);
    if (host) {
        score += 8;
        signals.push('proof_url_parse_ok');
    } else {
        signals.push('proof_url_invalid');
        score -= 30;
    }

    if (host.includes('github.com')) {
        if (githubInspection.valid) {
            score += 20;
            if (githubInspection.hasReadme) score += 6;

            const ownerLower = String(githubInspection.owner || '').toLowerCase();
            const ownerMatched = identityTokens.some((t) => ownerLower.includes(t));
            if (ownerMatched) {
                score += 12;
                signals.push('github_owner_identity_match');
            } else {
                score -= 8;
                signals.push('github_owner_no_identity_match');
            }
        } else {
            score -= 18;
        }
    }

    const claimTextLower = String(claimText || '').toLowerCase();
    const textIdentityHits = identityTokens.filter((t) => claimTextLower.includes(t)).length;
    if (textIdentityHits > 0) {
        score += 6;
        signals.push('claim_text_identity_signals');
    }

    return {
        score: clamp(Math.round(score), 0, 100),
        signals,
    };
}

function calculateSmartScore({ baseXp, effortHours = 1, impactCount = 1, streakCount = 0 }) {
    const safeBase = Math.max(1, Number(baseXp || 1));
    const safeEffort = Math.max(0, Number(effortHours || 0));
    const safeImpact = Math.max(0, Number(impactCount || 0));
    const safeStreak = Math.max(0, Number(streakCount || 0));

    const effortNorm = clamp(safeEffort / 8, 0, 1); // 8h+ treated as max effort
    const impactNorm = clamp(safeImpact / 100, 0, 1); // 100+ impacted treated as max
    const consistencyNorm = clamp(safeStreak / 10, 0, 1); // streak 10+ treated as max

    const composite =
        effortNorm * SMART_SCORE_CONFIG.effortWeight +
        impactNorm * SMART_SCORE_CONFIG.impactWeight +
        consistencyNorm * SMART_SCORE_CONFIG.consistencyWeight;

    const multiplier = clamp(
        SMART_SCORE_CONFIG.minMultiplier + composite * (SMART_SCORE_CONFIG.maxMultiplier - SMART_SCORE_CONFIG.minMultiplier),
        SMART_SCORE_CONFIG.minMultiplier,
        SMART_SCORE_CONFIG.maxMultiplier
    );

    return {
        score: Math.round(safeBase * multiplier),
        multiplier: Number(multiplier.toFixed(2)),
        factors: {
            effortHours: safeEffort,
            impactCount: safeImpact,
            streakCount: safeStreak,
            effortNorm: Number(effortNorm.toFixed(2)),
            impactNorm: Number(impactNorm.toFixed(2)),
            consistencyNorm: Number(consistencyNorm.toFixed(2)),
        },
    };
}

function describeSmartScore({ multiplier, factors }) {
    const reasons = [];

    if ((factors?.effortHours || 0) >= 6) reasons.push('high effort time');
    else if ((factors?.effortHours || 0) <= 1) reasons.push('low effort time');

    if ((factors?.impactCount || 0) >= 50) reasons.push('strong participant impact');
    else if ((factors?.impactCount || 0) <= 5) reasons.push('limited participant impact');

    if ((factors?.streakCount || 0) >= 5) reasons.push('strong consistency streak');
    else if ((factors?.streakCount || 0) === 0) reasons.push('no consistency streak yet');

    const reasonsText = reasons.length ? reasons.join(', ') : 'balanced contribution profile';
    return `Smart Score ${multiplier}x based on ${reasonsText}.`;
}

function scoreByTier(tier) {
    if (tier === 'Gold') return 100;
    if (tier === 'Silver') return 70;
    return 40;
}

// ─── Streak Multiplier System ─────────────────────────────────
function calculateStreakMultiplier(streakCount = 0) {
    if (streakCount < STREAK_CONFIG.streakMultiplierThreshold) return 1.0;
    // Cap multiplier scaling at maxStreakDays
    const cappedStreak = Math.min(streakCount, STREAK_CONFIG.maxStreakDays);
    const excessDays = cappedStreak - STREAK_CONFIG.streakMultiplierThreshold;
    // +0.1x per week after threshold (so 1.2x at 21 days, 1.3x at 28 days, etc)
    const bonusMultiplier = (excessDays / 7) * 0.1;
    return Number((STREAK_CONFIG.baseMultiplier + bonusMultiplier).toFixed(2));
}

// ─── Burnout Detection & Wellness System ────────────────────
async function computeWeeklyActivityHours(userId, tx) {
    const weekStart = new Date();
    const day = weekStart.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    weekStart.setDate(weekStart.getDate() + diff);
    weekStart.setHours(0, 0, 0, 0);
    const weekStartTime = admin.firestore.Timestamp.fromDate(weekStart);
    
    const claimsSnap = await tx.get(
        db.collection('claims')
            .where('submittedBy', '==', userId)
            .where('status', '==', 'approved')
            .where('reviewedAt', '>=', weekStartTime)
    );
    
    let totalHours = 0;
    claimsSnap.forEach(doc => {
        totalHours += Number(doc.data().effortHours || 1);
    });
    
    return totalHours;
}

async function checkBurnoutStatus(userId, user, tx) {
    const weeklyHours = await computeWeeklyActivityHours(userId, tx);
    const isBurnedOut = weeklyHours > BURNOUT_CONFIG.weeklyActivityHoursThreshold;
    const lastBurnoutLock = user.lastBurnoutLockTime ? user.lastBurnoutLockTime.toMillis() : 0;
    const lockoutExpiry = lastBurnoutLock + BURNOUT_CONFIG.lockoutDurationMs;
    const lockoutActive = Date.now() < lockoutExpiry;
    
    return {
        isBurnedOut,
        weeklyHours,
        lockoutActive,
        lockoutExpiryTime: new Date(lockoutExpiry),
    };
}

function computeRecruitmentScore(user = {}, approvedSkillClaims = 0) {
    const xp = Number(user.xp || 0);
    const tierScore = scoreByTier(user.tier || 'Bronze');
    const consistencyScore = clamp((Number(user.streakCount || 0) / 10) * 100, 0, 100);
    const contributionScore = clamp((Number(user.approvedClaims || 0) / 10) * 100, 0, 100);
    const eventScore = clamp((Number(user.eventsAttended || 0) / 20) * 100, 0, 100);
    const xpScore = clamp((xp / 3000) * 100, 0, 100);
    const skillsScore = clamp((approvedSkillClaims / 6) * 100, 0, 100);

    const finalScore = Math.round(
        xpScore * 0.30 +
        tierScore * 0.20 +
        contributionScore * 0.20 +
        consistencyScore * 0.10 +
        eventScore * 0.10 +
        skillsScore * 0.10
    );

    return {
        score: finalScore,
        breakdown: {
            xpScore: Math.round(xpScore),
            tierScore: Math.round(tierScore),
            contributionScore: Math.round(contributionScore),
            consistencyScore: Math.round(consistencyScore),
            eventScore: Math.round(eventScore),
            skillsScore: Math.round(skillsScore),
        },
    };
}

function getWeekStart(date = new Date()) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day; // Monday as week start
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
}

function getWeekKey(date = new Date()) {
    const ws = getWeekStart(date);
    const y = ws.getFullYear();
    const m = String(ws.getMonth() + 1).padStart(2, '0');
    const d = String(ws.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

const WEEKLY_MISSIONS = [
    {
        id: 'attend_2_events_week',
        title: 'Attend 2 Events This Week',
        description: 'Join at least two ATC events this week.',
        rewardXp: 80,
        badgeId: 'mission_event_sprinter',
        target: 2,
    },
    {
        id: 'ask_3_questions_week',
        title: 'Ask 3 Questions This Week',
        description: 'Submit three meaningful contribution claims/questions this week.',
        rewardXp: 60,
        badgeId: 'mission_inquisitor',
        target: 3,
    },
    {
        id: 'organize_1_activity_week',
        title: 'Organize 1 Activity',
        description: 'Get one event-support style contribution approved this week.',
        rewardXp: 120,
        badgeId: 'mission_activity_captain',
        target: 1,
    },
];

async function buildWeeklyMissionSnapshot(uid) {
    const weekStart = getWeekStart();
    const weekKey = getWeekKey();
    const weekStartTs = admin.firestore.Timestamp.fromDate(weekStart);

    const [scanLedgerSnap, claimsSnap, missionClaimsSnap] = await Promise.all([
        db.collection(`users/${uid}/xpLedger`)
            .where('source', '==', 'event_scan')
            .where('timestamp', '>=', weekStartTs)
            .get(),
        db.collection('claims')
            .where('submittedBy', '==', uid)
            .where('submittedAt', '>=', weekStartTs)
            .get(),
        db.collection(`users/${uid}/missions`)
            .where('periodKey', '==', weekKey)
            .get(),
    ]);

    const attendedCount = scanLedgerSnap.size;
    const claimsCount = claimsSnap.size;
    const organizingCount = claimsSnap.docs.filter((d) => {
        const c = d.data() || {};
        return c.status === 'approved' && ['event_support', 'other'].includes(c.type);
    }).length;

    const claimedMap = {};
    missionClaimsSnap.forEach((d) => {
        const m = d.data() || {};
        claimedMap[m.missionId] = true;
    });

    const missions = WEEKLY_MISSIONS.map((m) => {
        const progress =
            m.id === 'attend_2_events_week' ? attendedCount :
            m.id === 'ask_3_questions_week' ? claimsCount :
            organizingCount;

        const completed = progress >= m.target;
        const claimed = !!claimedMap[m.id];
        return {
            ...m,
            progress,
            completed,
            claimed,
        };
    });

    return { weekKey, weekStart: weekStart.toISOString(), missions };
}

function parsePossiblePaymentTimestamp(text) {
    if (!text) return null;

    const dateMatch = text.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})|((\d{4})-(\d{2})-(\d{2}))/);
    const timeMatch = text.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);

    if (!dateMatch || !timeMatch) return null;

    let year;
    let month;
    let day;

    if (dateMatch[4]) {
        year = Number(dateMatch[5]);
        month = Number(dateMatch[6]);
        day = Number(dateMatch[7]);
    } else {
        day = Number(dateMatch[1]);
        month = Number(dateMatch[2]);
        year = Number(dateMatch[3]);
        if (year < 100) year += 2000;
    }

    let hours = Number(timeMatch[1]);
    const minutes = Number(timeMatch[2]);
    const seconds = Number(timeMatch[3] || 0);
    const meridiem = (timeMatch[4] || '').toUpperCase();

    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;

    const ts = new Date(year, month - 1, day, hours, minutes, seconds).getTime();
    return Number.isFinite(ts) ? ts : null;
}

function normalizeAmount(amount) {
    return Number(Number(amount || 0).toFixed(2));
}

async function extractPaymentText({ screenshotUrl, screenshotText }) {
    if (screenshotText && String(screenshotText).trim()) {
        return String(screenshotText);
    }

    const ocrApiKey = process.env.OCR_SPACE_API_KEY;
    if (!ocrApiKey || !screenshotUrl) return '';

    try {
        const resp = await fetch('https://api.ocr.space/parse/image', {
            method: 'POST',
            headers: {
                apikey: ocrApiKey,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                url: screenshotUrl,
                language: 'eng',
                isOverlayRequired: 'false',
            }),
        });

        const payload = await resp.json();
        return payload?.ParsedResults?.[0]?.ParsedText || '';
    } catch (err) {
        console.error('OCR extraction failed:', err.message);
        return '';
    }
}

async function validatePaymentProofInternal({ transactionId, expectedAmount, screenshotUrl, screenshotText }) {
    const normalizedTxnId = String(transactionId || '').trim().toUpperCase();
    const text = await extractPaymentText({ screenshotUrl, screenshotText });
    const normalizedText = String(text || '').toUpperCase();

    const txMatch = normalizedTxnId ? normalizedText.includes(normalizedTxnId) : false;

    const expected = normalizeAmount(expectedAmount);
    const amountPatterns = [
        expected.toString(),
        expected.toFixed(2),
        `INR ${expected.toFixed(2)}`,
        `RS ${expected.toFixed(2)}`,
        `₹${expected.toFixed(2)}`,
    ].map((s) => s.toUpperCase());

    const amountMatch = amountPatterns.some((pat) => normalizedText.includes(pat));

    const paymentTs = parsePossiblePaymentTimestamp(normalizedText);
    const now = Date.now();
    const dateTimeCurrent = paymentTs ? Math.abs(now - paymentTs) <= PAYMENT_TIME_TOLERANCE_MS : false;

    const passed = txMatch && amountMatch && dateTimeCurrent;

    return {
        passed,
        extractedText: text,
        checks: {
            txMatch,
            amountMatch,
            dateTimeCurrent,
        },
        paymentTimestamp: paymentTs,
        validatedAt: now,
    };
}

function getCoinDelta(oldXP, newXP) {
    return Math.max(0, Math.floor(newXP / 50) - Math.floor(oldXP / 50));
}

function toDateKey(date = new Date()) {
    return date.toISOString().split('T')[0];
}

function getYesterdayKey(date = new Date()) {
    const d = new Date(date);
    d.setDate(d.getDate() - 1);
    return toDateKey(d);
}

function computeStreakUpdate(user = {}, date = new Date()) {
    const today = toDateKey(date);
    const yesterday = getYesterdayKey(date);
    const lastActive = user.lastActiveDate || null;
    const current = Number(user.streakCount || 0);

    if (lastActive === today) {
        return {
            streakCount: current,
            longestStreak: Math.max(Number(user.longestStreak || 0), current),
            lastActiveDate: today,
            incrementedToday: false,
        };
    }

    if (lastActive === yesterday) {
        const next = current + 1;
        return {
            streakCount: next,
            longestStreak: Math.max(Number(user.longestStreak || 0), next),
            lastActiveDate: today,
            incrementedToday: true,
        };
    }

    return {
        streakCount: 1,
        longestStreak: Math.max(Number(user.longestStreak || 0), 1),
        lastActiveDate: today,
        incrementedToday: true,
    };
}

// ═══════════════════════════════════════════════════════════════
//  XPEngine: Transactional Helper
// ═══════════════════════════════════════════════════════════════
function buildXPUpdate(tx, userRef, userSnap, rawXpReward, maxDailyXP, source, description, approvedBy) {
    const user = userSnap.data() || {};
    const today = new Date().toISOString().split('T')[0];
    let userDailyXP = user.dailyXPDate === today ? (user.dailyXP || 0) : 0;

    let awardedXP = rawXpReward;
    let capped = false;

    if (userDailyXP + awardedXP > maxDailyXP) {
        awardedXP = Math.max(0, maxDailyXP - userDailyXP);
        capped = true;
    }

    if (awardedXP === 0) return { updateData: null, awardedXP: 0, capped };

    const currentXP = user.xp || 0;
    const newXP = currentXP + awardedXP;
    const coinDelta = getCoinDelta(currentXP, newXP);

    const updateData = {
        xp: newXP,
        tier: computeTier(newXP),
        dailyXP: userDailyXP + awardedXP,
        dailyXPDate: today,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    const streak = computeStreakUpdate(user);
    updateData.streakCount = streak.streakCount;
    updateData.longestStreak = streak.longestStreak;
    updateData.lastActiveDate = streak.lastActiveDate;

    if (coinDelta > 0) {
        updateData.atcCoins = admin.firestore.FieldValue.increment(coinDelta);
    }

    const ledgerRef = db.collection(`users/${userSnap.id}/xpLedger`).doc();
    tx.set(ledgerRef, {
        source,
        description,
        amount: awardedXP,
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        approvedBy: approvedBy || 'system',
    });

    return { updateData, awardedXP, capped, streak };
}

// ═══════════════════════════════════════════════════════════════
//  setUserRole
// ═══════════════════════════════════════════════════════════════
exports.setUserRole = onCall(async (request) => {
    const { uid, role } = request.data;
    const callerRole = request.auth?.token?.role;
    if (callerRole !== 'admin') throw new HttpsError('permission-denied', 'Only admins can assign roles.');
    if (!uid || !role) throw new HttpsError('invalid-argument', 'uid and role are required.');
    if (!VALID_ROLES.includes(role)) throw new HttpsError('invalid-argument', 'Invalid role.');
    if (uid === request.auth.uid && role !== 'admin') throw new HttpsError('failed-precondition', 'Admin cannot demote themselves.');

    await admin.auth().setCustomUserClaims(uid, { role });
    await db.collection('users').doc(uid).update({ role });
    return { success: true };
});

// ═══════════════════════════════════════════════════════════════
//  markDailyLogin — Tracks login streak separately from activity streak
// ═══════════════════════════════════════════════════════════════
exports.markDailyLogin = onCall(async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');

    const today = toDateKey();
    const yesterday = getYesterdayKey();
    const userRef = db.collection('users').doc(uid);

    let result = {
        success: true,
        alreadyMarked: false,
        loginStreakCount: 0,
        longestLoginStreak: 0,
        lastLoginDate: today,
    };

    await db.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists) throw new HttpsError('not-found', 'User profile not found.');

        const user = snap.data() || {};
        const lastLoginDate = user.lastLoginDate || null;
        const currentStreak = Number(user.loginStreakCount || 0);
        const currentLongest = Number(user.longestLoginStreak || 0);

        if (lastLoginDate === today) {
            result = {
                ...result,
                alreadyMarked: true,
                loginStreakCount: currentStreak,
                longestLoginStreak: currentLongest,
                lastLoginDate,
            };
            return;
        }

        const nextStreak = lastLoginDate === yesterday ? currentStreak + 1 : 1;
        const nextLongest = Math.max(currentLongest, nextStreak);

        tx.update(userRef, {
            loginStreakCount: nextStreak,
            longestLoginStreak: nextLongest,
            lastLoginDate: today,
            lastLoginAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        tx.set(db.collection('auditLogs').doc(), {
            type: 'daily_login_marked',
            targetUid: uid,
            actorUid: uid,
            actorName: request.auth?.token?.name || request.auth?.token?.email || uid,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            loginStreakCount: nextStreak,
        });

        result = {
            ...result,
            alreadyMarked: false,
            loginStreakCount: nextStreak,
            longestLoginStreak: nextLongest,
            lastLoginDate: today,
        };
    });

    return result;
});

// ═══════════════════════════════════════════════════════════════
//  createStudentAccount — Admin SDK Account Creation
// ═══════════════════════════════════════════════════════════════
exports.createStudentAccount = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (callerRole !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');

    const { name, rollNumber, department, domain, role, password, personalEmail } = request.data;
    if (!name || !rollNumber || !department || !domain || !role || !password || !personalEmail) {
        throw new HttpsError('invalid-argument', 'Missing required fields.');
    }

    // Validate roll number format (basic check)
    if (!/^[0-9]{2}[A-Z,0-9]{2}1A[0-9]{4}$/i.test(rollNumber) && rollNumber.length < 5) {
        // throw new HttpsError('invalid-argument', 'Invalid roll number format.');
    }

    const constructedEmail = `${rollNumber.toLowerCase()}@atc.aliet.ac.in`;

    try {
        const userRecord = await admin.auth().createUser({
            email: constructedEmail,
            password: password,
            displayName: name,
        });

        await admin.auth().setCustomUserClaims(userRecord.uid, { role });

        const userData = {
            uid: userRecord.uid,
            name,
            rollNumber: rollNumber.toUpperCase(),
            email: constructedEmail,
            personalEmail, // stored for notifications
            department,
            domain,
            role,
            xp: 0,
            atcCoins: 0,
            tier: 'Bronze',
            streakCount: 0,
            longestStreak: 0,
            lastActiveDate: null,
            loginStreakCount: 0,
            longestLoginStreak: 0,
            lastLoginDate: null,
            avatarSeed: `${rollNumber.toUpperCase()}_${userRecord.uid.slice(0, 8)}`,
            avatarStyle: ['bottts-neutral', 'adventurer', 'identicon', 'thumbs'][userRecord.uid.charCodeAt(0) % 4],
            badgesEarned: [],
            joinedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            status: 'active'
        };

        await db.collection('users').doc(userRecord.uid).set(userData);

        // Notify user via personal email (Implementation placeholder)
        console.log(`[Notification] Would send email to ${personalEmail} for user ${rollNumber}`);

        return { success: true, uid: userRecord.uid };
    } catch (error) {
        console.error('Error creating student:', error);
        throw new HttpsError('internal', error.message);
    }
});

// ═══════════════════════════════════════════════════════════════
//  resetStudentPassword — Admin resets student password
// ═══════════════════════════════════════════════════════════════
exports.resetStudentPassword = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (callerRole !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');

    const { uid, newPassword } = request.data;
    if (!uid || !newPassword) throw new HttpsError('invalid-argument', 'Missing fields.');

    try {
        await admin.auth().updateUser(uid, { password: newPassword });

        const userSnap = await db.collection('users').doc(uid).get();
        const personalEmail = userSnap.data()?.personalEmail;

        if (personalEmail) {
            console.log(`[Notification] Would send password reset email to ${personalEmail}`);
        }

        return { success: true };
    } catch (error) {
        throw new HttpsError('internal', error.message);
    }
});

// ═══════════════════════════════════════════════════════════════
//  toggleUserStatus — Deactivate/Activate account
// ═══════════════════════════════════════════════════════════════
exports.toggleUserStatus = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (callerRole !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');

    const { uid, disabled } = request.data;
    if (!uid) throw new HttpsError('invalid-argument', 'UID required.');

    try {
        await admin.auth().updateUser(uid, { disabled });
        await db.collection('users').doc(uid).update({ status: disabled ? 'deactivated' : 'active' });
        return { success: true };
    } catch (error) {
        throw new HttpsError('internal', error.message);
    }
});

// ═══════════════════════════════════════════════════════════════
//  deleteUserAccount — Wipe account and data
// ═══════════════════════════════════════════════════════════════
exports.deleteUserAccount = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (callerRole !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');

    const { uid } = request.data;
    if (!uid) throw new HttpsError('invalid-argument', 'UID required.');

    try {
        await admin.auth().deleteUser(uid);
        await db.collection('users').doc(uid).delete();
        // Note: In production, we should probably delete secondary collections too (xpLedger, etc.)
        return { success: true };
    } catch (error) {
        throw new HttpsError('internal', error.message);
    }
});

// ═══════════════════════════════════════════════════════════════
//  initUserRole
// ═══════════════════════════════════════════════════════════════
exports.initUserRole = onCall(async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    const user = await admin.auth().getUser(uid);
    if (user.customClaims?.role) return { role: user.customClaims.role };
    await admin.auth().setCustomUserClaims(uid, { role: 'student' });
    return { role: 'student' };
});

// ═══════════════════════════════════════════════════════════════
//  getEventRegistrationQuote — Student quote for dynamic discount
// ═══════════════════════════════════════════════════════════════
exports.getEventRegistrationQuote = onCall(async (request) => {
    const uid = request.auth?.uid;
    const { eventId } = request.data || {};

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    if (!eventId) throw new HttpsError('invalid-argument', 'eventId required.');

    const [eventSnap, userSnap] = await Promise.all([
        db.collection('events').doc(eventId).get(),
        db.collection('users').doc(uid).get(),
    ]);

    if (!eventSnap.exists) throw new HttpsError('not-found', 'Event not found.');
    if (!userSnap.exists) throw new HttpsError('not-found', 'User profile not found.');

    const eventData = eventSnap.data();
    const userData = userSnap.data();
    const baseFee = Number(eventData.registrationFee || 0);

    const currentTier = userData.tier || computeTier(userData.xp || 0);
    const tierRule = getTierDiscountRule(currentTier);
    const tierDiscountAmount = Math.floor(baseFee * (tierRule.discountPct / 100));
    const finalFee = Math.max(0, baseFee - tierDiscountAmount);

    return {
        success: true,
        eventId,
        baseFee,
        currentTier,
        discountPct: tierRule.discountPct,
        tierDiscountAmount,
        xpCost: tierRule.xpCost,
        finalFee,
    };
});

// ═══════════════════════════════════════════════════════════════
//  validatePaymentProof — AI/OCR-like payment evidence checks
// ═══════════════════════════════════════════════════════════════
exports.validatePaymentProof = onCall(async (request) => {
    const uid = request.auth?.uid;
    const { transactionId, expectedAmount, screenshotUrl, screenshotText } = request.data || {};

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    if (!transactionId || typeof expectedAmount !== 'number') {
        throw new HttpsError('invalid-argument', 'transactionId and expectedAmount are required.');
    }

    const result = await validatePaymentProofInternal({
        transactionId,
        expectedAmount,
        screenshotUrl,
        screenshotText,
    });

    return {
        success: true,
        passed: result.passed,
        checks: result.checks,
        validatedAt: result.validatedAt,
    };
});

// ═══════════════════════════════════════════════════════════════
//  validateClaimEvidenceAI — Sanity check for GitHub/Figma evidence
// ═══════════════════════════════════════════════════════════════
exports.validateClaimEvidenceAI = onCall(async (request) => {
    const uid = request.auth?.uid;
    const { claimType, title, claimDescription, result, proofURL } = request.data || {};

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    if (!claimType) throw new HttpsError('invalid-argument', 'claimType is required.');
    if (!proofURL) throw new HttpsError('invalid-argument', 'proofURL is required for evidence validation.');

    const userSnap = await db.collection('users').doc(uid).get();
    const userData = userSnap.data() || {};

    const host = parseHostname(proofURL);
    const isGithub = host.includes('github.com');
    const isFigma = host.includes('figma.com');
    const domainMatch = inferDomainMatch({ claimType, proofURL });

    const githubInspection = isGithub ? await inspectGithubEvidence(proofURL) : { valid: false, signals: [] };
    const identityTokens = tokenizeIdentity(userData);
    const originality = computeOriginalityLikelihood({
        identityTokens,
        githubInspection,
        proofURL,
        claimText: `${title || ''} ${claimDescription || ''} ${result || ''}`,
    });

    let score = originality.score;
    const riskSignals = [];

    if (!domainMatch) {
        score -= 30;
        riskSignals.push('domain_mismatch');
    }

    if (!host) {
        score -= 25;
        riskSignals.push('invalid_evidence_url');
    }

    if (claimType === 'coding' && !isGithub) {
        riskSignals.push('coding_claim_without_github');
        score -= 20;
    }

    if (claimType === 'design' && !isFigma) {
        riskSignals.push('design_claim_without_figma');
        score -= 18;
    }

    if (isGithub && !githubInspection.valid) {
        riskSignals.push('github_repo_unverified');
        score -= 15;
    }

    const finalScore = clamp(Math.round(score), 0, 100);
    const level = finalScore < 45 ? 'high' : finalScore < 70 ? 'medium' : 'low';

    return {
        success: true,
        passed: level !== 'high',
        score: finalScore,
        level,
        domainMatch,
        originalityLikelihood: originality.score,
        summary: {
            claimType,
            host,
            isGithub,
            isFigma,
            github: githubInspection,
        },
        reasons: [
            ...riskSignals,
            ...(originality.signals || []),
            ...(githubInspection.signals || []),
        ],
        evaluatedAt: Date.now(),
    };
});

// ═══════════════════════════════════════════════════════════════
//  getEventGateToken — Admin 30-second rotating event QR
// ═══════════════════════════════════════════════════════════════
exports.getEventGateToken = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    const { eventId } = request.data || {};

    if (!['admin', 'core_member'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Admins/Core Members only.');
    }
    if (!eventId) throw new HttpsError('invalid-argument', 'eventId is required.');

    const eventSnap = await db.collection('events').doc(eventId).get();
    if (!eventSnap.exists) throw new HttpsError('not-found', 'Event not found.');

    const slot = Math.floor(Date.now() / ATTENDANCE_TOKEN_WINDOW_MS);
    const token = buildEventGateToken(eventId, slot);
    const expiresAt = (slot + 1) * ATTENDANCE_TOKEN_WINDOW_MS;

    return {
        success: true,
        eventId,
        token,
        issuedAt: Date.now(),
        expiresAt,
        ttlSeconds: 30,
    };
});

// ═══════════════════════════════════════════════════════════════
//  studentCheckInWithGateToken — Student self check-in by event gate QR
// ═══════════════════════════════════════════════════════════════
exports.studentCheckInWithGateToken = onCall(async (request) => {
    const uid = request.auth?.uid;
    const { qrData, latitude, longitude } = request.data || {};

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    if (!qrData) throw new HttpsError('invalid-argument', 'qrData is required.');

    const parsedGateToken = parseEventGateToken(qrData);
    if (!parsedGateToken || !verifyEventGateToken(parsedGateToken)) {
        throw new HttpsError('failed-precondition', 'Invalid or expired event gate QR. Please scan the latest QR.');
    }

    const eventId = parsedGateToken.eventId;
    let finalReward = 0;

    const [eventPreSnap, settingsPreSnap] = await Promise.all([
        db.collection('events').doc(eventId).get(),
        db.collection('settings').doc('gamification').get(),
    ]);
    if (!eventPreSnap.exists) throw new HttpsError('not-found', 'Event not found.');

    await enforceGeofenceWithAudit({
        eventId,
        attemptedBy: uid,
        actorRole: 'student',
        latitude,
        longitude,
        eventData: eventPreSnap.data() || {},
        settings: settingsPreSnap.data() || {},
        source: 'student_gate_checkin',
    });

    await db.runTransaction(async (tx) => {
        const settingsSnap = await tx.get(db.collection('settings').doc('gamification'));
        const settings = settingsSnap.data() || {};
        const maxDailyXP = settings.maxDailyXP ?? 200;
        const allowStreak = settings.allowStreakBonus ?? true;
        const streakBonusAmount = settings.streak_bonus ?? 30;
        const defaultEventXp = settings.event_participation ?? 50;

        const eventRef = db.collection('events').doc(eventId);
        const eventSnap = await tx.get(eventRef);
        if (!eventSnap.exists) throw new HttpsError('not-found', 'Event not found.');
        if (eventSnap.data().attendanceQRActive !== true) {
            throw new HttpsError('failed-precondition', 'Attendance scanning is not active.');
        }

        ensureGeofence({
            latitude,
            longitude,
            eventData: eventSnap.data() || {},
            settings,
        });

        const regRef = db.collection(`events/${eventId}/registrations`).doc(uid);
        const regSnap = await tx.get(regRef);
        if (!regSnap.exists || regSnap.data().status !== 'approved') {
            throw new HttpsError('failed-precondition', 'You are not approved for this event.');
        }

        if ((regSnap.data().finalFeePaid || 0) > 0 && regSnap.data().paymentValidationStatus !== 'valid') {
            throw new HttpsError('failed-precondition', 'Payment is not validated yet.');
        }

        const scanRef = db.collection(`events/${eventId}/scans`).doc(uid);
        const scanSnap = await tx.get(scanRef);
        if (scanSnap.exists) {
            throw new HttpsError('already-exists', 'Attendance already marked for this event.');
        }

        const userRef = db.collection('users').doc(uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) throw new HttpsError('not-found', 'Student profile missing.');

        const attendanceMode = eventSnap.data().attendanceMode || 'registration_validation';
        const configuredReward = Number(eventSnap.data().attendanceRewardXp ?? eventSnap.data().xp ?? defaultEventXp);

        const baseXp = attendanceMode === 'registration_validation'
            ? Math.max(0, configuredReward || 50)
            : Number(eventSnap.data().xp ?? defaultEventXp);

        const currentScanCount = eventSnap.data().scanCount || 0;
        const smartAttendance = SMART_SCORE_CONFIG.enabled && attendanceMode !== 'registration_validation'
            ? calculateSmartScore({
                baseXp,
                effortHours: 1,
                impactCount: currentScanCount + 1,
                streakCount: userSnap.data().streakCount || 0,
            })
            : { score: baseXp, multiplier: 1 };

        const streakCount = userSnap.data().streakCount || 0;
        const streakMultiplier = attendanceMode === 'registration_validation' ? 1 : calculateStreakMultiplier(streakCount);
        let xpReward = Math.round(smartAttendance.score * streakMultiplier);
        let bonusXP = 0;
        const streakPreview = computeStreakUpdate(userSnap.data() || {});
        if (attendanceMode !== 'registration_validation' && allowStreak && streakPreview.incrementedToday && streakPreview.streakCount % 3 === 0) {
            bonusXP = streakBonusAmount;
        }
        
        // ─── Check Burnout Status ──────────────────────────────
        const burnoutStatus = await checkBurnoutStatus(uid, userSnap.data() || {}, tx);
        let finalXpToAward = xpReward + bonusXP;
        let wellnessBadgeAwarded = false;
        
        if (burnoutStatus.lockoutActive) {
            finalXpToAward = 0;
        } else if (burnoutStatus.isBurnedOut) {
            wellnessBadgeAwarded = true;
        }

        const { updateData, awardedXP } = buildXPUpdate(
            tx,
            userRef,
            userSnap,
            finalXpToAward,
            maxDailyXP,
            'event_self_checkin',
            `Self check-in: ${eventSnap.data().title || 'Event'}`,
            uid
        );
        finalReward = awardedXP;

        tx.set(scanRef, {
            uid,
            eventId,
            scannedBy: uid,
            selfCheckIn: true,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            xpAwarded: awardedXP,
            streakMultiplierApplied: streakMultiplier > 1,
            burnoutLocked: burnoutStatus.lockoutActive && finalXpToAward === 0,
        });

        const userUpdateData = updateData || {};
        userUpdateData.eventsAttended = admin.firestore.FieldValue.increment(1);
        userUpdateData.attendedEventTitles = admin.firestore.FieldValue.arrayUnion(eventSnap.data().title || 'Event');

        if (burnoutStatus.isBurnedOut && !burnoutStatus.lockoutActive) {
            userUpdateData.lastBurnoutLockTime = admin.firestore.FieldValue.serverTimestamp();
            userUpdateData.burnoutCount = admin.firestore.FieldValue.increment(1);
        }

        if (wellnessBadgeAwarded) {
            userUpdateData.badges = admin.firestore.FieldValue.arrayUnion({
                id: 'wellness_guardian',
                name: 'Wellness Guardian',
                description: 'Maintained healthy activity levels',
                earnedAt: admin.firestore.FieldValue.serverTimestamp(),
                rarity: 'gold',
            });
        }

        tx.update(userRef, userUpdateData);

        tx.update(eventRef, {
            scanCount: admin.firestore.FieldValue.increment(1),
        });

        tx.set(db.collection('auditLogs').doc(), {
            type: 'student_self_checkin',
            eventId,
            actorUid: uid,
            actorName: request.auth?.token?.name || request.auth?.token?.email || uid,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
    });

    return {
        success: true,
        eventId,
        xpAwarded: finalReward,
        message: `Attendance marked successfully. +${finalReward} XP awarded.`,
    };
});

// ═══════════════════════════════════════════════════════════════
//  previewSmartScore — Dynamic score preview by effort/impact/streak
// ═══════════════════════════════════════════════════════════════
exports.previewSmartScore = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['admin', 'core_member', 'contributor'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Unauthorized.');
    }

    const { baseXp, effortHours, impactCount, targetUid } = request.data || {};
    if (typeof baseXp !== 'number') {
        throw new HttpsError('invalid-argument', 'baseXp is required.');
    }

    let streakCount = 0;
    if (targetUid) {
        const userSnap = await db.collection('users').doc(targetUid).get();
        if (userSnap.exists) streakCount = userSnap.data().streakCount || 0;
    }

    const smart = calculateSmartScore({ baseXp, effortHours, impactCount, streakCount });
    const reason = describeSmartScore(smart);
    return { success: true, smartScore: smart.score, multiplier: smart.multiplier, factors: smart.factors, reason };
});

// ═══════════════════════════════════════════════════════════════
//  getMyMissions — Weekly mission progress
// ═══════════════════════════════════════════════════════════════
exports.getMyMissions = onCall(async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');

    const snapshot = await buildWeeklyMissionSnapshot(uid);
    return { success: true, ...snapshot };
});

// ═══════════════════════════════════════════════════════════════
//  claimMissionReward — Claim completed mission XP + badge
// ═══════════════════════════════════════════════════════════════
exports.claimMissionReward = onCall(async (request) => {
    const uid = request.auth?.uid;
    const { missionId } = request.data || {};

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    if (!missionId) throw new HttpsError('invalid-argument', 'missionId is required.');

    const missionSnapshot = await buildWeeklyMissionSnapshot(uid);
    const mission = missionSnapshot.missions.find((m) => m.id === missionId);
    if (!mission) throw new HttpsError('not-found', 'Mission not found.');
    if (!mission.completed) throw new HttpsError('failed-precondition', 'Mission not completed yet.');
    if (mission.claimed) throw new HttpsError('already-exists', 'Mission reward already claimed.');

    await db.runTransaction(async (tx) => {
        const userRef = db.collection('users').doc(uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) throw new HttpsError('not-found', 'User profile missing.');

        const settingsSnap = await tx.get(db.collection('settings').doc('gamification'));
        const maxDailyXP = settingsSnap.data()?.maxDailyXP ?? 200;

        const missionDocId = `${missionSnapshot.weekKey}_${mission.id}`;
        const missionRef = db.collection(`users/${uid}/missions`).doc(missionDocId);
        const missionClaimSnap = await tx.get(missionRef);
        if (missionClaimSnap.exists) throw new HttpsError('already-exists', 'Mission reward already claimed.');

        const { updateData, awardedXP } = buildXPUpdate(
            tx,
            userRef,
            userSnap,
            mission.rewardXp,
            maxDailyXP,
            'mission_reward',
            `Mission completed: ${mission.title}`,
            'system'
        );

        if (updateData) {
            tx.update(userRef, {
                ...updateData,
                pendingBadges: admin.firestore.FieldValue.arrayUnion(mission.badgeId),
            });
        } else {
            tx.update(userRef, {
                pendingBadges: admin.firestore.FieldValue.arrayUnion(mission.badgeId),
            });
        }

        tx.set(missionRef, {
            missionId: mission.id,
            title: mission.title,
            periodKey: missionSnapshot.weekKey,
            claimedAt: admin.firestore.FieldValue.serverTimestamp(),
            awardedXP,
            badgeId: mission.badgeId,
        });
    });

    return { success: true, message: 'Mission reward claimed successfully.' };
});

// ═══════════════════════════════════════════════════════════════
//  getRecruitmentCandidates — Data-driven candidate ranking
// ═══════════════════════════════════════════════════════════════
exports.getRecruitmentCandidates = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['admin', 'core_member'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Admins/Core Members only.');
    }

    const {
        topN = 30,
        minXP = 0,
        tier = 'All',
        department = 'All',
        domain = 'All',
        requiredSkill = 'All',
    } = request.data || {};

    const usersSnap = await db.collection('users').get();
    const users = usersSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));

    const approvedClaimsSnap = await db.collection('claims').where('status', '==', 'approved').get();
    const skillsByUser = new Map();
    approvedClaimsSnap.forEach((d) => {
        const c = d.data() || {};
        const uid = c.submittedBy;
        if (!uid) return;
        if (!skillsByUser.has(uid)) skillsByUser.set(uid, {});
        const bag = skillsByUser.get(uid);
        const key = String(c.type || 'other').toLowerCase();
        bag[key] = (bag[key] || 0) + 1;
    });

    const filtered = users
        .filter((u) => (u.role || 'student') === 'student')
        .filter((u) => Number(u.xp || 0) >= Number(minXP || 0))
        .filter((u) => tier === 'All' || (u.tier || 'Bronze') === tier)
        .filter((u) => department === 'All' || (u.department || '').toUpperCase() === String(department).toUpperCase())
        .filter((u) => domain === 'All' || (u.domain || '').toUpperCase() === String(domain).toUpperCase())
        .map((u) => {
            const skillsMap = skillsByUser.get(u.uid) || {};
            const approvedSkillClaims = Object.values(skillsMap).reduce((sum, v) => sum + Number(v || 0), 0);
            const { score, breakdown } = computeRecruitmentScore(u, approvedSkillClaims);

            const skillTags = Object.entries(skillsMap)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([k]) => k);

            return {
                uid: u.uid,
                name: u.name || u.displayName || 'Student',
                email: u.email || '',
                rollNumber: u.rollNumber || 'N/A',
                department: u.department || 'N/A',
                domain: u.domain || 'N/A',
                tier: u.tier || 'Bronze',
                xp: Number(u.xp || 0),
                approvedClaims: Number(u.approvedClaims || 0),
                eventsAttended: Number(u.eventsAttended || 0),
                streakCount: Number(u.streakCount || 0),
                approvedSkillClaims,
                skillTags,
                recruitmentScore: score,
                scoreBreakdown: breakdown,
            };
        })
        .filter((u) => requiredSkill === 'All' || u.skillTags.includes(String(requiredSkill).toLowerCase()))
        .sort((a, b) => b.recruitmentScore - a.recruitmentScore)
        .slice(0, Math.max(1, Math.min(200, Number(topN || 30))));

    return { success: true, candidates: filtered };
});

// ═══════════════════════════════════════════════════════════════
//  saveRecruitmentShortlist — Persist selected candidates
// ═══════════════════════════════════════════════════════════════
exports.saveRecruitmentShortlist = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['admin', 'core_member'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Admins/Core Members only.');
    }

    const { shortlistName, roleTarget, notes, candidates } = request.data || {};
    if (!shortlistName || !Array.isArray(candidates) || candidates.length === 0) {
        throw new HttpsError('invalid-argument', 'shortlistName and candidates are required.');
    }

    const cleanCandidates = candidates
        .filter((c) => c && c.uid)
        .map((c) => ({
            uid: c.uid,
            name: c.name || 'Student',
            rollNumber: c.rollNumber || 'N/A',
            domain: c.domain || 'N/A',
            score: Number(c.recruitmentScore || 0),
        }));

    const ref = await db.collection('recruitmentShortlists').add({
        shortlistName,
        roleTarget: roleTarget || 'General Recruitment',
        notes: notes || '',
        candidates: cleanCandidates,
        createdBy: request.auth.uid,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return { success: true, shortlistId: ref.id };
});

// ═══════════════════════════════════════════════════════════════
//  registerForEvent — Student triggers this
// ═══════════════════════════════════════════════════════════════
exports.registerForEvent = onCall(async (request) => {
    const { eventId, transactionId, paymentScreenshotUrl, paymentScreenshotText, coinsToUse, quotedAmount } = request.data;
    const uid = request.auth?.uid;
    let paymentReviewRequired = false;

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    if (!eventId) throw new HttpsError('invalid-argument', 'eventId required.');

    await db.runTransaction(async (tx) => {
        const eventRef = db.collection('events').doc(eventId);
        const eventSnap = await tx.get(eventRef);
        if (!eventSnap.exists) throw new HttpsError('not-found', 'Event not found.');
        const eventData = eventSnap.data();
        const attendanceMode = eventData.attendanceMode || 'registration_validation';

        if (eventData.registrationOpen !== true) {
            throw new HttpsError('failed-precondition', 'Registration is currently closed.');
        }

        if (attendanceMode === 'registration_validation') {
            const regRef = db.collection(`events/${eventId}/registrations`).doc(uid);
            const regSnap = await tx.get(regRef);
            if (regSnap.exists) throw new HttpsError('already-exists', 'You have already applied for this event.');

            tx.set(regRef, {
                uid,
                eventId,
                status: 'approved',
                transactionId: 'APPLICATION_ONLY',
                paymentScreenshotUrl: null,
                paymentScreenshotText: null,
                coinsUsed: 0,
                finalFeePaid: 0,
                discountMeta: {
                    baseFee: 0,
                    tier: 'N/A',
                    tierDiscountPct: 0,
                    tierDiscountAmount: 0,
                    xpCostApplied: 0,
                },
                paymentValidationStatus: 'valid',
                aiValidation: {
                    status: 'application_only',
                    txIdFormatValid: true,
                    screenshotProvided: false,
                    amountMatchedQuote: true,
                    txMatch: true,
                    amountMatch: true,
                    dateTimeCurrent: true,
                    extractedTextSample: '',
                    validatedAt: admin.firestore.FieldValue.serverTimestamp(),
                },
                personalQrData: `${eventId}:${uid}:${Date.now()}`,
                reviewedBy: 'system',
                reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
                approvedAt: admin.firestore.FieldValue.serverTimestamp(),
                registeredAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            return;
        }

        const userRef = db.collection('users').doc(uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) throw new HttpsError('not-found', 'User profile not found.');
        const userData = userSnap.data() || {};

        const currentCoins = userData.atcCoins ?? 0;

        const fee = eventData.registrationFee ?? 0;
        const tier = userData.tier || computeTier(userData.xp || 0);
        const tierRule = getTierDiscountRule(tier);
        const tierDiscountAmount = Math.floor(fee * (tierRule.discountPct / 100));

        let xpCostApplied = 0;
        if (tierRule.xpCost > 0) {
            if ((userData.xp || 0) < tierRule.xpCost) {
                throw new HttpsError('failed-precondition', 'Insufficient XP to unlock tier discount.');
            }

            const newXP = Math.max(0, (userData.xp || 0) - tierRule.xpCost);
            tx.update(userRef, {
                xp: newXP,
                tier: computeTier(newXP),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            tx.set(db.collection(`users/${uid}/xpLedger`).doc(), {
                source: 'tier_discount',
                description: `Tier discount unlock for ${eventData.title || 'event registration'}`,
                amount: -tierRule.xpCost,
                timestamp: admin.firestore.FieldValue.serverTimestamp(),
                approvedBy: 'system',
            });

            xpCostApplied = tierRule.xpCost;
        }

        let appliedCoins = 0;
        let finalFee = Math.max(0, fee - tierDiscountAmount);

        if (coinsToUse > 0) {
            const maxPct = eventData.maxCoinsDiscount ?? 0;
            const maxAllowedDiscount = Math.floor(fee * (maxPct / 100));

            if (coinsToUse > maxAllowedDiscount) {
                throw new HttpsError('invalid-argument', `Maximum discount is ${maxAllowedDiscount} coins.`);
            }
            if (coinsToUse > currentCoins) {
                throw new HttpsError('failed-precondition', 'Insufficient ATC Coins balance.');
            }
            appliedCoins = coinsToUse;
            finalFee = Math.max(0, finalFee - appliedCoins);

            // Track coinsSpent
            tx.update(userRef, {
                atcCoins: admin.firestore.FieldValue.increment(-appliedCoins),
                coinsSpent: admin.firestore.FieldValue.increment(appliedCoins)
            });
            tx.set(db.collection(`users/${uid}/coinLedger`).doc(), {
                eventId,
                action: 'event_registration_discount',
                coinsSpent: appliedCoins,
                originalFee: fee,
                discountApplied: appliedCoins,
                timestamp: admin.firestore.FieldValue.serverTimestamp()
            });
        }

        const regRef = db.collection(`events/${eventId}/registrations`).doc(uid);
        const regSnap = await tx.get(regRef);
        if (regSnap.exists) throw new HttpsError('already-exists', 'You have already registered.');

        if (typeof quotedAmount === 'number' && Number(quotedAmount) !== Number(finalFee)) {
            throw new HttpsError('failed-precondition', 'Quoted amount mismatch. Refresh event quote and try again.');
        }

        const normalizedTxnId = (transactionId || '').trim().toUpperCase();
        const txIdFormatValid = normalizedTxnId === '' || /^[A-Z0-9_-]{6,40}$/.test(normalizedTxnId);
        if (finalFee > 0 && !txIdFormatValid) {
            throw new HttpsError('invalid-argument', 'Transaction ID format is invalid.');
        }

        if (finalFee > 0 && !paymentScreenshotUrl) {
            throw new HttpsError('invalid-argument', 'Payment screenshot URL is required for paid events.');
        }

        let aiValidationResult = {
            passed: finalFee === 0,
            checks: {
                txMatch: finalFee === 0,
                amountMatch: finalFee === 0,
                dateTimeCurrent: finalFee === 0,
            },
            extractedText: '',
            paymentTimestamp: null,
            validatedAt: Date.now(),
        };

        if (finalFee > 0) {
            aiValidationResult = await validatePaymentProofInternal({
                transactionId: normalizedTxnId,
                expectedAmount: finalFee,
                screenshotUrl: paymentScreenshotUrl,
                screenshotText: paymentScreenshotText,
            });

            const paymentRef = db.collection('paymentTransactions').doc(normalizedTxnId);
            const paymentSnap = await tx.get(paymentRef);
            if (paymentSnap.exists) {
                throw new HttpsError('already-exists', 'Transaction ID already submitted by another registration.');
            }

            tx.set(paymentRef, {
                eventId,
                uid,
                transactionId: normalizedTxnId,
                amount: finalFee,
                status: aiValidationResult.passed ? 'approved' : 'manual_review',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                validatedBy: aiValidationResult.passed ? 'ai_module' : 'ai_flagged',
                validationChecks: aiValidationResult.checks,
                validatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        }

        const autoApproved = finalFee === 0 || aiValidationResult.passed;
        paymentReviewRequired = !autoApproved;
        const qrHash = autoApproved ? `${eventId}:${uid}:${Date.now()}` : null;
        const aiCheck = {
            status: finalFee === 0 ? 'auto_valid' : (aiValidationResult.passed ? 'valid' : 'flagged_manual_review'),
            txIdFormatValid,
            screenshotProvided: !!paymentScreenshotUrl || !!paymentScreenshotText,
            amountMatchedQuote: typeof quotedAmount === 'number' ? Number(quotedAmount) === Number(finalFee) : true,
            txMatch: aiValidationResult.checks.txMatch,
            amountMatch: aiValidationResult.checks.amountMatch,
            dateTimeCurrent: aiValidationResult.checks.dateTimeCurrent,
            extractedTextSample: aiValidationResult.extractedText ? String(aiValidationResult.extractedText).slice(0, 1500) : '',
            validatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        tx.set(regRef, {
            uid,
            eventId,
            status: autoApproved ? 'approved' : 'pending',
            transactionId: normalizedTxnId || (finalFee === 0 ? 'FREE_EVENT' : null),
            paymentScreenshotUrl: paymentScreenshotUrl || null,
            paymentScreenshotText: paymentScreenshotText || null,
            coinsUsed: appliedCoins,
            finalFeePaid: finalFee,
            discountMeta: {
                baseFee: fee,
                tier,
                tierDiscountPct: tierRule.discountPct,
                tierDiscountAmount,
                xpCostApplied,
            },
            paymentValidationStatus: autoApproved ? 'valid' : 'manual_review',
            aiValidation: aiCheck,
            personalQrData: qrHash,
            reviewedBy: autoApproved ? (finalFee > 0 ? 'ai-validation' : 'system') : null,
            reviewedAt: autoApproved ? admin.firestore.FieldValue.serverTimestamp() : null,
            approvedAt: autoApproved ? admin.firestore.FieldValue.serverTimestamp() : null,
            registeredAt: admin.firestore.FieldValue.serverTimestamp()
        });
    });

    return {
        success: true,
        message: paymentReviewRequired ? 'Application submitted. Awaiting validation.' : 'Application registered successfully!',
        paymentReviewRequired,
    };
});

// ═══════════════════════════════════════════════════════════════
//  reviewRegistration — Admin/Core triggers this
// ═══════════════════════════════════════════════════════════════
exports.reviewRegistration = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['admin', 'core_member'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Admins or Core Members only.');
    }

    const { eventId, targetUid, action, reason } = request.data;
    if (!eventId || !targetUid || !['approved', 'rejected'].includes(action)) {
        throw new HttpsError('invalid-argument', 'Valid inputs required.');
    }

    const regRef = db.collection(`events/${eventId}/registrations`).doc(targetUid);
    const regSnap = await regRef.get();

    if (!regSnap.exists) throw new HttpsError('not-found', 'Registration not found.');
    if (regSnap.data().status !== 'pending') throw new HttpsError('failed-precondition', 'Registration is not pending.');

    const regData = regSnap.data() || {};

    const updatePayload = {
        status: action,
        reviewedBy: request.auth.uid,
        reviewedByName: request.auth?.token?.name || request.auth?.token?.email || request.auth.uid,
        reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
        approvedAt: action === 'approved' ? admin.firestore.FieldValue.serverTimestamp() : null,
        rejectionReason: action === 'rejected' ? (reason || 'Invalid transaction') : null,
        paymentValidationStatus: action === 'approved' ? 'valid' : 'rejected',
        'aiValidation.status': action === 'approved' ? 'valid' : 'rejected',
        'aiValidation.validatedAt': admin.firestore.FieldValue.serverTimestamp(),
    };

    if (action === 'approved' && !regData.personalQrData) {
        updatePayload.personalQrData = `${eventId}:${targetUid}:${Date.now()}`;
    }

    await regRef.update(updatePayload);

    if (regData.transactionId && regData.transactionId !== 'FREE_EVENT') {
        await db.collection('paymentTransactions').doc(String(regData.transactionId).toUpperCase()).set({
            status: action === 'approved' ? 'approved' : 'rejected',
            reviewedBy: request.auth.uid,
            reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
            reviewReason: action === 'rejected' ? (reason || 'Invalid transaction') : null,
            eventId,
            uid: targetUid,
        }, { merge: true });
    }

    return { success: true, message: `Registration ${action}` };
});

// ═══════════════════════════════════════════════════════════════
//  reviewFlaggedPayment — Admin AI-flagged screenshot review
// ═══════════════════════════════════════════════════════════════
exports.reviewFlaggedPayment = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['admin', 'core_member'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Admins/Core Members only.');
    }

    const { eventId, targetUid, action, reason } = request.data || {};
    if (!eventId || !targetUid || !['approve', 'reject'].includes(action)) {
        throw new HttpsError('invalid-argument', 'eventId, targetUid and action are required.');
    }

    const regRef = db.collection(`events/${eventId}/registrations`).doc(targetUid);
    const regSnap = await regRef.get();
    if (!regSnap.exists) throw new HttpsError('not-found', 'Registration not found.');
    const regData = regSnap.data() || {};

    if ((regData.finalFeePaid || 0) <= 0) {
        throw new HttpsError('failed-precondition', 'No paid transaction to review for this registration.');
    }
    if (!regData.transactionId || regData.transactionId === 'FREE_EVENT') {
        throw new HttpsError('failed-precondition', 'Transaction ID missing for this registration.');
    }

    const reviewerName = request.auth?.token?.name || request.auth?.token?.email || request.auth.uid;

    if (action === 'approve') {
        const validation = await validatePaymentProofInternal({
            transactionId: regData.transactionId,
            expectedAmount: Number(regData.finalFeePaid || 0),
            screenshotUrl: regData.paymentScreenshotUrl,
            screenshotText: regData.paymentScreenshotText,
        });

        if (!validation.passed) {
            throw new HttpsError('failed-precondition', 'AI checks are still failing. Use reject or update screenshot evidence.');
        }

        await regRef.set({
            status: 'approved',
            paymentValidationStatus: 'valid',
            personalQrData: regData.personalQrData || `${eventId}:${targetUid}:${Date.now()}`,
            reviewedBy: request.auth.uid,
            reviewedByName: reviewerName,
            reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
            approvedAt: admin.firestore.FieldValue.serverTimestamp(),
            'aiValidation.status': 'valid',
            'aiValidation.validatedAt': admin.firestore.FieldValue.serverTimestamp(),
            'aiValidation.txMatch': validation.checks.txMatch,
            'aiValidation.amountMatch': validation.checks.amountMatch,
            'aiValidation.dateTimeCurrent': validation.checks.dateTimeCurrent,
        }, { merge: true });

        await db.collection('paymentTransactions').doc(String(regData.transactionId).toUpperCase()).set({
            status: 'approved',
            reviewedBy: request.auth.uid,
            reviewedByName: reviewerName,
            reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
            validationChecks: validation.checks,
        }, { merge: true });

        await db.collection('auditLogs').add({
            type: 'payment_validation_approved',
            eventId,
            targetUid,
            transactionId: String(regData.transactionId).toUpperCase(),
            actorUid: request.auth.uid,
            actorName: reviewerName,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            reason: reason || 'Approved after manual review',
        });

        return { success: true, releasedQr: true, message: 'Payment approved and attendance QR released.' };
    }

    await regRef.set({
        status: 'rejected',
        paymentValidationStatus: 'rejected',
        rejectionReason: reason || 'Payment evidence mismatch',
        reviewedBy: request.auth.uid,
        reviewedByName: reviewerName,
        reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
        'aiValidation.status': 'rejected',
        'aiValidation.validatedAt': admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });

    await db.collection('paymentTransactions').doc(String(regData.transactionId).toUpperCase()).set({
        status: 'rejected',
        reviewedBy: request.auth.uid,
        reviewedByName: reviewerName,
        reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
        reviewReason: reason || 'Payment evidence mismatch',
    }, { merge: true });

    await db.collection('auditLogs').add({
        type: 'payment_validation_rejected',
        eventId,
        targetUid,
        transactionId: String(regData.transactionId).toUpperCase(),
        actorUid: request.auth.uid,
        actorName: reviewerName,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        reason: reason || 'Payment evidence mismatch',
    });

    return { success: true, releasedQr: false, message: 'Payment rejected.' };
});

// ═══════════════════════════════════════════════════════════════
//  getRotatingAttendanceToken — Student rotating QR token
// ═══════════════════════════════════════════════════════════════
exports.getRotatingAttendanceToken = onCall(async (request) => {
    const uid = request.auth?.uid;
    const { eventId } = request.data || {};

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');
    if (!eventId) throw new HttpsError('invalid-argument', 'eventId required.');

    const regSnap = await db.collection(`events/${eventId}/registrations`).doc(uid).get();
    if (!regSnap.exists || regSnap.data().status !== 'approved') {
        throw new HttpsError('failed-precondition', 'Registration not approved yet.');
    }
    const regData = regSnap.data() || {};
    if ((regData.finalFeePaid || 0) > 0 && regData.paymentValidationStatus !== 'valid') {
        throw new HttpsError('failed-precondition', 'Payment is not validated yet.');
    }

    const userSnap = await db.collection('users').doc(uid).get();
    if (!userSnap.exists) throw new HttpsError('not-found', 'Student profile missing.');
    const rollNumber = normalizeRollNumber(userSnap.data()?.rollNumber || userSnap.data()?.rollNo);
    if (!rollNumber) throw new HttpsError('failed-precondition', 'Roll number missing in profile.');

    const slot = Math.floor(Date.now() / ATTENDANCE_TOKEN_WINDOW_MS);
    const token = buildAttendanceToken(eventId, rollNumber, slot);
    const expiresAt = (slot + 1) * ATTENDANCE_TOKEN_WINDOW_MS;

    return {
        success: true,
        eventId,
        token,
        issuedAt: Date.now(),
        expiresAt,
    };
});

// ═══════════════════════════════════════════════════════════════
//  previewAttendanceScan — Admin/contributor pre-check before allow entry
// ═══════════════════════════════════════════════════════════════
exports.previewAttendanceScan = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['contributor', 'core_member', 'admin'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Only contributors can scan attendance.');
    }

    const { qrData } = request.data || {};
    if (!qrData) throw new HttpsError('invalid-argument', 'qrData is required.');

    let eventId = null;
    let studentUid = null;
    let studentRoll = null;

    const parsedToken = parseAttendanceToken(qrData);
    if (parsedToken) {
        if (!verifyAttendanceToken(parsedToken)) {
            throw new HttpsError('failed-precondition', 'Rotating QR token expired or invalid.');
        }
        eventId = parsedToken.eventId;
        studentRoll = parsedToken.rollNumber;
        studentUid = await resolveStudentUidFromRoll(studentRoll);
        if (!studentUid) {
            throw new HttpsError('not-found', `No student profile found for roll number ${studentRoll}.`);
        }
    } else {
        const legacyParts = String(qrData).split(':');
        if (legacyParts.length < 2) throw new HttpsError('invalid-argument', 'Invalid QR format.');
        eventId = legacyParts[0];
        studentUid = legacyParts[1];
    }

    const [eventSnap, regSnap, userSnap, scanSnap] = await Promise.all([
        db.collection('events').doc(eventId).get(),
        db.collection(`events/${eventId}/registrations`).doc(studentUid).get(),
        db.collection('users').doc(studentUid).get(),
        db.collection(`events/${eventId}/scans`).doc(studentUid).get(),
    ]);

    if (!eventSnap.exists) throw new HttpsError('not-found', 'Event not found.');
    if (!regSnap.exists) throw new HttpsError('not-found', 'Registration not found.');
    if (!userSnap.exists) throw new HttpsError('not-found', 'Student profile not found.');

    const eventData = eventSnap.data() || {};
    const regData = regSnap.data() || {};
    const userData = userSnap.data() || {};

    if (eventData.attendanceQRActive !== true) {
        throw new HttpsError('failed-precondition', 'Attendance scanning is not active for this event.');
    }
    if (regData.status !== 'approved') {
        throw new HttpsError('failed-precondition', 'Student registration is not approved.');
    }

    if (!parsedToken && regData.personalQrData !== qrData) {
        throw new HttpsError('failed-precondition', 'Legacy QR token does not match this registration.');
    }

    return {
        success: true,
        event: {
            id: eventId,
            title: eventData.title || 'Event',
        },
        student: {
            uid: studentUid,
            name: userData.name || userData.displayName || 'Student',
            rollNumber: userData.rollNumber || 'N/A',
            photo: userData.profilePhoto || null,
        },
        paymentValid: (regData.finalFeePaid || 0) === 0 || regData.paymentValidationStatus === 'valid',
        alreadyPresent: scanSnap.exists,
        canAllowEntry: !scanSnap.exists && ((regData.finalFeePaid || 0) === 0 || regData.paymentValidationStatus === 'valid'),
    };
});

// ═══════════════════════════════════════════════════════════════
//  markAttendanceScan — Contributor/Core triggers this via QR scan
// ═══════════════════════════════════════════════════════════════
exports.markAttendanceScan = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['contributor', 'core_member', 'admin'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Only contributors can mark attendance.');
    }

    const { qrData, latitude, longitude } = request.data;
    if (!qrData) throw new HttpsError('invalid-argument', 'qrData is required.');

    const parsedToken = parseAttendanceToken(qrData);
    let eventId = null;
    let studentUid = null;
    let studentRoll = null;

    if (parsedToken) {
        if (!verifyAttendanceToken(parsedToken)) {
            throw new HttpsError('failed-precondition', 'Rotating QR token expired or invalid.');
        }
        eventId = parsedToken.eventId;
        studentRoll = parsedToken.rollNumber;
        studentUid = await resolveStudentUidFromRoll(studentRoll);
        if (!studentUid) {
            throw new HttpsError('not-found', `No student profile found for roll number ${studentRoll}.`);
        }
    } else {
        const parts = qrData.split(':');
        if (parts.length < 2) throw new HttpsError('invalid-argument', 'Invalid QR format.');
        eventId = parts[0];
        studentUid = parts[1];
    }

    let finalReward = 0;

    const [eventPreSnap, settingsPreSnap] = await Promise.all([
        db.collection('events').doc(eventId).get(),
        db.collection('settings').doc('gamification').get(),
    ]);
    if (!eventPreSnap.exists) throw new HttpsError('not-found', 'Event not found.');

    await enforceGeofenceWithAudit({
        eventId,
        attemptedBy: request.auth.uid,
        actorRole: callerRole,
        latitude,
        longitude,
        eventData: eventPreSnap.data() || {},
        settings: settingsPreSnap.data() || {},
        source: 'contributor_scan',
    });

    await db.runTransaction(async (tx) => {
        const settingsSnap = await tx.get(db.collection('settings').doc('gamification'));
        const settings = settingsSnap.data() || {};
        const maxDailyXP = settings.maxDailyXP ?? 200;
        const allowStreak = settings.allowStreakBonus ?? true;
        const streakBonusAmount = settings.streak_bonus ?? 30;
        const defaultEventXp = settings.event_participation ?? 50;

        const eventSnap = await tx.get(db.collection('events').doc(eventId));
        if (!eventSnap.exists) throw new HttpsError('not-found', 'Event not found.');
        if (eventSnap.data().attendanceQRActive !== true) {
            throw new HttpsError('failed-precondition', 'Attendance scanning is not active.');
        }

        ensureGeofence({
            latitude,
            longitude,
            eventData: eventSnap.data() || {},
            settings,
        });

        const regSnap = await tx.get(db.collection(`events/${eventId}/registrations`).doc(studentUid));
        if (!regSnap.exists || regSnap.data().status !== 'approved') {
            throw new HttpsError('failed-precondition', 'Student is not formally approved for this event.');
        }

        if ((regSnap.data().finalFeePaid || 0) > 0 && regSnap.data().paymentValidationStatus !== 'valid') {
            throw new HttpsError('failed-precondition', 'Payment not validated for this registration.');
        }

        if (!parsedToken && regSnap.data().personalQrData !== qrData) {
            throw new HttpsError('failed-precondition', 'Invalid QR token presented.');
        }

        // ─ New: Check QR Token Expiration ─
        const approvedTime = regSnap.data().approvedAt?.toMillis?.() || regSnap.data().approvedAt || regSnap.data().reviewedAt?.toMillis?.() || regSnap.data().reviewedAt;
        if (approvedTime) {
            const now = Date.now();
            const QR_EXPIRATION_MS = 24 * 60 * 60 * 1000; // 24 hours
            if (now - approvedTime > QR_EXPIRATION_MS) {
                throw new HttpsError('failed-precondition', 'QR token has expired. Please contact admin for renewal.');
            }
        }

        const scanRef = db.collection(`events/${eventId}/scans`).doc(studentUid);
        const scanSnap = await tx.get(scanRef);
        if (scanSnap.exists) throw new HttpsError('already-exists', 'Student already marked present.');

        const userRef = db.collection('users').doc(studentUid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) throw new HttpsError('not-found', 'Student profile missing.');

        const attendanceMode = eventSnap.data().attendanceMode || 'registration_validation';
        const configuredReward = Number(eventSnap.data().attendanceRewardXp ?? eventSnap.data().xp ?? defaultEventXp);

        const baseXp = attendanceMode === 'registration_validation'
            ? Math.max(0, configuredReward || 50)
            : Number(eventSnap.data().xp ?? defaultEventXp);

        const currentScanCount = eventSnap.data().scanCount || 0;
        const smartAttendance = SMART_SCORE_CONFIG.enabled && attendanceMode !== 'registration_validation'
            ? calculateSmartScore({
                baseXp,
                effortHours: 1,
                impactCount: currentScanCount + 1,
                streakCount: userSnap.data().streakCount || 0,
            })
            : { score: baseXp, multiplier: 1 };

        const streakCount = userSnap.data().streakCount || 0;
        const streakMultiplier = attendanceMode === 'registration_validation' ? 1 : calculateStreakMultiplier(streakCount);
        let xpReward = Math.round(smartAttendance.score * streakMultiplier);
        let bonusXP = 0;
        const streakPreview = computeStreakUpdate(userSnap.data() || {});
        if (attendanceMode !== 'registration_validation' && allowStreak && streakPreview.incrementedToday && streakPreview.streakCount % 3 === 0) bonusXP = streakBonusAmount;

        const burnoutStatus = await checkBurnoutStatus(studentUid, userSnap.data() || {}, tx);
        let finalXpToAward = xpReward + bonusXP;
        let wellnessBadgeAwarded = false;
        if (burnoutStatus.lockoutActive) {
            finalXpToAward = 0;
        } else if (burnoutStatus.isBurnedOut) {
            wellnessBadgeAwarded = true;
        }

        const { updateData, awardedXP } = buildXPUpdate(tx, userRef, userSnap, finalXpToAward, maxDailyXP, 'event_scan', `Attended: ${eventSnap.data().title || 'Event'}`, request.auth.uid);
        finalReward = awardedXP;

        tx.set(scanRef, {
            uid: studentUid,
            eventId,
            scannedBy: request.auth.uid,
            streakMultiplierApplied: streakMultiplier > 1,
            burnoutLocked: burnoutStatus.lockoutActive && finalXpToAward === 0,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            xpAwarded: awardedXP,
        });

        const userUpdateData = updateData || {};
        userUpdateData.eventsAttended = admin.firestore.FieldValue.increment(1);
        userUpdateData.attendedEventTitles = admin.firestore.FieldValue.arrayUnion(eventSnap.data().title || 'Event');
        
        // Apply burnout lock if needed
        if (burnoutStatus.isBurnedOut && !burnoutStatus.lockoutActive) {
            userUpdateData.lastBurnoutLockTime = admin.firestore.FieldValue.serverTimestamp();
            userUpdateData.burnoutCount = admin.firestore.FieldValue.increment(1);
        }
        
        // Award Wellness badge if applicable
        if (wellnessBadgeAwarded) {
            userUpdateData.badges = admin.firestore.FieldValue.arrayUnion({
                id: 'wellness_guardian',
                name: 'Wellness Guardian',
                description: 'Maintained healthy activity levels',
                earnedAt: admin.firestore.FieldValue.serverTimestamp(),
                rarity: 'gold',
            });
        }
        
        tx.update(userRef, userUpdateData);

        tx.update(db.collection('events').doc(eventId), { scanCount: admin.firestore.FieldValue.increment(1) });
    });

    return { success: true, message: `Access GRANTED. +${finalReward} XP awarded.`, xpAwarded: finalReward };
});

// ═══════════════════════════════════════════════════════════════
//  getLeaderboardSnapshot — Today/Weekly/All-time podium feed
// ═══════════════════════════════════════════════════════════════
exports.getLeaderboardSnapshot = onCall(async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated.');

    const { department = 'All', range = 'all_time', topN = 10 } = request.data || {};
    const normalizedDept = String(department || 'All').toUpperCase();
    const safeTopN = Math.max(3, Math.min(50, Number(topN || 10)));

    if (range === 'all_time') {
        const usersSnap = await db.collection('users').orderBy('xp', 'desc').limit(300).get();
        const rows = usersSnap.docs
            .map((d) => ({ uid: d.id, ...(d.data() || {}) }))
            .filter((u) => (u.role || 'student') === 'student')
            .filter((u) => normalizedDept === 'ALL' || String(u.department || '').toUpperCase() === normalizedDept)
            .slice(0, safeTopN)
            .map((u, idx) => ({
                uid: u.uid,
                rank: idx + 1,
                name: u.displayName || u.name || 'ALIET Student',
                department: u.department || 'N/A',
                rollNumber: u.rollNumber || 'N/A',
                photoURL: u.photoURL || u.profilePhoto || null,
                tier: u.tier || computeTier(Number(u.xp || 0)),
                xp: Number(u.xp || 0),
                totalXp: Number(u.xp || 0),
            }));

        return { success: true, range: 'all_time', department: normalizedDept, students: rows };
    }

    const start = new Date();
    if (range === 'today') {
        start.setHours(0, 0, 0, 0);
    } else if (range === 'weekly') {
        const day = start.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        start.setDate(start.getDate() + diff);
        start.setHours(0, 0, 0, 0);
    } else {
        throw new HttpsError('invalid-argument', 'range must be one of: today, weekly, all_time');
    }

    const startTs = admin.firestore.Timestamp.fromDate(start);
    const ledgerSnap = await db.collectionGroup('xpLedger').where('timestamp', '>=', startTs).get();

    const scoreByUid = new Map();
    ledgerSnap.forEach((docSnap) => {
        const data = docSnap.data() || {};
        const pathParts = docSnap.ref.path.split('/');
        const userId = pathParts[1];
        if (!userId) return;
        const current = scoreByUid.get(userId) || 0;
        scoreByUid.set(userId, current + Number(data.amount || 0));
    });

    if (!scoreByUid.size) {
        return { success: true, range, department: normalizedDept, students: [] };
    }

    const userRefs = Array.from(scoreByUid.keys()).map((id) => db.collection('users').doc(id));
    const userSnaps = await db.getAll(...userRefs);

    const rows = userSnaps
        .filter((s) => s.exists)
        .map((s) => ({ uid: s.id, ...(s.data() || {}) }))
        .filter((u) => (u.role || 'student') === 'student')
        .filter((u) => normalizedDept === 'ALL' || String(u.department || '').toUpperCase() === normalizedDept)
        .map((u) => ({
            uid: u.uid,
            name: u.displayName || u.name || 'ALIET Student',
            department: u.department || 'N/A',
            rollNumber: u.rollNumber || 'N/A',
            photoURL: u.photoURL || u.profilePhoto || null,
            tier: u.tier || computeTier(Number(u.xp || 0)),
            xp: Number(scoreByUid.get(u.uid) || 0),
            totalXp: Number(u.xp || 0),
        }))
        .sort((a, b) => {
            const byPeriod = b.xp - a.xp;
            if (byPeriod !== 0) return byPeriod;
            const byLifetime = b.totalXp - a.totalXp;
            if (byLifetime !== 0) return byLifetime;
            return a.name.localeCompare(b.name);
        })
        .slice(0, safeTopN)
        .map((u, idx) => ({ ...u, rank: idx + 1 }));

    return { success: true, range, department: normalizedDept, students: rows };
});

// ═══════════════════════════════════════════════════════════════
//  reviewClaim — Admin/Contributor triggers this
// ═══════════════════════════════════════════════════════════════
exports.reviewClaim = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['admin', 'core_member', 'contributor'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Unauthorized.');
    }

    const { claimId, action, reason, xpAmount } = request.data;
    if (!claimId || !['approved', 'rejected'].includes(action)) {
        throw new HttpsError('invalid-argument', 'Valid claimId and action required.');
    }

    const reviewerUid = request.auth.uid;
    const reviewerName = request.auth?.token?.name || request.auth?.token?.email || reviewerUid;
    const nowMs = Date.now();
    const biasStart = admin.firestore.Timestamp.fromMillis(nowMs - ANTICHEAT.reviewerBiasWindowMs);
    const reciprocalStart = admin.firestore.Timestamp.fromMillis(nowMs - ANTICHEAT.reciprocalWindowMs);

    await db.runTransaction(async (tx) => {
        const claimRef = db.collection('claims').doc(claimId);
        const claimSnap = await tx.get(claimRef);

        if (!claimSnap.exists) throw new HttpsError('not-found', 'Claim not found.');
        if (claimSnap.data().status === 'approved') throw new HttpsError('failed-precondition', 'Already approved.');

        const targetUid = claimSnap.data().submittedBy;
        if (targetUid === reviewerUid) {
            throw new HttpsError('permission-denied', 'Self-review is not allowed.');
        }

        const reviewerBiasSnap = await tx.get(
            db.collection('claims')
                .where('submittedBy', '==', targetUid)
                .where('reviewedBy', '==', reviewerUid)
                .where('status', '==', 'approved')
                .where('reviewedAt', '>=', biasStart)
        );

        const reciprocalSnap = await tx.get(
            db.collection('claims')
                .where('submittedBy', '==', reviewerUid)
                .where('reviewedBy', '==', targetUid)
                .where('status', '==', 'approved')
                .where('reviewedAt', '>=', reciprocalStart)
        );

        const reviewSignals = [];
        if (reviewerBiasSnap.size >= ANTICHEAT.reviewerBiasThreshold) {
            reviewSignals.push(signal('reviewer_bias_pairing', 50, {
                approvals: reviewerBiasSnap.size,
                threshold: ANTICHEAT.reviewerBiasThreshold,
            }));
        }
        if (reciprocalSnap.size > 0) {
            reviewSignals.push(signal('reciprocal_validation_loop', 65, {
                reciprocalApprovals: reciprocalSnap.size,
            }));
        }

        const reviewRisk = buildRiskResult(reviewSignals);
        const existingAntiCheat = claimSnap.data().antiCheat || null;
        const existingScore = existingAntiCheat?.score || 0;
        const finalScore = Math.max(existingScore, reviewRisk.score);
        const mergedRisk = {
            score: finalScore,
            level: classifyRisk(finalScore),
            reasons: Array.from(new Set([...(existingAntiCheat?.reasons || []), ...reviewRisk.reasons])),
            details: [...(existingAntiCheat?.details || []), ...reviewRisk.details],
            evaluatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        if (action === 'approved' && mergedRisk.level === 'high' && callerRole !== 'admin') {
            throw new HttpsError('permission-denied', 'High-risk claim requires admin approval.');
        }

        if (action === 'approved') {
            const settingsSnap = await tx.get(db.collection('settings').doc('gamification'));
            const maxDailyXP = settingsSnap.data()?.maxDailyXP ?? 200;
            const baseXp = typeof xpAmount === 'number' ? xpAmount : 100;

            const userRef = db.collection('users').doc(targetUid);
            const userSnap = await tx.get(userRef);

            const claimData = claimSnap.data() || {};
            const effortHours = Number(claimData.effortHours || 1);
            const impactCount = Number(claimData.impactCount || 1);
            const streakCount = Number(userSnap.data()?.streakCount || 0);

            const smart = SMART_SCORE_CONFIG.enabled
                ? calculateSmartScore({ baseXp, effortHours, impactCount, streakCount })
                : { score: baseXp, multiplier: 1, factors: { effortHours, impactCount, streakCount } };

            // ─── Apply Streak Multiplier ───────────────────────────
            const streakMultiplier = calculateStreakMultiplier(streakCount);
            let finalXpScore = Math.round(smart.score * streakMultiplier);
            
            // ─── Check Burnout Status ──────────────────────────────
            const burnoutStatus = await checkBurnoutStatus(targetUid, userSnap.data() || {}, tx);
            let xpToAward = finalXpScore;
            let wellnessBadgeAwarded = false;
            
            if (burnoutStatus.lockoutActive) {
                // Student is locked out from earning XP
                xpToAward = 0;
            } else if (burnoutStatus.isBurnedOut) {
                // First time reaching burnout threshold - lock them out and award Wellness badge
                xpToAward = finalXpScore; // They get this XP but then locked
                wellnessBadgeAwarded = true;
            }

            const { updateData, awardedXP } = buildXPUpdate(tx, userRef, userSnap, xpToAward, maxDailyXP, 'claim', `Approved: ${claimSnap.data().title}`, request.auth.uid);

            const userUpdateData = updateData || {};
            if (!updateData) userUpdateData.approvedClaims = admin.firestore.FieldValue.increment(1);
            else userUpdateData.approvedClaims = admin.firestore.FieldValue.increment(1);
            
            // Apply burnout lock if needed
            if (burnoutStatus.isBurnedOut && !burnoutStatus.lockoutActive) {
                userUpdateData.lastBurnoutLockTime = admin.firestore.FieldValue.serverTimestamp();
                userUpdateData.burnoutCount = admin.firestore.FieldValue.increment(1);
            }
            
            // Award Wellness badge if applicable
            if (wellnessBadgeAwarded) {
                userUpdateData.badges = admin.firestore.FieldValue.arrayUnion({
                    id: 'wellness_guardian',
                    name: 'Wellness Guardian',
                    description: 'Maintained healthy activity levels',
                    earnedAt: admin.firestore.FieldValue.serverTimestamp(),
                    rarity: 'gold',
                });
            }
            
            tx.update(userRef, userUpdateData);

            tx.update(claimRef, {
                status: 'approved',
                xpAwarded: awardedXP,
                baseXp,
                streakMultiplier: streakMultiplier,
                streakMultiplierApplied: xpToAward > 0 && streakMultiplier > 1,
                burnoutLocked: burnoutStatus.lockoutActive && xpToAward === 0,
                reviewedBy: reviewerUid,
                reviewedByName: reviewerName,
                reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
                reviewNote: reason || 'Great work!',
                disputed: false,
                smartScoreMeta: {
                    enabled: SMART_SCORE_CONFIG.enabled,
                    smartScore: smart.score,
                    multiplier: smart.multiplier,
                    factors: smart.factors,
                    reason: describeSmartScore(smart),
                },
                antiCheat: mergedRisk,
                suspicious: mergedRisk.level !== 'low',
            });
        } else {
            if (!reason) throw new HttpsError('invalid-argument', 'Rejection reason is required.');
            tx.update(claimRef, {
                status: 'rejected',
                reviewedBy: reviewerUid,
                reviewedByName: reviewerName,
                reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
                reviewNote: reason,
                disputed: false,
                antiCheat: mergedRisk,
                suspicious: mergedRisk.level !== 'low',
            });

            tx.set(db.collection('auditLogs').doc(), {
                type: 'claim_rejected',
                claimId,
                submittedBy: targetUid,
                actorUid: reviewerUid,
                actorName: reviewerName,
                reason,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        }

        if (mergedRisk.level !== 'low') {
            tx.set(db.collection('securityFlags').doc(), {
                type: 'claim_review',
                entityId: claimId,
                submittedBy: targetUid,
                reviewedBy: reviewerUid,
                action,
                antiCheat: mergedRisk,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                status: 'open',
            });
        }
    });

    return { success: true, message: `Claim ${action}` };
});

// ═══════════════════════════════════════════════════════════════
//  antiCheatClaimDetector — Auto flag suspicious submissions
// ═══════════════════════════════════════════════════════════════
exports.antiCheatClaimDetector = onDocumentCreated('claims/{claimId}', async (event) => {
    const claimId = event.params.claimId;
    const claimData = event.data?.data() || {};
    const submittedBy = claimData.submittedBy;

    if (!submittedBy) return;

    const now = Date.now();
    const burstStart = admin.firestore.Timestamp.fromMillis(now - ANTICHEAT.submissionBurstWindowMs);

    const recentByUserSnap = await db.collection('claims')
        .where('submittedBy', '==', submittedBy)
        .where('submittedAt', '>=', burstStart)
        .get();

    const signals = [];
    if (recentByUserSnap.size >= ANTICHEAT.submissionBurstThreshold) {
        signals.push(signal('rapid_submissions', 45, {
            count: recentByUserSnap.size,
            threshold: ANTICHEAT.submissionBurstThreshold,
            windowMinutes: ANTICHEAT.submissionBurstWindowMs / 60000,
        }));
    }

    if (!claimData.proofURL) {
        signals.push(signal('missing_proof_url', 20));
    }

    const aiCheck = claimData.aiEvidenceCheck || null;
    if (aiCheck) {
        if (aiCheck.level === 'high') {
            signals.push(signal('ai_evidence_high_risk', 50, {
                aiScore: Number(aiCheck.score || 0),
                reasons: aiCheck.reasons || [],
            }));
        } else if (aiCheck.level === 'medium') {
            signals.push(signal('ai_evidence_medium_risk', 25, {
                aiScore: Number(aiCheck.score || 0),
            }));
        }

        if (aiCheck.domainMatch === false) {
            signals.push(signal('ai_domain_mismatch', 30));
        }
    }

    const antiCheat = buildRiskResult(signals);

    await db.collection('claims').doc(claimId).set({
        antiCheat,
        suspicious: antiCheat.level !== 'low',
    }, { merge: true });

    if (antiCheat.level !== 'low') {
        await db.collection('securityFlags').add({
            type: 'claim_submission',
            entityId: claimId,
            submittedBy,
            antiCheat,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            status: 'open',
        });
    }
});

// ═══════════════════════════════════════════════════════════════
//  reviewBlog — Admin/Core triggers this
// ═══════════════════════════════════════════════════════════════
exports.reviewBlog = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (!['admin', 'core_member'].includes(callerRole)) {
        throw new HttpsError('permission-denied', 'Admins/Core Members only.');
    }

    const { blogId, action, reason } = request.data;
    if (!blogId || !['approved', 'rejected'].includes(action)) {
        throw new HttpsError('invalid-argument', 'Valid blogId and action required.');
    }

    await db.runTransaction(async (tx) => {
        const blogRef = db.collection('blogs').doc(blogId);
        const blogSnap = await tx.get(blogRef);

        if (!blogSnap.exists) throw new HttpsError('not-found', 'Blog not found.');
        if (blogSnap.data().status === 'approved') throw new HttpsError('failed-precondition', 'Already approved.');

        const targetUid = blogSnap.data().authorUid;

        if (action === 'approved') {
            const settingsSnap = await tx.get(db.collection('settings').doc('gamification'));
            const maxDailyXP = settingsSnap.data()?.maxDailyXP ?? 200;
            const blogXp = settingsSnap.data()?.blog_post ?? 75;

            // Ensure no duplicate XP for the same blog by checking if it already got rewarded, but the status check covers it.
            const userRef = db.collection('users').doc(targetUid);
            const userSnap = await tx.get(userRef);

            const { updateData, awardedXP } = buildXPUpdate(tx, userRef, userSnap, blogXp, maxDailyXP, 'blog_post', `Published: ${blogSnap.data().title}`, request.auth.uid);

            if (updateData) {
                updateData.approvedBlogs = admin.firestore.FieldValue.increment(1);
                tx.update(userRef, updateData);
            } else {
                tx.update(userRef, { approvedBlogs: admin.firestore.FieldValue.increment(1) });
            }

            tx.update(blogRef, {
                status: 'approved',
                xpAwarded: awardedXP,
                reviewedBy: request.auth.uid,
                reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
                publishedAt: admin.firestore.FieldValue.serverTimestamp(),
                reviewNote: reason || 'Approved'
            });
        } else {
            if (!reason) throw new HttpsError('invalid-argument', 'Rejection reason is required.');
            tx.update(blogRef, {
                status: 'rejected',
                reviewedBy: request.auth.uid,
                reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
                reviewNote: reason
            });
        }
    });

    return { success: true, message: `Blog ${action}` };
});

// ═══════════════════════════════════════════════════════════════
//  spendCoins (Discount application for events)
// ═══════════════════════════════════════════════════════════════
exports.spendCoins = onCall(async (request) => {
    const { eventId, coinsToUse } = request.data;
    const uid = request.auth?.uid;

    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated');
    if (!eventId || typeof coinsToUse !== 'number' || coinsToUse <= 0) {
        throw new HttpsError('invalid-argument', 'Invalid request.');
    }

    let discountTotal = 0;

    await db.runTransaction(async (tx) => {
        const settingsSnap = await tx.get(db.collection('settings').doc('gamification'));
        const maxCoinPct = settingsSnap.data()?.maxCoinDiscountPct ?? 50;

        const eventSnap = await tx.get(db.collection('events').doc(eventId));
        if (!eventSnap.exists) throw new HttpsError('not-found', 'Event not found.');
        const eventFee = eventSnap.data().fee ?? 0;

        if (eventFee === 0) throw new HttpsError('invalid-argument', 'Event is free.');

        const maxAllowedDiscount = Math.floor(eventFee * (maxCoinPct / 100)); // 1 coin = 1 unit discount
        if (coinsToUse > maxAllowedDiscount) {
            throw new HttpsError('invalid-argument', `Maximum discount allowed is ${maxAllowedDiscount} coins.`);
        }

        const userRef = db.collection('users').doc(uid);
        const userSnap = await tx.get(userRef);
        const currentCoins = userSnap.data().atcCoins ?? 0;

        if (coinsToUse > currentCoins) {
            throw new HttpsError('failed-precondition', 'Not enough ATC Coins.');
        }

        // Deduct Coins
        tx.update(userRef, {
            atcCoins: admin.firestore.FieldValue.increment(-coinsToUse),
        });

        // Record Discount purchase
        const discountRef = db.collection(`users/${uid}/coinLedger`).doc();
        tx.set(discountRef, {
            eventId,
            coinsSpent: coinsToUse,
            originalFee: eventFee,
            discountApplied: coinsToUse,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        discountTotal = coinsToUse;
    });

    return { success: true, discountApplied: discountTotal };
});



// ═══════════════════════════════════════════════════════════════
//  adjustXP — Admin manual update
// ═══════════════════════════════════════════════════════════════
exports.adjustXP = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (callerRole !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');

    const { targetUid, delta, reason } = request.data;
    const actorName = request.auth?.token?.name || request.auth?.token?.email || request.auth.uid;
    if (!targetUid || typeof delta !== 'number' || !reason) throw new HttpsError('invalid-argument', 'Invalid payload.');

    await db.runTransaction(async (tx) => {
        const userRef = db.collection('users').doc(targetUid);
        const userSnap = await tx.get(userRef);
        const currentXP = userSnap.data().xp ?? 0;
        const newXP = Math.max(0, currentXP + delta);

        // Manual XP ignores daily caps
        const coinDelta = delta > 0 ? getCoinDelta(currentXP, newXP) : 0;

        const updateData = { xp: newXP, tier: computeTier(newXP), updatedAt: admin.firestore.FieldValue.serverTimestamp() };
        if (coinDelta > 0) updateData.atcCoins = admin.firestore.FieldValue.increment(coinDelta);

        tx.update(userRef, updateData);

        tx.set(db.collection(`users/${targetUid}/xpLedger`).doc(), {
            source: 'admin_override',
            amount: delta,
            reason,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            approvedBy: request.auth.uid,
            approvedByName: actorName,
        });

        tx.set(db.collection('auditLogs').doc(), {
            type: 'xp_adjustment',
            targetUid,
            delta,
            reason,
            actorUid: request.auth.uid,
            actorName,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
    });

    return { success: true };
});

// ═══════════════════════════════════════════════════════════════
//  createContributor
// ═══════════════════════════════════════════════════════════════
exports.createContributor = onCall(async (request) => {
    if (request.auth?.token?.role !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');
    const { email, password, name, department } = request.data;
    const userRecord = await admin.auth().createUser({ email, password, displayName: name });
    await admin.auth().setCustomUserClaims(userRecord.uid, { role: 'contributor' });
    await db.collection('users').doc(userRecord.uid).set({ uid: userRecord.uid, email, displayName: name, department, role: 'contributor', xp: 0, atcCoins: 0, tier: 'Bronze', joinedAt: admin.firestore.FieldValue.serverTimestamp() });
    return { success: true, uid: userRecord.uid };
});

// ═══════════════════════════════════════════════════════════════
//  badgeChecker (Triggered on User Update)
// ═══════════════════════════════════════════════════════════════
exports.badgeChecker = onDocumentUpdated('users/{uid}', async (event) => {
    const uid = event.params.uid;
    const after = event.data.after.data() || {};

    // Prevent recursive badge loops: only check if pendingBadges isn't already updated and hasn't just been claimed
    const currentBadges = after.badgesEarned || [];
    const pendingBadges = after.pendingBadges || [];

    const newPending = [...pendingBadges];
    let changed = false;

    const checkAndAward = (badgeId) => {
        if (!currentBadges.includes(badgeId) && !newPending.includes(badgeId)) {
            newPending.push(badgeId);
            changed = true;
        }
    };

    if (after.eventsAttended >= 1) checkAndAward('first_step');
    if (after.attendedEventTitles?.some(t => t.toUpperCase().includes('A-HACKS'))) checkAndAward('ahacks_finisher');
    if (after.approvedBlogs >= 1) checkAndAward('blogger');
    if (after.streakCount >= 3) checkAndAward('consistent');
    if (after.approvedClaims >= 5) checkAndAward('domain_master');
    if (after.tier === 'Silver' || after.tier === 'Gold') checkAndAward('silver_achiever');
    if (after.tier === 'Gold') checkAndAward('gold_pro');
    if (after.coinsSpent > 0) checkAndAward('coin_spender');

    if (changed) {
        await db.collection('users').doc(uid).update({ pendingBadges: newPending });
    }
});
// ═══════════════════════════════════════════════════════════════
//  provisionAccount — Admin creates accounts manually
// ═══════════════════════════════════════════════════════════════
exports.provisionAccount = onCall(async (request) => {
    const callerRole = request.auth?.token?.role;
    if (callerRole !== 'admin') throw new HttpsError('permission-denied', 'Admins only.');

    const { email, password, name, role, department } = request.data;
    if (!email || !password || !name || !role || !department) {
        throw new HttpsError('invalid-argument', 'All fields are required.');
    }

    try {
        const userRecord = await admin.auth().createUser({
            email,
            password,
            displayName: name,
        });

        await admin.auth().setCustomUserClaims(userRecord.uid, { role });

        await db.collection('users').doc(userRecord.uid).set({
            name,
            email,
            role,
            department,
            xp: 0,
            atcCoins: 0,
            tier: 'Bronze',
            streakCount: 0,
            longestStreak: 0,
            lastActiveDate: null,
            loginStreakCount: 0,
            longestLoginStreak: 0,
            lastLoginDate: null,
            avatarSeed: `${name || 'user'}_${userRecord.uid.slice(0, 8)}`,
            avatarStyle: ['bottts-neutral', 'adventurer', 'identicon', 'thumbs'][userRecord.uid.charCodeAt(0) % 4],
            badgesEarned: [],
            domain: 'Tech',
            joinedAt: admin.firestore.FieldValue.serverTimestamp(),
            uid: userRecord.uid
        });

        return { success: true, uid: userRecord.uid };
    } catch (error) {
        throw new HttpsError('internal', error.message);
    }
});

// ═══════════════════════════════════════════════════════════════
//  generateLeaderboards (Cron Job — Every 24 Hours)
// ═══════════════════════════════════════════════════════════════
exports.generateLeaderboards = onSchedule({ schedule: 'every day 00:00', timeoutSeconds: 300, memory: '1GiB' }, async (event) => {
    const snapshot = await db.collection('users').get();
    let allUsers = snapshot.docs.map(d => ({ uid: d.id, ...d.data() }));

    // Rank by true contribution (xp total handles this perfectly)
    allUsers.sort((a, b) => (b.xp || 0) - (a.xp || 0));

    const mapUser = (u, i) => ({
        rank: i + 1,
        uid: u.uid,
        name: u.name,
        dept: u.department || 'OTHER',
        tier: u.tier || 'Bronze',
        xp: u.xp || 0,
        streak: u.streakCount || 0,
        badges: (u.badgesEarned || []).slice(0, 3),
        photo: u.profilePhoto || null
    });

    const collegeTop = allUsers.slice(0, 200).map(mapUser);
    await db.collection('leaderboards').doc('college').set({
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        rankings: collegeTop
    });

    const deptMap = {};
    for (const u of allUsers) {
        const d = u.department || 'OTHER';
        if (!deptMap[d]) deptMap[d] = [];
        deptMap[d].push(u);
    }

    for (const [dept, usersList] of Object.entries(deptMap)) {
        const deptTop = usersList.slice(0, 100).map(mapUser);
        await db.collection('leaderboards').doc(`dept_${dept}`).set({
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            rankings: deptTop
        });
    }

    console.log('Leaderboards generated successfully.');
});

// ═══════════════════════════════════════════════════════════════
//  maintainStreaks (Cron Job — Daily)
// ═══════════════════════════════════════════════════════════════
exports.maintainStreaks = onSchedule({ schedule: 'every day 00:10', timeoutSeconds: 300, memory: '512MiB' }, async () => {
    const today = toDateKey();
    const yesterday = getYesterdayKey();
    const snap = await db.collection('users').get();

    const batch = db.batch();
    let updates = 0;

    snap.forEach((docSnap) => {
        const u = docSnap.data() || {};
        const last = u.lastActiveDate || null;
        const currentStreak = Number(u.streakCount || 0);
        const lastLogin = u.lastLoginDate || null;
        const currentLoginStreak = Number(u.loginStreakCount || 0);

        const patch = {};
        let hasPatch = false;

        if (currentStreak > 0 && last !== today && last !== yesterday) {
            patch.streakCount = 0;
            hasPatch = true;
        }

        if (currentLoginStreak > 0 && lastLogin !== today && lastLogin !== yesterday) {
            patch.loginStreakCount = 0;
            hasPatch = true;
        }

        if (hasPatch) {
            patch.updatedAt = admin.firestore.FieldValue.serverTimestamp();
            batch.update(docSnap.ref, patch);
            updates += 1;
        }
    });

    if (updates > 0) {
        await batch.commit();
    }

    console.log(`Streak maintenance complete. Reset ${updates} stale streak(s).`);
});

// ═══════════════════════════════════════════════════════════════
//  generateMeritCertificate — Auto-creates Gold Certificate
// ═══════════════════════════════════════════════════════════════
exports.generateMeritCertificate = onDocumentUpdated('users/{uid}', async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();

    // Only fire exactly when transition to Gold occurs
    if (before.tier !== 'Gold' && after.tier === 'Gold') {
        const uid = event.params.uid;
        console.log(`User ${uid} hit Gold. Generating Merit Certificate.`);

        try {
            const bucket = admin.storage().bucket();
            const filePath = `certificates/${uid}/merit_certificate.pdf`;
            const file = bucket.file(filePath);

            const doc = new PDFDocument({ layout: 'landscape', size: 'A4' });

            const writeStream = file.createWriteStream({
                metadata: { contentType: 'application/pdf' },
                public: true
            });

            doc.pipe(writeStream);

            // High Quality Minimal Certificate Design
            doc.rect(0, 0, doc.page.width, doc.page.height).fill('#ffffff');

            // Outer double border
            doc.lineWidth(4).strokeColor('#e2e8f0').rect(20, 20, doc.page.width - 40, doc.page.height - 40).stroke();
            doc.lineWidth(1).strokeColor('#cbd5e1').rect(28, 28, doc.page.width - 56, doc.page.height - 56).stroke();

            // Header
            doc.fillColor('#0f172a').fontSize(42).text('CERTIFICATE OF MERIT', 0, 100, { align: 'center', characterSpacing: 4 });
            doc.moveDown(0.5);
            doc.fillColor('#64748b').fontSize(14).text('ALIET TECHPRENEUR CLUB (ATC)', { align: 'center', characterSpacing: 2 });
            doc.moveDown(2);

            // Recipient
            doc.fillColor('#94a3b8').fontSize(16).text('PROUDLY PRESENTED TO', { align: 'center' });
            doc.moveDown(1);
            doc.fillColor('#FFD600').fontSize(40).text(after.displayName || 'Outstanding Contributor', { align: 'center' });

            // Meta info
            doc.moveDown(0.5);
            doc.fillColor('#475569').fontSize(12).text(`Roll: ${after.rollNumber || 'N/A'} | Department: ${after.department || 'N/A'}`, { align: 'center' });
            doc.moveDown(3);

            // Recognition Statement
            doc.fillColor('#334155').fontSize(14).text(`For exceptional technological contributions, achieving ${after.xp} XP`, { align: 'center' });
            doc.text('and mastering the distinguished Gold Tier.', { align: 'center' });

            // Bottom Signature / Verification
            doc.moveDown(4);
            const bottomY = doc.y;
            doc.fontSize(10).fillColor('#64748b');
            doc.text('_____________________', 100, bottomY);
            doc.text('ATC Leadership', 130, bottomY + 15);

            doc.text(`Official Verification: atc.aliet.ac.in/verify/${uid}`, 0, bottomY, { align: 'right', width: doc.page.width - 100 });
            doc.text(`UID: ${uid.toUpperCase().substring(0, 8)}`, 0, bottomY + 15, { align: 'right', width: doc.page.width - 100 });

            doc.end();

            await new Promise((resolve, reject) => {
                writeStream.on('finish', resolve);
                writeStream.on('error', reject);
            });

            await file.makePublic(); // Expose public direct read URL
            const url = `https://storage.googleapis.com/${bucket.name}/${filePath}`;

            // Re-update user setting the URL
            await event.data.after.ref.update({ certificateUrl: url });
            console.log(`Certificate deployed to: ${url}`);
        } catch (e) {
            console.error('Certificate Generation Error:', e);
        }
    }
});
