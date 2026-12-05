# E152 Outlet Management & Sales Reporting App

## চালু করার ধাপ
1. ফোল্ডারটি যেকোনো HTTPS হোস্টে আপলোড করুন (Netlify Drop / GitHub Pages / Firebase Hosting) — PWA ইনস্টলের জন্য HTTPS লাগে।
2. Android Chrome-এ লিংক খুলে মেনু → "Add to Home screen / Install app"।
3. প্রথমে Monthly Target এন্ট্রি করুন, তারপর Sales Report।

## ডাটাবেজ — Google Sheets
1. sheets.new দিয়ে নতুন Google Sheet খুলুন (নাম: E152 Database)।
2. Extensions → Apps Script → `apps-script/Code.gs`-এর সব কোড পেস্ট করুন।
3. Deploy → New deployment → Web app → Execute as: **Me**, Who has access: **Anyone** → Deploy → অনুমতি দিন → URL কপি করুন (শেষে /exec)।
4. `config.js`-এ `SHEET_URL`-এ সেই URL বসান।
5. অ্যাপ হোস্টে আবার আপলোড করুন। Targets ও Reports নামে দুটি ট্যাব নিজে থেকে তৈরি হবে।
