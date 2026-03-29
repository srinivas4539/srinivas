const admin = require("firebase-admin");
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const auth = admin.auth();

async function setupAdmin() {
    const adminEmail = "admin@atc.aliet.ac.in";
    const adminPassword = "AdminPassword123!"; // They should change this

    try {
        let user;
        try {
            user = await auth.getUserByEmail(adminEmail);
            console.log(`User already exists: ${adminEmail}`);
        } catch (err) {
            if (err.code === 'auth/user-not-found') {
                user = await auth.createUser({
                    email: adminEmail,
                    password: adminPassword,
                    displayName: "System Admin"
                });
                console.log(`Created admin user: ${adminEmail}`);
            } else {
                throw err;
            }
        }

        // Set admin claim
        await auth.setCustomUserClaims(user.uid, { role: "admin" });
        console.log(`Custom claims set: role=admin for ${adminEmail}`);

        // Create Firestore profile
        await db.collection("users").doc(user.uid).set({
            uid: user.uid,
            email: adminEmail,
            name: "System Admin",
            role: "admin",
            department: "ATC",
            domain: "Management",
            joinedAt: admin.firestore.FieldValue.serverTimestamp(),
            status: 'active'
        }, { merge: true });

        console.log(`Firestore profile updated for admin.`);
    } catch (error) {
        console.error("Error setting up admin:", error);
    } finally {
        process.exit(0);
    }
}

setupAdmin();
