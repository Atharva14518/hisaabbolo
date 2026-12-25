import { demoRows } from "./ledger.mjs";
const key = "hisaabbolo-entries-v1";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const cloudStorage = Boolean(url && publicKey);
export async function openLedger() {
  if (!cloudStorage) {
    const stored = localStorage.getItem(key);
    let previous = stored ?? JSON.stringify(demoRows());
    const entries = JSON.parse(previous);
    if (!Array.isArray(entries)) throw Error("Could not open ledger.");
    if (!stored) localStorage.setItem(key, previous);
    return {
      entries,
      async save(next) {
        if (localStorage.getItem(key) !== previous)
          throw Error("Another tab changed the ledger. Reload before saving.");
        const value = JSON.stringify(next);
        localStorage.setItem(key, value);
        previous = value;
      },
    };
  }
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(url, publicKey);
  const session = await db.auth.getSession();
  if (session.error) throw session.error;
  if (!session.data.session) {
    const auth = await db.auth.signInAnonymously();
    if (auth.error) throw auth.error;
  }
  const table = () => db.from("shop_ledgers");
  let result = await table().select().maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) {
    result = await table().insert({ entries: demoRows() }).select().single();
    if (result.error?.code === "23505")
      result = await table().select().single();
    if (result.error) throw result.error;
  }
  const { owner, entries } = result.data;
  let revision = result.data.revision;
  return {
    entries,
    async save(next) {
      const change = await table()
        .update({ entries: next, revision: revision + 1 })
        .eq("owner", owner)
        .eq("revision", revision)
        .select("revision")
        .maybeSingle();
      if (change.error)
        throw Error(
          "Could not save to Supabase. Check your connection and retry.",
        );
      if (!change.data)
        throw Error("The ledger changed in another tab. Reload before saving.");
      revision = change.data.revision;
    },
  };
}
