import express from "express";
import puppeteer from "puppeteer";
import admin from "firebase-admin";
import cron from "node-cron";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

import admin from "firebase-admin";

// 🔑 Firestore init using env variables
const serviceAccount = {
  type: "service_account",
  project_id: process.env.FIREBASE_PROJECT_ID,
  private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
  private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  client_email: process.env.FIREBASE_CLIENT_EMAIL,
  client_id: process.env.FIREBASE_CLIENT_ID,
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: process.env.FIREBASE_CLIENT_X509_CERT_URL
};

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const chaptersCollection = db.collection("chapters");

// 🔹 Frontend setup
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// 🔍 Fetch chapters + images
async function fetchChapters() {
  console.log("🔄 Fetching chapters for all series...");

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  const page = await browser.newPage();
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36"
  );
  await page.setViewport({ width: 1280, height: 800 });

  const seriesList = [
    {
      title: "The Player Hides His Past",
      url: "https://weebrook.com/toon/the-player-hides-his-past-manhwa/ajax/chapters/?t=1"
    },
    {
      title: "The World's Best Engineer",
      url: "https://weebrook.com/toon/twbe40-the-worlds-best-engineer/ajax/chapters/?t=1"
    },
    {
      title: "Nano Machin",
      url: "https://weebrook.com/toon/nano-machin/ajax/chapters/?t=1"
    },
    {
      title: "The Regressed Mercenary's Machinate",
      url: "https://weebrook.com/toon/the-regressed-mercenarys-machinate/ajax/chapters/?t=1"
    }
  ];

  for (const series of seriesList) {
    console.log(`📚 Fetching series: ${series.title}`);
    try {
      await page.goto(series.url, { waitUntil: "networkidle2" });
    } catch (err) {
      console.error(`❌ Failed to load series page ${series.title}:`, err.message);
      continue;
    }

const chapters = await page.evaluate(() => {
  const chapterNodes = document.querySelectorAll("li a");
  return Array.from(chapterNodes)
    .filter(el => {
      const title = el.innerText.trim();
      // Exclude unwanted chapters
      return el.href.includes("/toon/") && !["TRENDING", "NEW", "MORE"].includes(title);
    })
    .map(el => ({
      title: el.innerText.trim(),
      link: el.href
    }));
});


    console.log(`📄 Found ${chapters.length} chapters for ${series.title}`);

    for (const chap of chapters) {
      if (!chap.title) {
        console.warn("⚠️ Skipping chapter with empty title", chap.link);
        continue;
      }

      const safeDocId = `${series.title}__${chap.title}`.replace(/[.#$/[\]]/g, "_");
      const chapDoc = chaptersCollection.doc(safeDocId);

      try {
        const exists = await chapDoc.get();

        if (!exists.exists) {
          console.log(`🆕 Adding chapter: ${chap.title}`);
          await chapDoc.set({
            series: series.title,
            title: chap.title,
            link: chap.link,
            timestamp: Date.now()
          });

          // Fetch images
          const chapPage = await browser.newPage();
          await chapPage.setUserAgent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36"
          );
          await chapPage.setViewport({ width: 1280, height: 800 });

          try {
            await chapPage.goto(chap.link, { waitUntil: "networkidle2" });

            // Wait for images to appear
            await chapPage.waitForSelector(".wp-manga-chapter-img", { timeout: 10000 }).catch(() => {});
            await new Promise(resolve => setTimeout(resolve, 1500));

            // Extract images
            const images = await chapPage.evaluate(() =>
              Array.from(document.querySelectorAll(".wp-manga-chapter-img"))
                   .map(img => img.dataset.src || img.src)
                   .filter(Boolean)
            );

            console.log(`📷 Found ${images.length} images for ${chap.title}`);
            await chapDoc.update({ images });

          } catch (err) {
            console.error(`❌ Failed to load chapter page ${chap.title}:`, err.message);
          }

          await chapPage.close();
        } else {
          console.log(`✔️ Already exists: ${chap.title}`);
        }
      } catch (err) {
        console.error(`❌ Firestore error for ${chap.title}:`, err.message);
      }
    }
  }

  await browser.close();
  console.log("✅ Fetch complete!");
}

// 🔁 Auto-fetch every 12 hours
cron.schedule("0 */12 * * *", fetchChapters);

// Manual fetch API
app.get("/fetch", async (req, res) => {
  await fetchChapters();
  res.json({ message: "Chapters fetched successfully!" });
});

// API for frontend
app.get("/chapters", async (req, res) => {
  const snapshot = await chaptersCollection.orderBy("timestamp", "asc").get();
  const results = snapshot.docs.map(doc => doc.data());
  res.json(results);
});

app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
