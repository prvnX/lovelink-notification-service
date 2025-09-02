var admin = require("firebase-admin");
var dotenv=require("dotenv");
var express = require("express");
var { decryptMessage } = require("./services/decrypt");

dotenv.config();

const app = express();

const PORT = process.env.PORT || 3000;

var serviceAccount = JSON.parse(process.env.SERVICE_ACCOUNT_KEY);


admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
console.log("✅ Firebase Admin initialized!");

// ------------------ Helpers ------------------

async function getUserDetailsByEmail(email) {
  try {
    const userQuery = await db
      .collection("users")
      .where("email", "==", email)
      .limit(1)
      .get();

    if (!userQuery.empty) {
      return userQuery.docs[0].data();
    } else {
      return null;
    }
  } catch (e) {
    console.error("❌ Error fetching user details:", e);
    return null;
  }
}

async function sendNotification(
  reciverFCMToken,
  senderName,
  senderProfilePic = null,
  sendingMessage,
  messageType,
  chatId,
  senderMail,
  reciverMail
) {
  let payload;

  if (messageType === "image") {
    payload = {
      token: reciverFCMToken,
      notification: {
        title: `New Message from ${senderName}`,
        body: "Image",
        image: sendingMessage,
      },
      data: {
        image: senderProfilePic || "",
        chat: chatId,
        sender: senderMail,
        receiver: reciverMail,
      },
    };
  } else {
    payload = {
      token: reciverFCMToken,
      notification: {
        title: `New Message from ${senderName}`,
        body: sendingMessage,
      },
      data: {
        image: senderProfilePic || "",
        chat: chatId,
        sender: senderMail,
        receiver: reciverMail,
      },
    };
  }

  try {
    const response = await admin.messaging().send(payload);
    console.log("✅ Notification sent successfully:", response);
  } catch (error) {
    console.error("❌ Error sending notification:", error);
  }
}

//------------------Server Online Checker------------------

app.get("/health", (req, res) => {
  res.send("OK");
});




// ------------------ Firestore Listener ------------------

const now = admin.firestore.Timestamp.now();

db.collectionGroup("messages")
  .where("createdAt", ">", now)
  .onSnapshot(
    async (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === "added") {
          const messageData = change.doc.data();
          const messageType = messageData.type;
          const chatId = change.doc.ref.parent.parent.id;
          const users = chatId.split("_");

          const reciverMail =
            messageData.senderEmail === users[0] ? users[1] : users[0];

          console.log("📩 New message detected");

          const messageSended = decryptMessage(messageData.text);

          // Receiver details
          const reciverDetails = await getUserDetailsByEmail(reciverMail);
          const reciverFCMToken = reciverDetails?.fcmToken;

          // Sender details
          const senderDetails = await getUserDetailsByEmail(
            messageData.senderEmail
          );
          const senderName = senderDetails?.name;
          const senderProfilePic = senderDetails?.profilePicture;

          if (reciverFCMToken) {
            await sendNotification(
              reciverFCMToken,
              senderName,
              senderProfilePic,
              messageSended,
              messageType,
              chatId,
              messageData.senderEmail,
              reciverMail
            );
          } else {
            console.log("❌ No receiver FCM token found.");
          }

          console.log("---------------------------------------------");
        }
      }
    },
    (error) => {
      if (
        error.message &&
        error.message.includes("backoff operation is already in progress")
      ) {
        console.warn("⚠️ Firestore backoff (auto-retry). Ignoring...");
      } else {
        console.error("❌ Listener error:", error);
      }
    }
  );

console.log("⏳ Listening for new messages...");

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});