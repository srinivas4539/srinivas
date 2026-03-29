const admin = require("firebase-admin");
const fs = require('fs');

// Verify the JSON file exists
if (!fs.existsSync("./serviceAccountKey.json")) {
    console.log(`
❌ ERROR: Missing 'serviceAccountKey.json' file!

To grant yourself Admin capabilities natively, you need the Admin SDK private key:
1. Go to Firebase Console > Project Settings (Gear icon) > Service Accounts.
2. Click "Generate new private key".
3. Save the downloaded file exactly as "serviceAccountKey.json" inside this "firebase" directory.
    `);
    process.exit(1);
}

const serviceAccount = require("./serviceAccountKey.json");

// Authenticate to your Firebase Project natively over Admin SDK
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const targetEmail = process.argv[2];

if (!targetEmail) {
    console.log(`
ℹ️  USAGE: 
Please provide the email address of the account you want to elevate to Admin.
Example: node setAdmin.js myemail@aliet.ac.in
    `);
    process.exit(1);
}

async function elevateToAdmin() {
    try {
        // Fetch the user's UID natively leveraging their email
        const userRecord = await admin.auth().getUserByEmail(targetEmail);

        // Inject the secure "admin" custom claim
        await admin.auth().setCustomUserClaims(userRecord.uid, { role: 'admin' });

        console.log(`✅ SUCCESS: Granted full Admin role to ${targetEmail} (UID: ${userRecord.uid})!`);
        console.log(`They can now access the full Admin Dashboard. Have them logout and log back in to refresh claims.`);
        process.exit(0);
    } catch (error) {
        console.error(`❌ ERROR: Could not elevate user. Details: ${error.message}`);
        process.exit(1);
    }
}

elevateToAdmin();
