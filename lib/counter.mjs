import {
  customerType,
  dateKey,
  keyName,
  money,
  validAmount,
} from "./ledger.mjs";
import { words } from "./languages.mjs";
export const cents = (v) => Math.round(Number(v) * 100);
export function matches(name, people, profiles) {
  const key = keyName(name || "");
  if (!key) return [];
  const exact = people.filter(
    (p) => p.key === key || keyName(profiles[p.key]?.alias || "") === key,
  );
  return exact.length
    ? exact
    : people.filter(
        (p) => p.key.startsWith(key + " ") || p.key.startsWith(key + " ·"),
      );
}
export function confirmRows(current, incoming) {
  if (
    !incoming.length ||
    incoming.some(
      (r) =>
        !r.id ||
        !validAmount(r.amount_inr) ||
        (!customerType(r.type) &&
          !["cashsale", "withdrawal", "expense"].includes(r.type)) ||
        (customerType(r.type) && !r.customer_name?.trim()),
    )
  )
    throw Error("Check each name, entry type and amount.");
  const ids = new Set(current.map((r) => r.id));
  return [
    ...incoming
      .filter((r) => !ids.has(r.id) && ids.add(r.id))
      .map((r) => ({ ...r, amount_inr: Number(r.amount_inr) })),
    ...current,
  ];
}
export function statement(rows, name, lang) {
  const w = words(lang);
  let balance = 0;
  const lines = rows
    .filter(
      (r) => customerType(r.type) && keyName(r.customer_name) === keyName(name),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => {
      const change = cents(r.amount_inr) * (r.type === "payment" ? -1 : 1);
      balance += change;
      return [
        new Date(r.date).toLocaleDateString(lang, { timeZone: "Asia/Kolkata" }),
        w[r.type],
        (change < 0 ? "−" : "+") + money(Math.abs(change) / 100),
        "=",
        money(balance / 100),
      ].join("  ");
    });
  return [
    w.statement + " · " + name,
    ...lines,
    w[balance < 0 ? "advance" : "closing"] +
      " " +
      money(Math.abs(balance) / 100),
  ].join("\n");
}
export function reminder(name, balance, lang) {
  const w = words(lang);
  return (
    w.hello +
    " " +
    name +
    ", " +
    w.owed +
    " " +
    money(balance) +
    ". " +
    w.please
  );
}
export function reconcile(rows, day, opening, counted) {
  let movement = 0,
    unknown = 0;
  for (const r of rows.filter((r) => dateKey(r.date) === day)) {
    if (!["payment", "expense", "cashsale", "withdrawal"].includes(r.type))
      continue;
    if (r.tender === "upi") continue;
    if (!r.tender && !["cashsale", "withdrawal"].includes(r.type)) {
      unknown++;
      continue;
    }
    movement +=
      cents(r.amount_inr) *
      (["expense", "withdrawal"].includes(r.type) ? -1 : 1);
  }
  const expected = cents(opening) + movement;
  return {
    expected: expected / 100,
    difference: (cents(counted) - expected) / 100,
    unknown,
  };
}
