import test from "node:test";
import assert from "node:assert/strict";
import { stats, validAmount } from "../lib/ledger.mjs";
import { voice } from "../lib/voice.mjs";

test("payments, advances and expenses stay distinct; edits and deletes recalculate", () => {
  const date = new Date().toISOString();
  const entries = [
    ["udhaar", 200.1, " Ramesh "],
    ["payment", 210.25, "ramesh"],
    ["expense", 98, ""],
  ].map(([type, amount_inr, customer_name]) => ({
    type,
    amount_inr,
    customer_name,
    date,
  }));
  const { people, totals } = stats(entries);
  assert.equal(people.length, 1);
  assert.equal(people[0].cents, -1015);
  assert.equal(totals.expense, 98);
  assert.equal(stats(entries.slice(0, 1)).people[0].cents, 20010);
  assert.equal(
    stats([{ ...entries[0], amount_inr: 20 }]).people[0].cents,
    2000,
  );
});
test("incomplete or invalid amounts cannot pass review", () => {
  for (const n of [null, "", 0, -1, Infinity, 0.001])
    assert.equal(validAmount(n), false);
  assert.equal(validAmount("1200.50"), true);
});
test("missing server key selects demo mode and rejects live operations", async () => {
  assert.equal(
    (await (await voice(new Request("https://local/"), null)).json()).live,
    false,
  );
  assert.equal(
    (await voice(new Request("https://local/", { method: "POST" }), null))
      .status,
    503,
  );
});
test("extraction asks for missing amounts and accepts balance queries without an amount", async (t) => {
  const parsed = {
    type: "udhaar",
    customer_name: "Ramesh",
    amount_inr: null,
    confidence: 0.98,
    needs_clarification: false,
    note: "",
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(parsed) } }],
    }),
  );
  async function extract() {
    return (
      await voice(
        new Request("https://local/", {
          method: "POST",
          body: JSON.stringify({ action: "extract", text: "Ramesh" }),
        }),
        "test",
      )
    ).json();
  }
  assert.equal((await extract()).needs_clarification, true);
  parsed.type = "query";
  assert.equal((await extract()).needs_clarification, false);
  parsed.confidence = 0.3;
  assert.equal((await extract()).needs_clarification, true);
});
