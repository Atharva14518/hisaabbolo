"use client";
import { useState, useEffect, useRef } from "react";
import {
  dateKey,
  labels,
  langs,
  money,
  validAmount,
  customerType,
} from "../../lib/ledger.mjs";
import { statement, reconcile, matches, cents } from "../../lib/counter.mjs";
import { words } from "../../lib/languages.mjs";
import { draftStore } from "../../lib/drafts.mjs";
export function Language({ value, onChange, label = "Customer language" }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(langs).map(([k, n]) => (
          <option key={k} value={k}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}
export function CustomerTools({ person, rows, profile, save, lang, copy }) {
  const [alias, setAlias] = useState(profile.alias || ""),
    [show, setShow] = useState(false);
  const second = profile.language || lang,
    first = second === lang ? "en-IN" : lang,
    firstText = statement(rows, person.name, first),
    secondText = statement(rows, person.name, second);
  return (
    <section className="panel workpanel">
      <h2>Why {money(Math.abs(person.cents / 100))}?</h2>
      <pre>{firstText}</pre>
      <div className="formgrid">
        <Language
          value={second}
          onChange={(language) => save({ ...profile, language })}
        />
        <label>
          Spoken nickname
          <input
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            maxLength={70}
          />
        </label>
      </div>
      <div className="actions">
        <button onClick={() => save({ ...profile, alias: alias.trim() })}>
          Save nickname
        </button>
        <button onClick={() => setShow(!show)}>Bilingual statement</button>
      </div>
      {show && (
        <>
          <pre lang={second}>{secondText}</pre>
          <div className="actions">
            <button onClick={() => copy(firstText + "\n\n" + secondText)}>
              Copy statement
            </button>
            <a
              className="dark"
              href={
                "https://wa.me/?text=" +
                encodeURIComponent(firstText + "\n\n" + secondText)
              }
              target="_blank"
              rel="noreferrer"
            >
              Share statement
            </a>
          </div>
        </>
      )}
    </section>
  );
}
export function Followups({ people, profiles, update, manual, open }) {
  const [name, setName] = useState(""),
    [when, setWhen] = useState(dateKey(Date.now())),
    [amount, setAmount] = useState("");
  const tasks = people
    .filter((p) => p.cents > 0 && profiles[p.key]?.due)
    .sort((a, b) => profiles[a.key].due.localeCompare(profiles[b.key].due));
  return (
    <section className="panel workpanel">
      <h2>Collection diary</h2>
      <form
        className="formgrid"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await update(name, {
              ...profiles[name],
              due: when,
              promise: amount,
              status: "Promised",
            })
          )
            setAmount("");
        }}
      >
        <label>
          Customer
          <select
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          >
            <option value="">Choose customer</option>
            {people
              .filter((p) => p.cents > 0)
              .map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} · {money(p.cents / 100)}
                </option>
              ))}
          </select>
        </label>
        <label>
          Follow-up date
          <input
            type="date"
            required
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
        <label>
          Promised amount (optional)
          <input
            type="number"
            min=".01"
            step=".01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <button className="dark">Schedule follow-up</button>
      </form>
      <h2>Scheduled follow-ups</h2>
      {!tasks.length && <p>No promises recorded yet.</p>}
      {tasks.map((p) => {
        const f = profiles[p.key];
        return (
          <div className="workrow" key={p.key}>
            <strong>
              {p.name} · {money(p.cents / 100)} pending
            </strong>
            <p>
              {f.due} · {f.status}
              {f.promise ? " · Promised " + money(+f.promise) : ""}
            </p>
            <div className="actions">
              <button onClick={() => open(p)}>View account & reminder</button>
              <button
                onClick={() => update(p.key, { ...f, status: "Reminded" })}
              >
                Mark reminded
              </button>
              <button
                onClick={() =>
                  manual({
                    customer_name: p.name,
                    type: "payment",
                    amount_inr: f.promise || "",
                    followupKey: p.key,
                  })
                }
              >
                Record payment
              </button>
              <button
                onClick={() => update(p.key, { ...f, due: "", promise: "" })}
              >
                Dismiss
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
export function CashCheck({ live, api, rows, saved, save, manual }) {
  const today = dateKey(Date.now());
  const [opening, setOpening] = useState(saved?.opening ?? ""),
    [counted, setCounted] = useState(saved?.counted ?? "");
  const [cashState, setCashState] = useState(""),
    [notice, setNotice] = useState("");
  const mic = useRef(null),
    timer = useRef(null),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
      mic.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  async function countVoice() {
    if (cashState === "listening") {
      mic.current.stop();
      return;
    }
    setNotice("");
    setCashState("processing");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const rec = new MediaRecorder(stream),
        parts = [];
      mic.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      rec.onstop = async () => {
        clearTimeout(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        if (!mounted.current) return;
        setCashState("processing");
        try {
          const body = new FormData();
          body.set(
            "file",
            new Blob(parts, { type: rec.mimeType }),
            rec.mimeType.includes("mp4") ? "count.mp4" : "count.webm",
          );
          const { transcript } = await api(body);
          const { amount } = await api({ action: "count", text: transcript });
          if (!mounted.current) return;
          if (amount == null) throw Error();
          setCounted(String(amount));
          setNotice(
            "Heard “" + transcript + "”. Check the count before saving.",
          );
        } catch {
          if (mounted.current)
            setNotice(
              "Could not read one clear amount. Enter the count below.",
            );
        } finally {
          if (mounted.current) setCashState("");
        }
      };
      rec.start();
      setCashState("listening");
      timer.current = setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 20000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setCashState("");
      setNotice("Microphone unavailable. Enter the count below.");
    }
  }
  const report = reconcile(rows, today, opening, counted);
  return (
    <section className="panel workpanel">
      <h2>Cash drawer check</h2>
      <p>
        Cash sales and collections add to the drawer. Cash expenses and
        withdrawals reduce it. UPI is excluded.
      </p>
      <div className="actions">
        {live && (
          <button disabled={cashState === "processing"} onClick={countVoice}>
            {cashState === "listening"
              ? "Stop cash count"
              : cashState === "processing"
                ? "Processing count…"
                : "Speak counted cash"}
          </button>
        )}
        <button onClick={() => manual({ type: "cashsale" })}>
          Record cash sale
        </button>
        <button onClick={() => manual({ type: "withdrawal" })}>
          Record withdrawal
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save({ opening, counted });
        }}
      >
        <div className="formgrid">
          {[
            ["Opening cash", opening, setOpening],
            ["Cash counted", counted, setCounted],
          ].map(([n, v, f]) => (
            <label key={n}>
              {n}
              <input
                required
                min="0"
                max="999999999"
                step=".01"
                type="number"
                value={v}
                onChange={(e) => f(e.target.value)}
              />
            </label>
          ))}
        </div>
        {notice && <p role="status">{notice}</p>}
        {report.unknown > 0 && (
          <p className="notice">
            {report.unknown} payment or expense entries need a cash/UPI choice.
            Edit their payment method in Transactions before closing.
          </p>
        )}
        {opening !== "" && counted !== "" && (
          <p>
            Expected {money(report.expected)} ·{" "}
            {report.difference === 0
              ? "Drawer matches"
              : (report.difference < 0 ? "Short by " : "Over by ") +
                money(Math.abs(report.difference))}
          </p>
        )}
        <button disabled={report.unknown > 0}>Save drawer count</button>
        {saved && <small>Last saved count {money(+saved.counted)}</small>}
      </form>
    </section>
  );
}
export function Batch({
  initial,
  rows,
  people,
  profiles,
  commit,
  lang,
  speak,
}) {
  const [lines, setLines] = useState(() =>
      initial.map((r) => ({ ...r, id: r.id || crypto.randomUUID() })),
    ),
    [checked, setChecked] = useState(false);
  function patch(i, v) {
    setChecked(false);
    setLines(lines.map((r, j) => (j === i ? { ...r, ...v } : r)));
  }
  const valid =
    lines.length > 0 &&
    lines.every(
      (r) =>
        Object.hasOwn(labels, r.type) &&
        validAmount(r.amount_inr) &&
        (!customerType(r.type) || r.customer_name?.trim()) &&
        matches(r.customer_name, people, profiles).length < 2,
    );
  const balances = new Map();
  for (const r of lines.filter(
    (r) => customerType(r.type) && r.customer_name,
  )) {
    const name = r.customer_name.trim();
    const orig = people.find((p) => p.key === name.toLowerCase())?.cents || 0;
    const cur = balances.get(name) ?? orig;
    balances.set(
      name,
      cur + (r.type === "payment" ? -1 : 1) * cents(r.amount_inr || 0),
    );
  }
  return (
    <>
      <p>{lines[0]?.transcript}</p>
      {lines.map((r, i) => (
        <div key={r.id} className="workrow">
          <strong>Entry {i + 1}</strong>
          <label>
            Type
            <select
              value={r.type}
              onChange={(e) => patch(i, { type: e.target.value })}
            >
              <option value="" disabled>
                Choose type
              </option>
              {Object.entries(labels).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {customerType(r.type) && (
            <label>
              Customer
              <input
                value={r.customer_name || ""}
                onChange={(e) => patch(i, { customer_name: e.target.value })}
              />
            </label>
          )}
          {matches(r.customer_name, people, profiles).length > 1 && (
            <div>
              Choose customer{" "}
              {matches(r.customer_name, people, profiles).map((p) => (
                <button
                  key={p.key}
                  onClick={() => patch(i, { customer_name: p.name })}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          <label>
            Amount (₹)
            <input
              type="number"
              min=".01"
              step=".01"
              value={r.amount_inr ?? ""}
              onChange={(e) => patch(i, { amount_inr: e.target.value })}
            />
          </label>
          {["payment", "expense"].includes(r.type) && (
            <label>
              Method
              <select
                value={r.tender || ""}
                onChange={(e) => patch(i, { tender: e.target.value })}
              >
                <option value="">Unspecified</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
              </select>
            </label>
          )}
        </div>
      ))}
      {valid &&
        Array.from(balances, ([n, a]) => (
          <p key={n}>
            {n} · balance after save {money(a / 100)}
          </p>
        ))}
      <button
        disabled={!valid}
        onClick={() => {
          setChecked(true);
          speak(
            lines
              .map(
                (r) =>
                  r.customer_name +
                  " " +
                  labels[r.type] +
                  " " +
                  money(+r.amount_inr),
              )
              .join(". "),
            lines
              .map(
                (r) =>
                  r.customer_name +
                  " " +
                  words(lang)[r.type] +
                  " " +
                  money(+r.amount_inr),
              )
              .join(". "),
          );
        }}
      >
        Review together
      </button>{" "}
      {checked && (
        <button className="dark" onClick={() => commit(lines)}>
          Confirm & save all
        </button>
      )}
    </>
  );
}
const sampleNotebook = [
  {
    customer_name: "Ramesh",
    type: "opening",
    amount_inr: "600",
    source: "Ramesh · पिछला बाकी 600",
  },
  {
    customer_name: "Ramesh",
    type: "udhaar",
    amount_inr: "450",
    source: "Ramesh · सामान 450",
  },
  {
    customer_name: "Ramesh",
    type: "payment",
    amount_inr: "200",
    source: "Ramesh · जमा 200",
  },
];
export function Notebook({ live, lang, commit, rows }) {
  const [photo, setPhoto] = useState(""),
    [lines, setLines] = useState([]),
    [info, setInfo] = useState(""),
    [busy, setBusy] = useState(false),
    [fiction, setFiction] = useState(false);
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  function build(items, prefix) {
    return items.map((r, i) => ({
      ...r,
      id: prefix + "-" + i,
      day: r.day ?? dateKey(Date.now()),
    }));
  }
  async function upload(file) {
    if (!file) return;
    const id = ++run.current;
    setInfo("");
    setLines([]);
    setFiction(false);
    if (file.size > 4e6 || !["image/jpeg", "image/png"].includes(file.type)) {
      setInfo("Choose a JPEG or PNG below 4 MB.");
      return;
    }
    setPhoto(URL.createObjectURL(file));
    setBusy(true);
    try {
      if (!live) {
        setInfo("Manual photo review · Live Document AI needs a server key.");
        return;
      }
      const body = new FormData();
      body.set("file", file);
      body.set("language", lang);
      const res = await fetch("/api/notebook", { method: "POST", body }),
        job = await res.json();
      if (!res.ok) throw Error(job.error);
      for (let n = 0; n < 90 && id === run.current; n++) {
        await new Promise((r) => setTimeout(r, 2000));
        const resp = await fetch(
            "/api/notebook?job=" + encodeURIComponent(job.job),
          ),
          data = await resp.json();
        if (id !== run.current) return;
        if (!resp.ok) throw Error(data.error);
        if (data.entries) {
          setLines(
            build(
              data.entries.map((r) => ({
                ...r,
                type: Object.hasOwn(labels, r.type) ? r.type : "",
                amount_inr: r.amount,
                day: /^\d{4}-\d{2}-\d{2}$/.test(r.date || "") ? r.date : "",
              })),
              job.job,
            ),
          );
          setInfo(
            data.entries.length
              ? "Review every row against the photo."
              : "No rows found. Enter a row manually.",
          );
          return;
        }
        if (["failed", "rejected"].includes(data.status))
          throw Error("Document AI could not read this page.");
      }
      throw Error("Timed out. Review manually.");
    } catch (e) {
      if (id === run.current) setInfo(e.message);
    } finally {
      if (id === run.current) setBusy(false);
    }
  }
  function patch(i, v) {
    setLines(lines.map((r, j) => (i === j ? { ...r, ...v } : r)));
  }
  return (
    <section className="panel workpanel">
      <h2>Import a notebook page</h2>
      <p>
        Check each source line, date and amount. Carried balances are recorded
        separately from sales.
      </p>
      <div className="actions">
        <label>
          Notebook photo
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => upload(e.target.files[0])}
          />
        </label>
        <button
          onClick={() => {
            run.current++;
            setBusy(false);
            setPhoto("");
            setFiction(true);
            setInfo("Fictional notebook page");
            setLines(build(sampleNotebook, "demo-notebook"));
          }}
        >
          Try sample page
        </button>
      </div>
      {busy && <p role="status">Reading notebook…</p>}
      <p>{info}</p>
      <div className="bookgrid">
        <div>
          {photo && (
            <img
              src={photo}
              alt="Uploaded notebook page"
              className="sourcephoto"
            />
          )}
          {fiction && (
            <div className="paper">
              <b>बही खाता</b>
              {sampleNotebook.map((r) => (
                <p key={r.source}>{r.source}</p>
              ))}
            </div>
          )}
        </div>
        <div>
          {lines.map((r, i) => {
            const saved = rows.some((t) => t.id === r.id);
            return (
              <fieldset key={r.id} disabled={saved}>
                <legend>
                  Row {i + 1}
                  {saved ? " · Saved" : ""}
                </legend>
                <label>
                  Source line
                  <input
                    value={r.source || ""}
                    onChange={(e) => patch(i, { source: e.target.value })}
                  />
                </label>
                <label>
                  Customer
                  <input
                    value={r.customer_name || ""}
                    onChange={(e) =>
                      patch(i, { customer_name: e.target.value })
                    }
                  />
                </label>
                <label>
                  Type
                  <select
                    value={r.type}
                    onChange={(e) => patch(i, { type: e.target.value })}
                  >
                    <option value="">Choose type</option>
                    {Object.entries(labels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Entry date
                  <input
                    type="date"
                    value={r.day}
                    onChange={(e) => patch(i, { day: e.target.value })}
                  />
                </label>
                <label>
                  Amount (₹)
                  <input
                    type="number"
                    step=".01"
                    value={r.amount_inr || ""}
                    onChange={(e) => patch(i, { amount_inr: e.target.value })}
                  />
                </label>
                <button
                  disabled={
                    !r.day ||
                    !r.type ||
                    !validAmount(r.amount_inr) ||
                    (customerType(r.type) && !r.customer_name?.trim())
                  }
                  onClick={() =>
                    commit(
                      [
                        {
                          ...r,
                          date: new Date(
                            r.day + "T12:00:00+05:30",
                          ).toISOString(),
                          fictional: fiction,
                          transcript: r.source,
                          note: "Notebook row " + (i + 1),
                        },
                      ],
                      false,
                    )
                  }
                >
                  Confirm row
                </button>
                <button
                  onClick={() => setLines(lines.filter((_, j) => i !== j))}
                >
                  Skip unreadable row
                </button>
              </fieldset>
            );
          })}
        </div>
      </div>
      <button
        onClick={() =>
          setLines([
            ...lines,
            ...build(
              [{ type: "", customer_name: "", source: "", amount_inr: "" }],
              crypto.randomUUID(),
            ),
          ])
        }
      >
        Add row for review
      </button>
    </section>
  );
}
export function Drafts({ review, live, api, rows }) {
  const [list, setList] = useState([]),
    [text, setText] = useState(""),
    [info, setInfo] = useState(""),
    [rec, setRec] = useState(false),
    [working, setWorking] = useState(false);
  const recorder = useRef(null),
    timer = useRef(),
    active = useRef(true);
  async function refresh() {
    setList(await draftStore("getAll"));
  }
  async function store(data) {
    try {
      await draftStore("put", {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        ...data,
      });
      await refresh();
      setText("");
    } catch {
      setInfo("Draft could not be stored. Check device storage.");
    }
  }
  useEffect(() => {
    active.current = true;
    refresh().catch(() => setInfo("Device storage unavailable."));
    return () => {
      active.current = false;
      clearTimeout(timer.current);
      const r = recorder.current;
      if (r?.state === "recording") r.stop();
      r?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  async function record() {
    if (rec) {
      recorder.current.stop();
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream),
        chunks = [];
      recorder.current = r;
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = async () => {
        clearTimeout(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        if (active.current) {
          setRec(false);
          await store({ blob: new Blob(chunks, { type: r.mimeType }) });
        }
      };
      r.start();
      setRec(true);
      timer.current = setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 25000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setInfo("Allow microphone access or type a draft.");
    }
  }
  async function process(d) {
    setWorking(true);
    try {
      let transcript = d.text;
      if (d.blob) {
        const f = new FormData();
        f.set(
          "file",
          d.blob,
          d.blob.type.includes("mp4") ? "draft.mp4" : "draft.webm",
        );
        transcript = (await api(f)).transcript;
      }
      const entry = await api({ action: "extract", text: transcript });
      if (["query", "summary"].includes(entry.type))
        throw Error(
          "This draft is a question. Use the counter for balance queries.",
        );
      review(
        (entry.entries || [entry]).map((r, i) => ({
          ...r,
          id: d.id + "-" + i,
          transcript,
        })),
      );
    } catch (e) {
      setInfo(e.message);
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="panel workpanel">
      <h2>Offline drafts</h2>
      <p>
        These drafts stay on this device until you review them. Retain a voice
        clip here only if you want to process it later.
      </p>
      <label>
        Draft text
        <input value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="actions">
        <button
          disabled={!text.trim()}
          onClick={() => store({ text: text.trim() })}
        >
          Keep text draft
        </button>
        <button onClick={record}>
          {rec ? "Stop & retain clip" : "Record offline clip"}
        </button>
      </div>
      {info && <p role="status">{info}</p>}
      {list.map((d) => {
        const saved = rows.some((r) => r.id === d.id + "-0");
        return (
          <div className="workrow" key={d.id}>
            <strong>{d.text || "Voice draft"}</strong>
            <small>
              {saved
                ? "Confirmed"
                : d.blob
                  ? "Awaiting transcription"
                  : "Awaiting review"}
            </small>
            <div className="actions">
              {!saved && (
                <>
                  <button
                    disabled={!live || working || !navigator.onLine}
                    onClick={() => process(d)}
                  >
                    Process with Sarvam
                  </button>
                  <button
                    onClick={() =>
                      review([
                        {
                          id: d.id + "-0",
                          transcript: d.text || "Manually reviewed voice draft",
                          type: "udhaar",
                          customer_name: "",
                          amount_inr: "",
                        },
                      ])
                    }
                  >
                    Review manually
                  </button>
                </>
              )}
              {d.blob && <Clip blob={d.blob} />}
              <button
                onClick={async () => {
                  await draftStore("delete", d.id);
                  await refresh();
                }}
              >
                Discard draft
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
function Clip({ blob }) {
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return <audio controls src={url} />;
}
