// provisionAdmin.js
// Creates the admin Firebase Auth user + Firestore doc + custom claims
// Run with: node provisionAdmin.js

const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const authAdmin = admin.auth();

const ADMIN_EMAIL = 'admin@atc.aliet.ac.in';
const ADMIN_PASSWORD = 'AdminPassword123!';
const ADMIN_NAME = 'ATC Administrator';

async function provision() {
    console.log('\n🔥 ATC Portal — Admin Provisioning Script');
    console.log('==========================================\n');

    let uid;

    // 1. Create or update the Auth user
    try {
        const existing = await authAdmin.getUserByEmail(ADMIN_EMAIL);
        uid = existing.uid;
        // Update password in case it changed
        await authAdmin.updateUser(uid, { password: ADMIN_PASSWORD, displayName: ADMIN_NAME });
        console.log(`✅  Auth user already exists. Updated password. UID: ${uid}`);
    } catch (err) {
        if (err.code === 'auth/user-not-found') {
            const newUser = await authAdmin.createUser({
                email: ADMIN_EMAIL,
                password: ADMIN_PASSWORD,
                displayName: ADMIN_NAME,
                emailVerified: true,
            });
            uid = newUser.uid;
            console.log(`✅  Created new Auth user. UID: ${uid}`);
        } else {
            throw err;
        }
    }

    // 2. Set custom claims (role = admin)
    await authAdmin.setCustomUserClaims(uid, { role: 'admin' });
    console.log('✅  Set custom claim: role = admin');

    // 3. Upsert Firestore profile document
    await db.collection('users').doc(uid).set({
        uid,
        email: ADMIN_EMAIL,
        name: ADMIN_NAME,
        role: 'admin',
        department: 'Admin',
        domain: 'Admin',
        xp: 0,
        coins: 0,
        tier: 'Gold',
        streak: 0,
        passwordChanged: true,   // skips forced-change flow
        pendingBadges: [],
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    console.log('✅  Firestore profile document created / updated');

    // 4. Make sure settings doc exists (gamification defaults)
    await db.collection('settings').doc('gamification').set({
        maxDailyXP: 200,
        event_participation: 50,
        blog_post: 75,
        streak_bonus: 30,
        maxCoinDiscountPct: 50,
    }, { merge: true });
    console.log('✅  Gamification settings doc ensured\n');

    console.log('==========================================');
    console.log('🎉  Admin provisioned successfully!\n');
    console.log('   Email   :', ADMIN_EMAIL);
    console.log('   Password:', ADMIN_PASSWORD);
    console.log('   UID     :', uid);
    console.log('\n   Go to http://localhost:5174/admin/login to sign in.\n');

    process.exit(0);
}

provision().catch((err) => {
    console.error('\n❌  Provisioning failed:', err.message);
    console.error('   Code:', err.code);
    console.error('   Stack:', err.stack);
    process.exit(1);
});
