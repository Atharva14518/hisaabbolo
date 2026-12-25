import test from "node:test";
import assert from "node:assert/strict";
import {
  confirmRows,
  matches,
  reconcile,
  statement,
  reminder,
} from "../lib/counter.mjs";
import { stats, dateKey, langs } from "../lib/ledger.mjs";
import { voice } from "../lib/voice.mjs";
const date = new Date().toISOString(),
  make = (id, type, amount_inr, tender) => ({
    id,
    type,
    amount_inr,
    date,
    tender,
    customer_name: "Sunita",
  });
test("mixed visit commits together and retries preserve the balance", () => {
  const initial = [make("0", "opening", 700)],
    visit = [make("1", "payment", 300, "cash"), make("2", "udhaar", 180)];
  const rows = confirmRows(initial, visit);
  assert.equal(stats(rows).people[0].cents, 58000);
  assert.equal(stats(rows).totals.udhaar, 180);
  assert.deepEqual(confirmRows(rows, visit), rows);
  assert.throws(() =>
    confirmRows(initial, [visit[0], make("3", "udhaar", null)]),
  );
  assert.equal(initial.length, 1);
});
test("cash reconciliation distinguishes cash, UPI, withdrawals and unknown methods", () => {
  const rows = [
    make("1", "payment", 40, "upi"),
    make("2", "expense", 10, "cash"),
    make("3", "cashsale", 50),
    make("4", "withdrawal", 20),
    make("5", "expense", 5),
    make("6", "opening", 900),
  ];
  assert.deepEqual(reconcile(rows, dateKey(date), 100, 125), {
    expected: 120,
    difference: 5,
    unknown: 1,
  });
});
test("similar names require disambiguation and aliases resolve a customer", () => {
  const people = ["Raju Dairy", "Raju Bus Stand"].map((name) => ({
    name,
    key: name.toLowerCase(),
  }));
  assert.equal(matches("raju", people, {}).length, 2);
  assert.equal(
    matches("Milk Uncle", people, { "raju dairy": { alias: "milk uncle" } })[0]
      .name,
    "Raju Dairy",
  );
});
test("all eight localized statements and reminders retain the exact amounts", () => {
  const rows = [make("a", "opening", 850), make("b", "payment", 200)];
  for (const lang of Object.keys(langs)) {
    const s = statement(rows, "Sunita", lang);
    assert.match(s, /₹850/);
    assert.match(s, /₹650/);
    assert.match(reminder("Sunita", 650, lang), /Sunita.*₹650/);
  }
});
test("server validates every extracted line, including an unclear second amount", async (t) => {
  const common = {
    customer_name: "Sunita",
    confidence: 0.95,
    needs_clarification: false,
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              entries: [
                { ...common, type: "payment", amount_inr: 300 },
                { ...common, type: "udhaar", amount_inr: null },
              ],
            }),
          },
        },
      ],
    }),
  );
  const res = await voice(
    new Request("https://local", {
      method: "POST",
      body: JSON.stringify({ action: "extract", text: "Two entries" }),
    }),
    "test",
  );
  const { entries } = await res.json();
  assert.equal(entries.length, 2);
  assert.equal(entries[1].needs_clarification, true);
});
