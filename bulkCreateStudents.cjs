const admin = require("firebase-admin");
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const auth = admin.auth();

// ─── CONFIG ───────────────────────────────────────────
const DEPARTMENT = "HP"; // change if needed
const YEAR_PREFIX = "23HP1A04";
const START = 0;   // 00 -> 23HP1A0400
const END = 99;    // 99 -> 23HP1A0499
const COMMON_PASSWORD = "8888";
const DOMAIN = "Tech"; // default domain, admin can change later
const ROLE = "student";
// ──────────────────────────────────────────────────────

function generateRollNumbers() {
    const rolls = [];
    for (let i = START; i <= END; i++) {
        const suffix = i.toString().padStart(2, "0");
        rolls.push(`${YEAR_PREFIX}${suffix}`);
    }
    return rolls;
}

async function createStudent(rollNumber) {
    const email = `${rollNumber.toLowerCase()}@atc.aliet.ac.in`;
    const userDocData = {
        name: "",                  // student fills this in profile
        rollNumber: rollNumber.toUpperCase(),
        email,
        department: DEPARTMENT,
        domain: DOMAIN,
        role: ROLE,
        xp: 0,
        atcCoins: 0,
        tier: "Bronze",
        streakCount: 0,
        badgesEarned: [],
        profilePhoto: "",
        bio: "",
        interests: [],
        personalEmail: "",         // student fills this in profile
        passwordChanged: false,    // flag: has student changed default password?
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        status: 'active'
    };

    try {
        // Create Firebase Auth user
        const userRecord = await auth.createUser({
            email,
            password: COMMON_PASSWORD,
            displayName: rollNumber,
        });

        // Set custom claim for role
        await auth.setCustomUserClaims(userRecord.uid, { role: ROLE });

        // Write to Firestore
        await db.collection("users").doc(userRecord.uid).set({
            ...userDocData,
            joinedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        console.log(`✅ Created: ${rollNumber} (uid: ${userRecord.uid})`);
        return { status: "created", rollNumber };
    } catch (err) {
        if (err.code === "auth/email-already-exists") {
            const existingUser = await auth.getUserByEmail(email);
            await auth.setCustomUserClaims(existingUser.uid, { role: ROLE });
            await db.collection("users").doc(existingUser.uid).set({
                ...userDocData,
                joinedAt: admin.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });

            console.log(`⚠️  Already exists: ${rollNumber} — backfilled profile`);
            return { status: "skipped", rollNumber };
        } else {
            console.error(`❌ Failed: ${rollNumber} — ${err.message}`);
            return { status: "failed", rollNumber, message: err.message };
        }
    }
}

async function runBulkCreate() {
    const rollNumbers = generateRollNumbers();
    console.log(`\n🚀 Creating ${rollNumbers.length} students...\n`);
    console.log(`   Range : ${rollNumbers[0]} → ${rollNumbers[rollNumbers.length - 1]}`);
    console.log(`   Password: ${COMMON_PASSWORD}`);
    console.log(`   Email format: {rollNumber}@atc.aliet.ac.in\n`);

    // Process in batches of 10 to avoid rate limits
    const BATCH_SIZE = 10;
    let created = 0;
    let skipped = 0;
    let failed = 0;

    for (let i = 0; i < rollNumbers.length; i += BATCH_SIZE) {
        const batch = rollNumbers.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(batch.map(createStudent));
        results.forEach((result) => {
            if (!result) return;
            if (result.status === "created") created += 1;
            else if (result.status === "skipped") skipped += 1;
            else if (result.status === "failed") failed += 1;
        });
        console.log(`   Batch ${Math.floor(i / BATCH_SIZE) + 1} done...\n`);
    }

    console.log("\n📊 Bulk creation summary");
    console.log(`   Created : ${created}`);
    console.log(`   Skipped : ${skipped}`);
    console.log(`   Failed  : ${failed}`);

    if (failed > 0) {
        console.log("\n❌ Bulk create completed with failures.");
        process.exit(1);
    }

    console.log("\n✅ Bulk create completed successfully.");
    console.log("Students can now log in with their roll number and password: 8888");
    process.exit(0);
}

runBulkCreate();
