# HisaabBolo

**Bolo, hisaab ho gaya.** A voice-first udhaar ledger for a kirana counter. A shopkeeper can speak a credit sale, hear the amount and customer read back, correct it, and explicitly save. Each customer’s balance comes from their confirmed entries.

[Open the live counter](https://hisaabbolo.vercel.app) · [Watch the 90-second demo](https://hisaabbolo.vercel.app/demo.mp4)

![HisaabBolo counter with fictional customer balances](docs/counter.png)

## Try the counter

The public demo opens with fictional entries. Choose **Try voice demo**, then the Ramesh ₹500 example. His existing ₹850 balance changes to ₹1,350 only after **Save entry**. The balance question opens his history. **Draft reminder** prepares a message for the shopkeeper to copy or send via WhatsApp.

Use **Add entry** to type any credit sale, payment or shop expense. Open a saved transaction to inspect its transcript, edit or delete it. **Day summary** uses Indian Standard Time. Net cash movement is collections less expenses. A negative customer balance appears as an advance. Settings can clear the ledger or restore the fictional examples.

## Setup

Use Node.js 22 LTS or later.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. With no credentials the app runs on this browser’s local storage. The ₹500 sample has recorded Hindi audio. Other demo confirmations use the selected language’s device voice or server-generated demo speech. Demo mode uses supplied transcripts and does not transcribe a visitor’s microphone.

For live mode set **SARVAM_API_KEY** in the server environment and restart. Use HTTPS or localhost for microphone access. Tap **Record entry**, speak, and tap Stop. Capture ends at 25 seconds. Service or microphone errors lead to manual review. Counter microphone recordings are transient. The Offline drafts tool separately retains a clip when requested. The transaction retains the transcript. The language setting applies to confirmations, reminders, balance answers and spoken summaries. The eight supported language options are listed below. Each language needs real-device testing before a hackathon points claim.

### Optional Supabase persistence

1. Create a Supabase project, enable anonymous sign-ins under Authentication, and run [schema.sql](supabase/schema.sql) in its SQL editor.
2. Set **NEXT_PUBLIC_SUPABASE_URL** and **NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY** in your environment. Use the publishable key only. Rebuild after changing public environment variables.
3. Open the app. A browser session gets a private Postgres ledger protected by row-level security. Revisions detect stale writes. Clearing the browser session loses access to that anonymous account. Local and cloud ledgers are separate.

For a single-shop hackathon ledger, the database stores each shop’s transaction array atomically. The app derives customers and balances on read. A shop account and recovery flow would be needed for real multi-device use.

### Deploy to Vercel

Import this repository, select the Next.js preset and deploy the main branch. Add the server key to Production and redeploy for live voice. Local checks:

```sh
node --test tests/*.test.mjs
npm run build
npm start
```

## Sarvam implementation

Browser microphone → server route → Saaras transcript → Sarvam 105B structured draft → translated confirmation + Bulbul read-back → shopkeeper saves → ledger.

- **Saaras v4** accepts a short recording in codemix mode. [Transcribe audio](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- **Sarvam 105B** extracts type, customer, amount and note. Missing fields or low confidence lead to review. [Chat completions](https://docs.sarvam.ai/api-reference/chat/chat-completions-v1)
- **Sarvam Translate** localizes confirmation text, reminders and spoken answers. [Translate text](https://docs.sarvam.ai/api-reference/text/translate-text)
- **Bulbul v4 Flash** reads back the localized text. [Text to speech](https://docs.sarvam.ai/api-reference/text-to-speech/convert)

## Source map and verification

The Next.js App Router UI lives in [app/page.js](app/page.js), with responsive styles in [app/style.css](app/style.css). [lib/ledger.mjs](lib/ledger.mjs) computes totals using integer paise. [lib/repository.mjs](lib/repository.mjs) handles persistence. [lib/voice.mjs](lib/voice.mjs) sends server-side API requests through [the voice route](app/api/voice/route.js).

Browser checks cover mobile and desktop layouts, sample confirmation, manual entry, edits, saved balances after reload, reminders and day summary. The public video records the demo path. Open validation includes real Sarvam calls across the language selector, noisy-counter audio on a physical phone, Supabase with a provisioned project, and interviews with shopkeepers about names and spoken amounts. Live notebook accuracy also needs a physical-page trial.

## Milestone checklist

- [x] M1 · Counter and HTTPS deployment.
- [ ] M2 · Saaras route implemented. Physical-phone Hinglish transcription test pending.
- [x] M3 · Structured extraction validation, manual correction, confirmed save and customer history. Unit checks use simulated provider responses.
- [ ] M4 · Translation, Bulbul, query and day summary routes implemented. Verify real confirmation speech and reminder text per language before counting points.
- [ ] M5 · Responsive layouts, demo data, manual fallback, local persistence and browser checks complete. Noisy-shop trial pending.
- [x] M6 · Public demo link, setup instructions, screenshot and narrated demo published. Organizer submission is separate.

## Counter workflows

- **Mixed visit** · Under Try voice demo choose Sunita’s ₹300 payment and ₹180 credit purchase. Review the two rows and projected balance, then confirm once. Stable entry IDs keep retries from posting the visit twice.
- **Customer accounts** · Inspect the running arithmetic, set a spoken nickname and preferred language, and copy a bilingual statement. Corrections to existing entries retain the previous values and the reason.
- **Follow-ups** · Schedule a date and optional promised amount, mark a reminder, and record a separately confirmed payment. A partial payment against a promise leaves the remainder scheduled.
- **Notebook** · Review a fictional sample or enter lines beside a local photograph. Live mode submits JPEG/PNG images to Sarvam Document AI. Every row needs approval; opening balances stay separate from current sales. [Document AI extract API](https://docs.sarvam.ai/api-reference/doc-ai/job/extract)
- **Day summary** · Enter opening and closing cash (or dictate the count in live mode). Cash sales, payments, expenses and withdrawals reconcile the drawer. UPI stays outside the calculation. Unclassified payment methods block closing.
- **Drafts** · After the first online load, the service worker supports reopening the counter offline. Text and deliberately retained audio clips stay in this browser’s IndexedDB. Review manually or request live processing after reconnection. Drafts never affect balances before confirmation.
- **Languages** · Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Gujarati and Punjabi have localized counter controls, transaction labels, statements, reminder templates and read-back text. The app-language selector changes navigation and the default confirmation language. A customer preference overrides the reminder language. Some secondary tools use English. Demo confirmations use a matching device voice or eSpeak NG. Real mode uses Sarvam Translate and Bulbul. Native-speaker review and live provider checks are separate from demo verification.
