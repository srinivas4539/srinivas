const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

const YEAR_PREFIX = '23HP1A04';
const START = 1;
const END = 99;
const EVENT_ID = 'example_qr_event_23hp1a04';

function buildRolls() {
  const rolls = [];
  for (let i = START; i <= END; i++) {
    rolls.push(`${YEAR_PREFIX}${String(i).padStart(2, '0')}`);
  }
  return rolls;
}

async function ensureSettings() {
  const ref = db.collection('settings').doc('gamification');
  await ref.set(
    {
      maxDailyXP: 200,
      event_participation: 50,
      streak_bonus: 30,
      allowStreakBonus: true,
    },
    { merge: true }
  );
}

async function ensureExampleEvent() {
  const ref = db.collection('events').doc(EVENT_ID);
  await ref.set(
    {
      title: 'Example QR Attendance Event (23HP1A04xx)',
      description: 'Seeded event for QR testing with approved registrations.',
      missionStatement: 'Validate register -> approve -> scan flow.',
      visionStatement: 'Reliable attendance and XP automation.',
      date: '2026-03-29',
      time: '10:00 AM',
      venue: 'ATC Lab',
      department: 'HP',
      registrationFee: 0,
      maxCoinsDiscount: 50,
      xp: 50,
      registrationOpen: true,
      attendanceQRActive: true,
      scanCount: 0,
      paymentQRUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=upi://pay?pa=dummy@upi',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

async function seedRegistrations() {
  const rolls = buildRolls();
  const first = `${YEAR_PREFIX}01`;
  const last = `${YEAR_PREFIX}99`;

  const q = db
    .collection('users')
    .where('rollNumber', '>=', first)
    .where('rollNumber', '<=', last);

  const snap = await q.get();
  const usersByRoll = new Map();
  snap.forEach((docSnap) => {
    const data = docSnap.data();
    if (data.rollNumber) {
      usersByRoll.set(String(data.rollNumber).toUpperCase(), { uid: docSnap.id, ...data });
    }
  });

  let seeded = 0;
  let updated = 0;
  let missing = 0;
  const missingRolls = [];

  for (const roll of rolls) {
    const user = usersByRoll.get(roll.toUpperCase());
    if (!user) {
      missing += 1;
      missingRolls.push(roll);
      continue;
    }

    const regRef = db.collection(`events/${EVENT_ID}/registrations`).doc(user.uid);
    const regSnap = await regRef.get();
    const qr = `${EVENT_ID}:${user.uid}:${Date.now()}`;

    if (!regSnap.exists) {
      await regRef.set({
        uid: user.uid,
        eventId: EVENT_ID,
        status: 'approved',
        transactionId: 'FREE_EVENT',
        paymentScreenshotUrl: null,
        coinsUsed: 0,
        finalFeePaid: 0,
        personalQrData: qr,
        registeredAt: admin.firestore.FieldValue.serverTimestamp(),
        reviewedBy: 'seed-script',
        reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
        approvedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      seeded += 1;
    } else {
      await regRef.set(
        {
          status: 'approved',
          transactionId: regSnap.data().transactionId || 'FREE_EVENT',
          finalFeePaid: regSnap.data().finalFeePaid ?? 0,
          personalQrData: regSnap.data().personalQrData || qr,
          reviewedBy: 'seed-script',
          reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
          approvedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      updated += 1;
    }
  }

  return { seeded, updated, missing, missingRolls };
}

async function run() {
  try {
    console.log('\n[Seed] Preparing example DB for 23HP1A0401-23HP1A0499...');
    await ensureSettings();
    await ensureExampleEvent();
    const result = await seedRegistrations();

    console.log('\n[Seed] Done.');
    console.log(`Event ID        : ${EVENT_ID}`);
    console.log(`Registrations+  : ${result.seeded}`);
    console.log(`Registrations~  : ${result.updated}`);
    console.log(`Missing students: ${result.missing}`);
    if (result.missing > 0) {
      console.log(`Missing roll nos: ${result.missingRolls.join(', ')}`);
      console.log('Tip: run `node bulkCreateStudents.cjs` to create missing student accounts first.');
    }
  } catch (err) {
    console.error('[Seed] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

run();
