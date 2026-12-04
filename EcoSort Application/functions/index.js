const functions = require("firebase-functions");
const admin = require("firebase-admin");

// Initialize Firebase Admin to securely access Firestore
admin.initializeApp();
const db = admin.firestore();

// API 1: Periodic Heartbeat (Bin Status & Location)
exports.updateBinStatus = functions.https.onRequest(async (req, res) => {
    // Only allow POST requests
    if (req.method !== "POST") {
        return res.status(405).send("Method Not Allowed");
    }

    try {
        const data = req.body;
        const binId = data.binId;

        if (!binId) return res.status(400).json({ error: "Missing binId" });

        // Update the database document for this specific bin
        await db.collection("bins").doc(binId).set({
            binName: data.binName,
            location: data.location,
            deviceStatus: data.deviceStatus,
            lastUpdated: data.timestamp || new Date().toISOString()
        }, { merge: true }); // Merge ensures we don't overwrite other data

        return res.status(200).json({ success: true, message: "Bin status updated successfully!" });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// API 2: Real-time Waste Event (Classification & Fill Levels)
exports.logWasteEvent = functions.https.onRequest(async (req, res) => {
    if (req.method !== "POST") {
        return res.status(405).send("Method Not Allowed");
    }

    try {
        const data = req.body;
        const binId = data.binId;

        if (!binId) return res.status(400).json({ error: "Missing binId" });

        // Update the database with the new ML classification and fill levels
        await db.collection("bins").doc(binId).set({
            fillLevels: data.fillLevels,
            lastWasteEvent: data.waste,
            lastUpdated: data.timestamp || new Date().toISOString()
        }, { merge: true });

        return res.status(200).json({ success: true, message: "Waste event logged successfully!" });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});