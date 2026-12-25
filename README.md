# HisaabBolo

**Bolo, hisaab ho gaya.** A voice-first udhaar ledger for kirana shopkeepers. Speak a credit sale or payment in the words used at the counter, check the amount and customer, then explicitly save it.

Paper entries can be forgotten during a rush or disputed weeks later. HisaabBolo is being built to preserve the original transcript and compute each customer's balance from confirmed transactions.

## Hackathon build checklist

- [ ] M1 · Mobile counter shell, microphone playback and HTTPS deployment
- [ ] M2 · Hinglish transcription with Saaras and clearly labelled mock mode
- [ ] M3 · Validated Sarvam 105B extraction, editable confirmation and customer history
- [ ] M4 · Bulbul read-back, balance queries, day summary and translated reminders
- [ ] M5 · Test missing amounts, corrections, noisy audio and supported languages on a phone
- [ ] M6 · Publish setup, screenshots and a 90-second demo

Translation is part of the core flow. Count a language only after testing both confirmation audio and reminder text. Notebook import follows the working multilingual MVP.

## Development

Keep the server credential in an ignored local environment file. The tracked example contains only the variable name. Use fictional customers in demos.

### Run the microphone milestone

Use Node.js 22 LTS or later. From the project root:

```sh
npm ci
npm run dev
```

Open http://localhost:3000, tap **Record entry**, allow the microphone, say the sample sentence, then tap **Stop recording**. Play the clip and discard it. Reloading drops the temporary recording. This milestone uses local browser audio only.

For a production check, run `npm run build` followed by `npm start`. For phone testing, import this repository into Vercel as a Next.js project, deploy the main branch and open its HTTPS URL. This microphone test requires no environment variables.
