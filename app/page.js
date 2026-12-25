"use client";
import { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  LayoutGrid,
  UsersRound,
  ChartNoAxesColumn,
  Plus,
  Mic,
  Square,
  Keyboard,
  ArrowDownLeft,
  ArrowUpRight,
  ShoppingBag,
  CalendarDays,
  BookMarked,
  ChevronRight,
  AudioLines,
  Search,
  Volume2,
  Copy,
  MessageCircle,
  X,
  Menu,
  Check,
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";
import {
  labels,
  langs,
  examples,
  money,
  keyName,
  emptyEntry,
  demoRows,
  stats,
  validAmount,
} from "../lib/ledger.mjs";

import { openLedger, cloudStorage } from "../lib/repository.mjs";
const icons = {
  udhaar: ArrowUpRight,
  payment: ArrowDownLeft,
  expense: ShoppingBag,
};
const pages = [
  ["Counter", LayoutGrid],
  ["Transactions", BookOpen],
  ["Customers", UsersRound],
  ["Day summary", ChartNoAxesColumn],
];
const clock = (d) =>
  new Date(d).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
async function api(data) {
  const form = data instanceof FormData;
  const res = await fetch("/api/voice", {
    method: "POST",
    headers: form ? {} : { "Content-Type": "application/json" },
    body: form ? data : JSON.stringify(data),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Voice service unavailable.");
  return result;
}
function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="dialogHead">
        <h2>{title}</h2>
        <button className="icon" onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function LedgerArt() {
  return (
    <div className="art" aria-hidden="true">
      <div className="halo" />
      <div className="book">
        <div className="binding" />
        <div className="bookLabel">
          <BookOpen size={22} />
          <b>बही खाता</b>
          <i>HISAAB • LEDGER</i>
        </div>
        <div className="ribbon" />
      </div>
      <div className="pencil" />
    </div>
  );
}
export default function Counter() {
  const [rows, setRows] = useState([]),
    [ready, setReady] = useState(false),
    [live, setLive] = useState(false),
    [lang, setLang] = useState("hi-IN"),
    [voices, setVoices] = useState([]);
  const [page, setPage] = useState("Counter"),
    [customer, setCustomer] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [menu, setMenu] = useState(false);
  const [modal, setModal] = useState(""),
    [draft, setDraft] = useState(emptyEntry),
    [msg, setMsg] = useState(""),
    [translated, setTranslated] = useState(""),
    [busy, setBusy] = useState(false),
    [recording, setRecording] = useState(false),
    [details, setDetails] = useState("");
  const repository = useRef(null),
    writing = useRef(false),
    recordEpoch = useRef(0);
  const recorder = useRef(null),
    timer = useRef(null),
    audio = useRef(null),
    epoch = useRef(0);
  const { totals, people } = stats(rows);
  const person = people.find((p) => p.key === customer);
  const pending = people.filter((p) => p.cents > 0);
  useEffect(() => {
    let active = true;
    openLedger()
      .then((repo) => {
        if (active) {
          repository.current = repo;
          setRows(repo.entries);
          setReady(true);
        }
      })
      .catch(() => {
        if (active)
          setMsg(
            "Unable to open the ledger. Check your storage settings or connection and reload.",
          );
      });
    fetch("/api/voice")
      .then((r) => r.json())
      .then((r) => setLive(r.live))
      .catch(() =>
        setMsg(
          "Voice service offline. Samples and manual entry are available.",
        ),
      );
    const update = () => setVoices(window.speechSynthesis?.getVoices() || []);
    update();
    window.speechSynthesis?.addEventListener("voiceschanged", update);
    return () => {
      active = false;
      window.speechSynthesis?.removeEventListener("voiceschanged", update);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      clearTimeout(timer.current);
    };
  }, []);
  async function persist(next) {
    if (!repository.current || writing.current) return false;
    writing.current = true;
    try {
      await repository.current.save(next);
      setRows(next);
      return true;
    } catch (e) {
      setMsg(e.message || "Unable to save. Please retry.");
      return false;
    } finally {
      writing.current = false;
    }
  }
  function stopAudio() {
    epoch.current++;
    audio.current?.pause();
    window.speechSynthesis?.cancel();
  }
  function close() {
    stopAudio();
    setModal("");
    setBusy(false);
    setTranslated("");
    setDetails("");
  }
  function cancelRecord() {
    recordEpoch.current++;
    clearTimeout(timer.current);
    const r = recorder.current;
    if (r?.state === "recording") r.stop();
    r?.stream.getTracks().forEach((t) => t.stop());
    setRecording(false);
    setBusy(false);
  }
  function nav(next) {
    cancelRecord();
    close();
    setPage(next);
    setCustomer("");
    setSearch("");
    setFilter("all");
    setMenu(false);
    setMsg("");
  }
  function manual(preset = {}) {
    close();
    setMsg("");
    setDraft({ ...emptyEntry(), ...preset });
    setModal("edit");
  }
  useEffect(() => {
    if (live) {
      try {
        const saved = localStorage.getItem("hisaabbolo-language");
        if (Object.hasOwn(langs, saved)) setLang(saved);
      } catch {}
    }
  }, [live]);
  const selectedVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(lang.slice(0, 2)),
  );
  async function localize(english, hindi, speak = true, demoClip = false) {
    stopAudio();
    const id = epoch.current;
    try {
      const line = live
        ? (await api({ action: "translate", text: english, language: lang }))
            .text
        : hindi;
      if (epoch.current !== id) return;
      setTranslated(line);
      if (!speak) return;
      if (live || demoClip) {
        const src = live
          ? "data:audio/wav;base64," +
            (await api({ action: "speak", text: line, language: lang })).audio
          : "/demo-confirmation.mp3";
        if (epoch.current !== id) return;
        audio.current = new Audio(src);
        await audio.current.play();
      } else if (selectedVoices.length) {
        const utter = new SpeechSynthesisUtterance(line);
        utter.voice = selectedVoices[0];
        utter.lang = lang;
        window.speechSynthesis.speak(utter);
      } else
        setMsg(
          "Hindi voice unavailable on this device. Read the confirmation below.",
        );
    } catch {
      if (epoch.current === id)
        setMsg(
          "Audio or translation unavailable. Check the written details and try replay.",
        );
    }
  }
  function confirmEntry(entry) {
    setDraft(entry);
    setModal("confirm");
    setTranslated("");
    const n = entry.customer_name || "",
      a = entry.amount_inr,
      t = entry.type;
    localize(
      n + " " + labels[t] + ", " + a + " rupees. Is this correct?",
      n +
        " " +
        a +
        " रुपये " +
        { udhaar: "उधार दिए", payment: "भुगतान मिला", expense: "खर्च हुए" }[t] +
        "। सही है?",
      true,
      !live && n === "Ramesh" && Number(a) === 500 && t === "udhaar",
    );
  }
  function summarize() {
    const top = [...pending]
      .sort((a, b) => b.cents - a.cents)
      .slice(0, 3)
      .map((p) => p.name + " " + money(p.cents / 100))
      .join(", ");
    return [
      "Credit given " +
        money(totals.udhaar) +
        ", payments received " +
        money(totals.payment) +
        ", expenses " +
        money(totals.expense) +
        ". Pending: " +
        (top || "none"),
      "आज उधार " +
        money(totals.udhaar) +
        ", भुगतान " +
        money(totals.payment) +
        ", खर्च " +
        money(totals.expense) +
        "। बाकी: " +
        (top || "शून्य"),
    ];
  }
  function result(entry) {
    if (entry.needs_clarification) {
      if (["query", "summary"].includes(entry.type)) {
        setModal("");
        setMsg(entry.clarification_question + " Please try again.");
        return;
      }
      manual(entry);
      setDetails(entry.clarification_question);
      return;
    }
    if (entry.type === "summary") {
      nav("Day summary");
      localize(...summarize());
      return;
    }
    if (entry.type === "query") {
      const p = people.find((p) => p.key === keyName(entry.customer_name));
      nav("Customers");
      if (!p) {
        setMsg("No customer found for " + entry.customer_name + ".");
        return;
      }
      setCustomer(p.key);
      const recent = rows
        .filter(
          (row) =>
            row.type !== "expense" && keyName(row.customer_name) === p.key,
        )
        .slice(0, 2);
      const recentEnglish = recent
        .map((row) => labels[row.type] + " " + money(row.amount_inr))
        .join(", ");
      const recentHindi = recent
        .map(
          (row) =>
            (row.type === "udhaar" ? "उधार " : "भुगतान ") +
            money(row.amount_inr),
        )
        .join(", ");
      localize(
        p.name +
          " has " +
          money(Math.abs(p.cents / 100)) +
          (p.cents < 0 ? " in advance." : " pending.") +
          " Recent entries: " +
          recentEnglish,
        p.name +
          " " +
          money(Math.abs(p.cents / 100)) +
          (p.cents < 0 ? " अग्रिम।" : " बाकी।") +
          " हाल की एंट्री: " +
          recentHindi,
      );
      return;
    }
    confirmEntry(entry);
  }
  async function record() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (!live) {
      setModal("samples");
      return;
    }
    const current = ++recordEpoch.current;
    let stream;
    try {
      setBusy(true);
      setMsg("");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (current !== recordEpoch.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream),
        parts = [];
      recorder.current = r;
      r.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      r.onstop = async () => {
        clearTimeout(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        if (current !== recordEpoch.current) return;
        setRecording(false);
        setBusy(true);
        let transcript = "";
        try {
          const form = new FormData();
          form.set(
            "file",
            new Blob(parts, { type: r.mimeType }),
            r.mimeType.includes("mp4") ? "entry.mp4" : "entry.webm",
          );
          ({ transcript } = await api(form));
          if (current !== recordEpoch.current) return;
          const entry = await api({ action: "extract", text: transcript });
          if (current !== recordEpoch.current) return;
          result({ ...entry, transcript });
        } catch (e) {
          if (current === recordEpoch.current) {
            manual({ transcript });
            setDetails(e.message);
          }
        } finally {
          if (current === recordEpoch.current) setBusy(false);
        }
      };
      r.start();
      setRecording(true);
      setBusy(false);
      timer.current = setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 25000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setBusy(false);
      manual();
      setDetails(
        "Microphone unavailable. Allow microphone access or enter the details here.",
      );
    }
  }
  async function save() {
    const row = {
      ...draft,
      id: draft.id || crypto.randomUUID(),
      date: draft.date || new Date().toISOString(),
      amount_inr: Number(draft.amount_inr),
      customer_name: draft.type === "expense" ? "" : draft.customer_name.trim(),
    };
    const existing = rows.some((r) => r.id === row.id);
    const next = existing
      ? rows.map((r) => (r.id === row.id ? row : r))
      : [row, ...rows];
    if (await persist(next)) {
      close();
      setMsg("Entry saved. Your ledger is up to date.");
    }
  }
  function openPerson(p) {
    nav("Customers");
    setCustomer(p.key);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("Copied to clipboard.");
    } catch {
      setMsg("Select the text and copy it manually.");
    }
  }
  const day = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });
  const metrics = [
    ["udhaar", "Udhaar given", ArrowUpRight],
    ["payment", "Collected", ArrowDownLeft],
    ["expense", "Expenses", ShoppingBag],
  ];
  function entryList(list) {
    return list.length ? (
      <div className="entries">
        {list.map((r) => {
          const Icon = icons[r.type];
          return (
            <button
              className="entry"
              key={r.id}
              onClick={() => {
                setDraft(r);
                setModal("detail");
              }}
            >
              <span className={"tile " + r.type}>
                <Icon size={19} />
              </span>
              <span className="ename">
                <strong>{r.customer_name || r.note || "Shop expense"}</strong>
                <small>
                  {labels[r.type]} · {clock(r.date)}
                </small>
              </span>
              <b className={"amount " + r.type}>{money(r.amount_inr)}</b>
              <ChevronRight size={15} />
            </button>
          );
        })}
      </div>
    ) : (
      <p className="empty">No entries here yet.</p>
    );
  }
  function customerList(list) {
    return list.length ? (
      list.map((p) => (
        <button key={p.key} className="person" onClick={() => openPerson(p)}>
          <span className="avatar">{p.name.slice(0, 1)}</span>
          <span className="ename">
            <strong>{p.name}</strong>
            <small>
              {p.count} {p.count === 1 ? "entry" : "entries"}
            </small>
          </span>
          <strong>
            {money(Math.abs(p.cents / 100))}
            {p.cents < 0 ? " advance" : ""}
          </strong>
          <ChevronRight size={16} />
        </button>
      ))
    ) : (
      <p className="empty">No matching customers.</p>
    );
  }
  const suggestedPeople =
    draft.customer_name &&
    !people.some((p) => p.key === keyName(draft.customer_name))
      ? people
          .filter((p) => {
            const candidate = keyName(draft.customer_name);
            return (
              candidate.length >= 3 &&
              (p.key.startsWith(candidate.slice(0, 3)) ||
                candidate.startsWith(p.key.slice(0, 3)))
            );
          })
          .slice(0, 3)
      : [];
  const sample = rows.some((r) => r.fictional);
  return (
    <div className="shell">
      <aside className={menu ? "open" : ""}>
        <div className="brand">
          <span>
            <BookOpen />
          </span>
          Hisaab<i>Bolo</i>
        </div>
        <div className="navlabel">WORKSPACE</div>
        <nav>
          {pages.map(([n, I]) => (
            <button
              key={n}
              className={page === n ? "active" : ""}
              onClick={() => nav(n)}
            >
              <I size={19} />
              {n}
            </button>
          ))}
        </nav>
        <div className="sideEnd">
          <button
            onClick={() => {
              setMenu(false);
              setModal("settings");
            }}
          >
            <SlidersHorizontal size={18} />
            Ledger settings
          </button>
          <div className="shop">
            <span className="shopicon">
              <ShoppingBag size={20} />
            </span>
            <div>
              <strong>My kirana</strong>
              <small>
                {cloudStorage ? "Cloud workspace" : "Local workspace"}
              </small>
            </div>
          </div>
        </div>
      </aside>
      {menu && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setMenu(false)}
        />
      )}
      <main>
        <header>
          <div className="crumb">
            <button
              className="icon mobile"
              aria-label="Open navigation"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </button>
            <BookMarked size={17} /> Workspace <span>/</span>
            <b>{page}</b>
          </div>
          <button className="mode" onClick={() => setModal("settings")}>
            <span />
            {live ? "Sarvam connected" : "Demo mode"}
          </button>
        </header>
        <div className="content">
          <div className="pageHead">
            <div>
              <div className="date">
                <CalendarDays size={14} />
                {ready ? day + " · IST" : "Shop counter"}
              </div>
              <h1>
                {person
                  ? person.name
                  : page === "Counter"
                    ? "Dukaan counter"
                    : page}
              </h1>
            </div>
            <button
              className="dark"
              disabled={!ready || recording || busy}
              onClick={() => manual()}
            >
              <Plus size={18} />
              Add entry
            </button>
          </div>
          {msg && (
            <div className="notice" role="status">
              {msg}
              <button
                className="icon"
                onClick={() => setMsg("")}
                aria-label="Dismiss"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {page === "Counter" && (
            <>
              <section className="hero">
                <div>
                  <div className="eyebrow">
                    <AudioLines size={17} />
                    VOICE ENTRY
                  </div>
                  <h2>Bolo, hisaab ho gaya.</h2>
                  <p>
                    Speak a sale, payment or expense.
                    <br />
                    Check the details before you save.
                  </p>
                  <div className="heroActions">
                    <button onClick={record} disabled={!ready || busy}>
                      {recording ? <Square size={17} /> : <Mic size={18} />}{" "}
                      {recording
                        ? "Stop recording"
                        : busy
                          ? "Processing…"
                          : live
                            ? "Record entry"
                            : "Try voice demo"}
                    </button>
                    {recording || busy ? (
                      <button onClick={cancelRecord}>
                        <X size={18} />
                        Cancel
                      </button>
                    ) : (
                      <button onClick={() => manual()}>
                        <Keyboard size={18} />
                        Type instead
                      </button>
                    )}
                  </div>
                </div>
                <LedgerArt />
              </section>
              <div className="sectionTitle">
                <h2>Today’s overview</h2>
                {sample && <span className="sample">Fictional demo data</span>}
              </div>
              <div className="metrics">
                {metrics.map(([k, n, I]) => (
                  <article key={k}>
                    <span className={"tile " + k}>
                      <I size={19} />
                    </span>
                    <span>{n}</span>
                    <b>{money(totals[k])}</b>
                  </article>
                ))}
              </div>
              <div className="columns">
                <section className="panel">
                  <div className="panelhead">
                    <h2>Recent entries</h2>
                    <button
                      className="link"
                      onClick={() => nav("Transactions")}
                    >
                      View all
                    </button>
                  </div>
                  {entryList(rows.slice(0, 4))}
                </section>
                <section className="panel">
                  <div className="panelhead">
                    <h2>Pending balances</h2>
                    <UsersRound size={18} />
                  </div>
                  {customerList(pending.slice(0, 4))}
                </section>
              </div>
            </>
          )}
          {page === "Transactions" && (
            <section className="panel">
              <div className="panelhead">
                <h2>Ledger entries</h2>
                <select
                  aria-label="Filter entries"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All types</option>
                  {Object.entries(labels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              {entryList(
                rows.filter((r) => filter === "all" || r.type === filter),
              )}
            </section>
          )}
          {page === "Customers" && !person && (
            <section className="panel">
              <div className="panelhead">
                <h2>Customer ledger</h2>
                <label className="search">
                  <Search size={16} />
                  <input
                    placeholder="Find customer"
                    aria-label="Find customer"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              {customerList(
                people.filter((p) => p.key.includes(keyName(search))),
              )}
            </section>
          )}
          {page === "Customers" && person && (
            <>
              <button
                className="link"
                onClick={() => {
                  setCustomer("");
                  setTranslated("");
                }}
              >
                All customers
              </button>
              <section className="panel balance">
                <span>{person.cents < 0 ? "Advance" : "Pending balance"}</span>
                <h2>{money(Math.abs(person.cents / 100))}</h2>
                <div className="actions">
                  <button
                    className="dark"
                    onClick={() =>
                      manual({ customer_name: person.name, type: "payment" })
                    }
                  >
                    <Plus size={16} />
                    Record payment
                  </button>
                  {person.cents > 0 && (
                    <button
                      onClick={() => {
                        setModal("reminder");
                        setTranslated("");
                        localize(
                          "Hello " +
                            person.name +
                            ", your pending balance is " +
                            money(person.cents / 100) +
                            ". Please pay when convenient. Thank you.",
                          "नमस्ते " +
                            person.name +
                            " जी, आपका " +
                            money(person.cents / 100) +
                            " बाकी है। सुविधा होने पर दे दीजिए। धन्यवाद।",
                          false,
                        );
                      }}
                    >
                      <MessageCircle size={16} />
                      Draft reminder
                    </button>
                  )}
                </div>
              </section>
              <section className="panel">
                <div className="panelhead">
                  <h2>Customer history</h2>
                </div>
                {entryList(
                  rows.filter(
                    (r) =>
                      r.type !== "expense" &&
                      keyName(r.customer_name) === person.key,
                  ),
                )}
              </section>
            </>
          )}
          {page === "Day summary" && (
            <>
              <section className="panel balance">
                <h2>Today at the counter</h2>
                {metrics.map(([k, n]) => (
                  <div className="summaryrow" key={k}>
                    {n}
                    <b>{money(totals[k])}</b>
                  </div>
                ))}
                <div className="summaryrow">
                  Net cash movement{" "}
                  <b>{money(totals.payment - totals.expense)}</b>
                </div>
                <div className="actions">
                  <button
                    className="dark"
                    onClick={() => localize(...summarize())}
                  >
                    <Volume2 size={18} />
                    Sunao
                  </button>
                  <button onClick={() => copy(summarize()[0])}>
                    <Copy size={16} />
                    Copy report
                  </button>
                </div>
                {translated && <p>{translated}</p>}
              </section>
              <section className="panel">
                <div className="panelhead">
                  <h2>Top pending balances</h2>
                </div>
                {customerList(
                  [...pending].sort((a, b) => b.cents - a.cents).slice(0, 5),
                )}
              </section>
            </>
          )}
        </div>
      </main>
      {modal && (
        <Dialog
          close={close}
          title={
            {
              samples: "Try a voice example",
              edit: "Entry details",
              confirm: "Confirm this entry",
              detail: "Ledger entry",
              settings: "Ledger settings",
              reminder: "Payment reminder",
              clear: "Clear this ledger?",
              delete: "Delete entry?",
            }[modal]
          }
        >
          {modal === "samples" && (
            <>
              <p>
                Mock voice mode uses fictional transcripts. Choose a phrase to
                try the ledger.
              </p>
              {examples.map(
                ([transcript, type, customer_name, amount_inr, note]) => (
                  <button
                    className="example"
                    key={type}
                    onClick={() =>
                      result({
                        type,
                        customer_name,
                        amount_inr,
                        note,
                        transcript,
                        fictional: true,
                      })
                    }
                  >
                    <Mic size={17} />
                    {transcript}
                  </button>
                ),
              )}
            </>
          )}
          {modal === "edit" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  validAmount(draft.amount_inr) &&
                  (draft.type === "expense" || draft.customer_name.trim())
                )
                  confirmEntry(draft);
              }}
            >
              {details && <p>{details}</p>}
              <label>
                Entry type
                <select
                  value={draft.type}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                >
                  {Object.entries(labels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {draft.type !== "expense" && (
                <label>
                  Customer name
                  <input
                    required
                    maxLength={80}
                    list="names"
                    value={draft.customer_name || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, customer_name: e.target.value })
                    }
                  />
                  <datalist id="names">
                    {people.map((p) => (
                      <option key={p.key}>{p.name}</option>
                    ))}
                  </datalist>
                </label>
              )}
              <label>
                Amount (₹)
                <input
                  type="number"
                  required
                  min=".01"
                  max="999999999"
                  step=".01"
                  value={draft.amount_inr ?? ""}
                  onChange={(e) =>
                    setDraft({ ...draft, amount_inr: e.target.value })
                  }
                />
              </label>
              <label>
                Note
                <input
                  maxLength={240}
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                />
              </label>
              <button className="dark" type="submit">
                Review entry
              </button>
            </form>
          )}
          {["confirm", "detail"].includes(modal) && (
            <>
              <p>
                {labels[draft.type]} · {draft.customer_name || "Shop"}{" "}
                {draft.customer_name &&
                !people.some((p) => p.key === keyName(draft.customer_name))
                  ? " · New customer"
                  : ""}
              </p>
              {modal === "confirm" && suggestedPeople.length > 0 && (
                <div>
                  <small>Similar names in this ledger</small>
                  {suggestedPeople.map((p) => (
                    <button
                      key={p.key}
                      onClick={() =>
                        confirmEntry({ ...draft, customer_name: p.name })
                      }
                    >
                      Use {p.name} · {money(p.cents / 100)}
                    </button>
                  ))}
                </div>
              )}
              <h3>{money(Number(draft.amount_inr))}</h3>
              {draft.note && <p>{draft.note}</p>}
              {draft.transcript && (
                <blockquote>“{draft.transcript}”</blockquote>
              )}
              {draft.fictional && <small>Fictional demo entry</small>}
              {modal === "confirm" && (
                <>
                  <p>{translated}</p>
                  <button onClick={() => confirmEntry(draft)}>
                    <Volume2 size={17} />
                    Replay confirmation
                  </button>
                </>
              )}
              <div className="actions">
                {modal === "confirm" && (
                  <button className="dark" onClick={save}>
                    <Check size={17} />
                    Save entry
                  </button>
                )}
                <button
                  onClick={() => {
                    stopAudio();
                    setModal("edit");
                  }}
                >
                  Edit
                </button>
                {modal === "detail" && (
                  <button onClick={() => setModal("delete")}>
                    Delete entry
                  </button>
                )}
              </div>
            </>
          )}
          {modal === "delete" && (
            <>
              <p>
                Delete this {money(draft.amount_inr)} entry and recalculate the
                balance?
              </p>
              <button
                className="dark"
                onClick={async () => {
                  if (await persist(rows.filter((r) => r.id !== draft.id)))
                    close();
                }}
              >
                Confirm deletion
              </button>
            </>
          )}
          {modal === "reminder" && (
            <>
              <p>{translated || "Preparing reminder…"}</p>
              {translated && (
                <div className="actions">
                  <button onClick={() => copy(translated)}>
                    <Copy size={16} />
                    Copy
                  </button>
                  <a
                    className="dark"
                    href={
                      "https://wa.me/?text=" + encodeURIComponent(translated)
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open WhatsApp
                  </a>
                </div>
              )}
            </>
          )}
          {modal === "settings" && (
            <>
              <p>
                {live
                  ? "Sarvam processes short recordings and speaks confirmations."
                  : "Demo mode uses fictional sample transcripts and a recorded Hindi sample. Other read-backs use an available device voice."}
              </p>
              <label>
                Confirmation & reminder language
                <select
                  value={lang}
                  onChange={(e) => {
                    setLang(e.target.value);
                    try {
                      localStorage.setItem(
                        "hisaabbolo-language",
                        e.target.value,
                      );
                    } catch {}
                  }}
                >
                  {Object.entries(langs)
                    .filter(([k]) => live || k === "hi-IN")
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                {cloudStorage
                  ? "This browser has a private Supabase ledger."
                  : "Entries are stored in this browser."}{" "}
                {sample ? "This ledger includes fictional demo data." : ""}
              </p>
              <div className="actions">
                <button
                  onClick={async () => {
                    const fixtures = demoRows().filter(
                      (d) => !rows.some((r) => r.id === d.id),
                    );
                    if (await persist([...rows, ...fixtures])) close();
                  }}
                >
                  <RotateCcw size={16} />
                  Load demo data
                </button>
                <button onClick={() => setModal("clear")}>Clear ledger</button>
              </div>
            </>
          )}
          {modal === "clear" && (
            <>
              <p>This removes every entry in this ledger.</p>
              <button
                className="dark"
                onClick={async () => {
                  if (await persist([])) {
                    close();
                    setCustomer("");
                  }
                }}
              >
                Clear all entries
              </button>
            </>
          )}
          {msg && <small role="status">{msg}</small>}
        </Dialog>
      )}
    </div>
  );
}
