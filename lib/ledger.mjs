export const labels = {
  udhaar: "Credit given",
  payment: "Payment received",
  expense: "Shop expense",
  opening: "Opening balance",
  cashsale: "Cash sale",
  withdrawal: "Cash withdrawal",
};
export const langs = {
  "hi-IN": "हिन्दी",
  "mr-IN": "मराठी",
  "bn-IN": "বাংলা",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
  "kn-IN": "ಕನ್ನಡ",
  "gu-IN": "ગુજરાતી",
  "pa-IN": "ਪੰਜਾਬੀ",
};
export const examples = [
  [
    "Ramesh ko paanch sau ka saaman udhaar diya",
    "udhaar",
    "Ramesh",
    500,
    "Groceries",
  ],
  ["Sunita ne do sau rupaye de diye", "payment", "Sunita", 200, "Payment"],
  [
    "Aaj doodh ke liye ek hazaar do sau kharcha hua",
    "expense",
    "",
    1200,
    "Milk",
  ],
  ["Ramesh ka kitna baki hai?", "query", "Ramesh", null, ""],
  ["Aaj ka hisaab batao", "summary", "", null, ""],
];
export const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value);
export const keyName = (s) =>
  s.trim().normalize("NFKC").replace(/\s+/g, " ").toLocaleLowerCase();
export const emptyEntry = () => ({
  type: "udhaar",
  customer_name: "",
  amount_inr: "",
  note: "",
  transcript: "",
});
export const dateKey = (date) =>
  new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export function demoRows() {
  const now = Date.now();
  return [
    ["Ramesh", "udhaar", 850, "Monthly groceries"],
    ["Sunita", "payment", 300, "Cash at counter"],
    ["", "expense", 240, "Milk delivery"],
    ["Meena", "udhaar", 460, "Rice and lentils"],
    ["Sunita", "udhaar", 720, "Groceries"],
  ].map(([customer_name, type, amount_inr, note], i) => ({
    id: "fiction-" + i,
    customer_name,
    type,
    amount_inr,
    note,
    transcript: "",
    fictional: true,
    date: new Date(now - i * 60000).toISOString(),
  }));
}
export function stats(rows) {
  const totals = { udhaar: 0, payment: 0, expense: 0 },
    today = dateKey(Date.now()),
    people = new Map();
  for (const row of rows) {
    const cents = Math.round(row.amount_inr * 100);
    if (dateKey(row.date) === today && Object.hasOwn(totals, row.type))
      totals[row.type] += cents;
    if (!customerType(row.type)) continue;
    const key = keyName(row.customer_name);
    const person = people.get(key) ?? {
      key,
      name: row.customer_name,
      cents: 0,
      oldest: row.date,
      count: 0,
    };
    person.cents += row.type === "payment" ? -cents : cents;
    person.oldest = person.oldest < row.date ? person.oldest : row.date;
    person.count++;
    people.set(key, person);
  }
  for (const key of Object.keys(totals)) totals[key] /= 100;
  return {
    totals,
    people: [...people.values()].sort((a, b) =>
      a.oldest.localeCompare(b.oldest),
    ),
  };
}
export function validAmount(n) {
  return (
    Number.isFinite(+n) &&
    +n > 0 &&
    +n <= 999999999 &&
    /^\d+(\.\d{1,2})?$/.test(String(n))
  );
}

export const customerType = (type) =>
  ["udhaar", "opening", "payment"].includes(type);
