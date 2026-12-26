// Browser dictation supplies text but no structured fields. Parse each clause
// independently so an amount or customer never leaks into another transaction.
const numberWords = {
  पाचशे: 500,
  "पाँच सौ": 500,
  "पांच सौ": 500,
  "पाच शे": 500,
  चारशे: 400,
  "चार सौ": 400,
  दोनशे: 200,
  "दो सौ": 200,
  "एक हजार": 1000,
  "एक हज़ार": 1000,
  "एक हजार दोनशे": 1200,
  "paanch sau": 500,
  "char sau": 400,
  "chaar sau": 400,
  "ek hazaar": 1000,
};
const spokenNumber = new RegExp(
  "(?<![\\p{L}\\p{M}])(" +
    Object.keys(numberWords)
      .sort((a, b) => b.length - a.length)
      .join("|") +
    ")(?![\\p{L}\\p{M}])",
  "giu",
);
const conjunction = /\s+(?:आणि|और|aani|aur|and)\s+/iu;
function amounts(text) {
  const normalized = text
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(spokenNumber, (w) => String(numberWords[w.toLowerCase()]));
  return (normalized.match(/\d+(?:,\d{2,3})*(?:\.\d+)?/g) || []).map((n) =>
    n.replaceAll(",", ""),
  );
}
export function dictatedFields(transcript) {
  const values = amounts(transcript);
  const text = transcript.trim();
  const name =
    text.match(
      /^([\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+){0,2}?)\s+(?:ko|ne|la|को|ने|ला)(?=\s|₹|\d)/iu,
    ) ||
    text.match(
      /^([\p{L}\p{M}]+?(?:\s+[\p{L}\p{M}]+?){0,2})(?:ला|ने)(?=\s|₹|\d)/u,
    );
  const payment =
    /payment|paid|repaid|भुगतान|जमा|वापस|वापिस|परत|दे दिए|de diye|पैसे मिळाले/i.test(
      text,
    );
  const expense = /expense|kharch|खर्च/i.test(text);
  const credit = /udhaar|udhar|उधार|उधारी|credit/i.test(text);
  const type =
    [payment, expense, credit].filter(Boolean).length === 1
      ? payment
        ? "payment"
        : expense
          ? "expense"
          : "udhaar"
      : "";
  return {
    transcript,
    customer_name: name?.[1]?.trim() || "",
    amount_inr: values.length === 1 ? values[0] : "",
    type,
    note: "",
  };
}
export function dictatedVisit(transcript) {
  const clauses = transcript.trim().split(conjunction);
  if (clauses.length === 1) return [dictatedFields(transcript)];
  const rows = clauses.map(dictatedFields);
  // A conjunction can also join names or parts of a number.
  return rows.every((r) => r.type || r.amount_inr)
    ? rows.map((r) => ({ ...r, transcript }))
    : [dictatedFields(transcript)];
}
