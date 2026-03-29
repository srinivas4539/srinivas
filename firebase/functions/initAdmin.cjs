const admin = require("firebase-admin");
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

async function createAdminUser() {
    const email = "admin@aliet.ac.in";
    const password = "admin123";

    try {
        let user;
        try {
            user = await admin.auth().getUserByEmail(email);
            console.log(`User already exists: ${user.uid}`);
        } catch (e) {
            user = await admin.auth().createUser({
                email,
                password,
                displayName: "System Admin"
            });
            console.log(`Created new user: ${user.uid}`);
        }

        await admin.auth().setCustomUserClaims(user.uid, { role: 'admin' });
        console.log(`✅ SUCCESS: ${email} is now an Admin!`);
        process.exit(0);
    } catch (error) {
        console.error(`❌ ERROR: ${error.message}`);
        process.exit(1);
    }
}

createAdminUser();
