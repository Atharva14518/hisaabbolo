"use client";
import { dictatedFields, dictatedVisit } from "../lib/dictation.mjs";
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
  BellRing,
  NotebookTabs,
  Inbox,
  Wallet,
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
  customerType,
  dateKey,
} from "../lib/ledger.mjs";

import { openLedger, cloudStorage } from "../lib/repository.mjs";
import {
  Language,
  CustomerTools,
  Followups,
  CashCheck,
  Batch,
  Notebook,
  Drafts,
} from "./counter/Tools";
import { words, control } from "../lib/languages.mjs";
import { confirmRows, matches, reminder } from "../lib/counter.mjs";
const icons = {
  opening: BookMarked,
  cashsale: Wallet,
  withdrawal: ArrowUpRight,
  udhaar: ArrowUpRight,
  payment: ArrowDownLeft,
  expense: ShoppingBag,
};
const pages = [
  ["Counter", LayoutGrid],
  ["Transactions", BookOpen],
  ["Customers", UsersRound],
  ["Day summary", ChartNoAxesColumn],
  ["Follow-ups", BellRing],
  ["Notebook", NotebookTabs],
  ["Drafts", Inbox],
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
      aria-label={title}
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
  const [meta, setMeta] = useState({ profiles: {}, drawers: {} }),
    [batch, setBatch] = useState([]),
    [reason, setReason] = useState(""),
    [uiLang, setUiLang] = useState("en-IN");
  const correction = useRef(null);
  const w = words(lang),
    ui = words(uiLang),
    tr = (name) => control(uiLang, name);
  const repository = useRef(null),
    writing = useRef(false),
    recordEpoch = useRef(0);
  const recognition = useRef(null);
  const [voiceClip, setVoiceClip] = useState("");
  useEffect(
    () => () => {
      if (voiceClip) URL.revokeObjectURL(voiceClip);
    },
    [voiceClip],
  );
  const recorder = useRef(null),
    timer = useRef(null),
    audio = useRef(null),
    epoch = useRef(0);
  const { totals, people } = stats(rows);
  const person = people.find((p) => p.key === customer);
  const pending = people.filter((p) => p.cents > 0);
  useEffect(() => {
    let active = true;
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/ledger-sw.js").catch(() => {});
    openLedger()
      .then((repo) => {
        if (active) {
          repository.current = repo;
          const settings = repo.entries.find(
            (r) => r.id === "workspace-settings",
          );
          if (settings) setMeta(settings.data);
          setRows(repo.entries.filter((r) => r.id !== "workspace-settings"));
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
  async function persist(next, nextMeta = meta) {
    if (!repository.current || writing.current) return false;
    writing.current = true;
    try {
      await repository.current.save(
        Object.keys(nextMeta.profiles).length ||
          Object.keys(nextMeta.drawers).length
          ? [...next, { id: "workspace-settings", data: nextMeta }]
          : next,
      );
      setMeta(nextMeta);
      setRows(next);
      return true;
    } catch (e) {
      setMsg(e.message || "Unable to save. Please retry.");
      return false;
    } finally {
      writing.current = false;
    }
  }
  async function profile(key, v) {
    return persist(rows, { ...meta, profiles: { ...meta.profiles, [key]: v } });
  }
  function reviewBatch(items) {
    close();
    setBatch(
      items.map((r) => {
        const options = matches(r.customer_name, people, meta.profiles);
        return options.length === 1
          ? { ...r, customer_name: options[0].name }
          : r;
      }),
    );
    setModal("batch");
  }
  async function commitGroup(items, dismiss = true) {
    try {
      const prepared = items.map((r) => ({
        ...r,
        date: r.date || new Date().toISOString(),
        tender: ["cashsale", "withdrawal"].includes(r.type) ? "cash" : r.tender,
      }));
      if (await persist(confirmRows(rows, prepared))) {
        if (dismiss) close();
        setMsg("Confirmed entries saved to the ledger.");
        return true;
      }
    } catch (e) {
      setMsg(e.message);
    }
    return false;
  }
  function stopAudio() {
    epoch.current++;
    audio.current?.pause();
    window.speechSynthesis?.cancel();
  }
  function close() {
    cancelRecord();
    stopAudio();
    setModal("");
    setVoiceClip("");
    setBusy(false);
    setTranslated("");
    setDetails("");
    setReason("");
    correction.current = null;
  }
  function cancelRecord() {
    recordEpoch.current++;
    recognition.current?.abort();
    recognition.current = null;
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
    {
      try {
        setUiLang(localStorage.getItem("hisaabbolo-ui-language") || "en-IN");
        const saved = localStorage.getItem("hisaabbolo-language");
        if (Object.hasOwn(langs, saved)) setLang(saved);
      } catch {}
    }
  }, [live]);
  const selectedVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(lang.slice(0, 2)),
  );
  async function localize(
    english,
    hindi,
    speak = true,
    demoClip = false,
    language = lang,
  ) {
    stopAudio();
    const id = epoch.current;
    try {
      const line = live
        ? (await api({ action: "translate", text: english, language })).text
        : hindi;
      if (epoch.current !== id) return;
      setTranslated(line);
      if (!speak) return;
      if (live || demoClip) {
        const src = live
          ? "data:audio/wav;base64," +
            (await api({ action: "speak", text: line, language })).audio
          : "/demo-confirmation.mp3";
        if (epoch.current !== id) return;
        audio.current = new Audio(src);
        await audio.current.play();
      } else if (selectedVoices.length) {
        const utter = new SpeechSynthesisUtterance(line);
        utter.voice = selectedVoices[0];
        utter.lang = lang;
        window.speechSynthesis.speak(utter);
      } else {
        const res = await fetch("/api/demo-speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: line, language }),
        });
        if (!res.ok) throw Error();
        const src = URL.createObjectURL(await res.blob());
        if (epoch.current !== id) {
          URL.revokeObjectURL(src);
          return;
        }
        audio.current = new Audio(src);
        audio.current.onended = () => URL.revokeObjectURL(src);
        await audio.current.play();
      }
    } catch {
      if (epoch.current === id) {
        setTranslated(hindi);
        setMsg(
          "Audio or translation unavailable. Showing the local wording for review.",
        );
      }
    }
  }
  function confirmEntry(entry) {
    const options = matches(entry.customer_name, people, meta.profiles);
    if (customerType(entry.type) && options.length > 1) {
      setDraft(entry);
      setModal("chooseName");
      return;
    }
    if (options.length === 1)
      entry = { ...entry, customer_name: options[0].name };
    setDraft(entry);
    setModal("confirm");
    setTranslated("");
    const n = entry.customer_name || "",
      a = entry.amount_inr,
      t = entry.type;
    localize(
      n + " " + labels[t] + ", " + a + " rupees. Is this correct?",
      n + " " + money(Number(a)) + " · " + w[t] + ". " + w.check,
      true,
      !live &&
        lang === "hi-IN" &&
        n === "Ramesh" &&
        Number(a) === 500 &&
        t === "udhaar",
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
      [
        w.udhaar + " " + money(totals.udhaar),
        w.payment + " " + money(totals.payment),
        w.expense + " " + money(totals.expense),
        w.closing + " " + (top || money(0)),
      ].join(". "),
    ];
  }
  function result(entry) {
    if (entry.entries) {
      reviewBatch(
        entry.entries.map((r) => ({
          ...r,
          transcript: entry.transcript,
          fictional: entry.fictional,
        })),
      );
      return;
    }
    const options = matches(entry.customer_name, people, meta.profiles);
    if (entry.type === "query" && options.length > 1) {
      nav("Customers");
      setMsg("Choose the matching customer to view the balance.");
      return;
    }
    if (options.length > 1 && !["summary", "query"].includes(entry.type)) {
      reviewBatch([entry]);
      return;
    }
    if (options.length === 1)
      entry = { ...entry, customer_name: options[0].name };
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
        .map((row) => w[row.type] + " " + money(row.amount_inr))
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
          " " +
          w[p.cents < 0 ? "advance" : "closing"] +
          ". " +
          recentHindi,
      );
      return;
    }
    confirmEntry(entry);
  }
  async function record(fix = null, clipOnly = false) {
    if (recording) {
      if (recognition.current) recognition.current.stop();
      else recorder.current?.stop();
      return;
    }
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!live && !clipOnly && SpeechRecognition) {
      const id = ++recordEpoch.current;
      const session = new SpeechRecognition();
      recognition.current = session;
      session.lang = lang;
      session.interimResults = false;
      let words = "",
        failure = "";
      session.onresult = (e) => {
        words = Array.from(e.results, (r) => r[0].transcript)
          .join(" ")
          .trim();
      };
      session.onerror = (e) => {
        failure = e.error;
      };
      session.onend = () => {
        if (id !== recordEpoch.current) return;
        recognition.current = null;
        clearTimeout(timer.current);
        setRecording(false);
        if (words) {
          if (fix?.type) {
            const { amount_inr } = dictatedFields(words);
            const updated = {
              ...fix,
              amount_inr,
              previousAmount: fix.amount_inr,
              correctionTranscript: words,
            };
            if (validAmount(amount_inr)) confirmEntry(updated);
            else manual(updated);
          } else {
            const entries = dictatedVisit(words);
            const first = entries[0];
            if (entries.length > 1) reviewBatch(entries);
            else if (
              first.type &&
              validAmount(first.amount_inr) &&
              (!customerType(first.type) || first.customer_name)
            )
              confirmEntry(first);
            else {
              manual(first);
              setDetails("Check the missing details from your recording.");
            }
          }
        } else {
          setMsg(
            failure === "not-allowed"
              ? "Microphone access was denied. Allow it in your browser’s site settings and retry."
              : "Browser dictation could not transcribe this clip. Record audio below to listen back and enter the details.",
          );
        }
      };
      try {
        session.start();
        setMsg("");
        setRecording(true);
        timer.current = setTimeout(() => {
          if (recognition.current === session) session.stop();
        }, 25000);
        return;
      } catch {
        recognition.current = null;
      }
    }
    correction.current = fix?.type ? fix : null;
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
          if (!live) {
            const clip = new Blob(parts, { type: r.mimeType });
            if (!clip.size) throw Error("No audio captured.");
            manual(fix?.type ? fix : {});
            setVoiceClip(URL.createObjectURL(clip));
            setDetails(
              "Your microphone recording · Listen back and enter the details.",
            );
            return;
          }
          const form = new FormData();
          form.set(
            "file",
            new Blob(parts, { type: r.mimeType }),
            r.mimeType.includes("mp4") ? "entry.mp4" : "entry.webm",
          );
          ({ transcript } = await api(form));
          if (current !== recordEpoch.current) return;
          const prior = correction.current;
          const entry = await api({
            action: "extract",
            text: prior
              ? JSON.stringify({
                  original: {
                    type: prior.type,
                    customer_name: prior.customer_name,
                    amount_inr: prior.amount_inr,
                  },
                  spoken_correction: transcript,
                })
              : transcript,
          });
          if (current !== recordEpoch.current) return;
          result(
            prior
              ? {
                  ...prior,
                  ...entry,
                  transcript: prior.transcript,
                  correctionTranscript: transcript,
                  previousAmount: prior.amount_inr,
                }
              : { ...entry, transcript },
          );
        } catch (e) {
          if (current === recordEpoch.current) {
            manual(correction.current || { transcript });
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
      manual(fix?.type ? fix : {});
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
      customer_name: customerType(draft.type) ? draft.customer_name.trim() : "",
      tender: ["withdrawal", "cashsale"].includes(draft.type)
        ? "cash"
        : draft.tender,
    };
    const before = rows.find((r) => r.id === row.id);
    const existing = Boolean(before);
    if (existing) {
      if (!reason.trim()) {
        setMsg("Enter a correction reason.");
        return;
      }
      row.history = [
        ...(before.history || []),
        {
          at: new Date().toISOString(),
          reason,
          previous: {
            type: before.type,
            customer_name: before.customer_name,
            amount_inr: before.amount_inr,
            tender: before.tender,
            note: before.note,
            transcript: before.transcript,
          },
        },
      ];
    }
    const next = existing
      ? rows.map((r) => (r.id === row.id ? row : r))
      : [row, ...rows];
    let nextMeta = meta;
    if (row.followupKey && row.type === "payment" && !existing) {
      const f = meta.profiles[row.followupKey];
      const remaining =
        Math.max(
          0,
          Math.round(Number(f.promise || 0) * 100) -
            Math.round(row.amount_inr * 100),
        ) / 100;
      nextMeta = {
        ...meta,
        profiles: {
          ...meta.profiles,
          [row.followupKey]: {
            ...f,
            due: remaining ? f.due : "",
            promise: remaining || "",
            status: remaining ? "Part paid" : "Paid",
          },
        },
      };
    }
    if (await persist(next, nextMeta)) {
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
                <strong>{r.customer_name || r.note || labels[r.type]}</strong>
                <small>
                  {uiLang === "en-IN" ? labels[r.type] : ui[r.type]} ·{" "}
                  {clock(r.date)}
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
        <div className="navlabel">Shop ledger</div>
        <nav aria-label="Main navigation">
          {pages.map(([n, I]) => (
            <button
              key={n}
              aria-current={page === n ? "page" : undefined}
              className={page === n ? "active" : ""}
              onClick={() => nav(n)}
            >
              <I size={19} />
              {ui[n] || n}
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
            <b>{ui[page] || page}</b>
          </div>
          <div className="headcontrols">
            <select
              aria-label="App language"
              value={uiLang}
              onChange={(e) => {
                const v = e.target.value;
                setUiLang(v);
                localStorage.setItem("hisaabbolo-ui-language", v);
                if (v !== "en-IN") {
                  setLang(v);
                  localStorage.setItem("hisaabbolo-language", v);
                }
              }}
            >
              <option value="en-IN">English</option>
              {Object.entries(langs).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button className="mode" onClick={() => setModal("settings")}>
              <span />
              {live ? "Sarvam connected" : "Demo mode"}
            </button>
          </div>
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
                    ? uiLang === "en-IN"
                      ? "Dukaan counter"
                      : ui.Counter
                    : ui[page] || page}
              </h1>
            </div>
            <button
              className="dark"
              disabled={!ready || recording || busy}
              onClick={() => manual()}
            >
              <Plus size={18} />
              {tr("Add entry")}
            </button>
          </div>
          {msg && (
            <div className="notice" role="status">
              {msg}
              {!live && msg.includes("Record audio below") && (
                <button onClick={() => record(null, true)}>Record audio</button>
              )}
              <button
                className="icon"
                onClick={() => setMsg("")}
                aria-label="Dismiss"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {page === "Follow-ups" && (
            <Followups
              people={people}
              profiles={meta.profiles}
              update={profile}
              manual={manual}
              open={openPerson}
            />
          )}
          {page === "Notebook" && (
            <Notebook
              live={live}
              lang={lang}
              commit={commitGroup}
              rows={rows}
            />
          )}
          {page === "Drafts" && (
            <Drafts live={live} api={api} rows={rows} review={reviewBatch} />
          )}
          {page === "Counter" && (
            <>
              <section className="hero">
                <div>
                  <div className="eyebrow">
                    <AudioLines size={17} />
                    VOICE ENTRY
                  </div>
                  <h2>
                    Bolo, <em>hisaab ho gaya.</em>
                  </h2>
                  <p>
                    Record a sale or payment. Check the read-back before saving.
                  </p>
                  <div className="heroActions">
                    <button onClick={() => record()} disabled={!ready || busy}>
                      {recording ? <Square size={17} /> : <Mic size={18} />}{" "}
                      {recording
                        ? "Stop recording"
                        : busy
                          ? "Processing…"
                          : tr("Record entry")}
                    </button>
                    {recording || busy ? (
                      <button onClick={cancelRecord}>
                        <X size={18} />
                        Cancel
                      </button>
                    ) : (
                      <button onClick={() => manual()}>
                        <Keyboard size={18} />
                        {tr("Type instead")}
                      </button>
                    )}
                    {!live && !recording && !busy && (
                      <button onClick={() => setModal("samples")}>
                        {tr("Try voice demo")}
                      </button>
                    )}
                  </div>
                </div>
                <div className="receivables">
                  <div>
                    <span>Outstanding credit</span>
                    <UsersRound size={18} />
                  </div>
                  <strong>
                    {money(pending.reduce((sum, p) => sum + p.cents, 0) / 100)}
                  </strong>
                  <p>{pending.length} customer accounts</p>
                  <button onClick={() => nav("Customers")}>
                    View customer accounts <ChevronRight size={16} />
                  </button>
                </div>
              </section>
              <div className="quicktools">
                <button onClick={() => nav("Follow-ups")}>
                  <BellRing />
                  Follow-ups today{" "}
                  <b>
                    {
                      people.filter(
                        (p) =>
                          p.cents > 0 &&
                          meta.profiles[p.key]?.due &&
                          meta.profiles[p.key].due <= dateKey(Date.now()),
                      ).length
                    }
                  </b>
                </button>
                <button onClick={() => nav("Notebook")}>
                  <NotebookTabs />
                  Import notebook
                </button>
                <button onClick={() => nav("Drafts")}>
                  <Inbox />
                  Offline drafts
                </button>
              </div>
              <div className="sectionTitle">
                <h2>{tr("Today’s overview")}</h2>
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
                    <h2>{tr("Recent entries")}</h2>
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
                    <h2>{tr("Pending balances")}</h2>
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
                        const target =
                          meta.profiles[person.key]?.language || lang;
                        localize(
                          reminder(person.name, person.cents / 100, "en-IN"),
                          reminder(person.name, person.cents / 100, target),
                          false,
                          false,
                          target,
                        );
                      }}
                    >
                      <MessageCircle size={16} />
                      Draft reminder
                    </button>
                  )}
                </div>
              </section>
              <CustomerTools
                key={person.key}
                person={person}
                rows={rows}
                profile={meta.profiles[person.key] || {}}
                save={(v) => profile(person.key, v)}
                lang={lang}
                copy={copy}
              />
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
              <CashCheck
                live={live}
                api={api}
                rows={rows}
                manual={manual}
                saved={meta.drawers[dateKey(Date.now())]}
                save={(v) =>
                  persist(rows, {
                    ...meta,
                    drawers: { ...meta.drawers, [dateKey(Date.now())]: v },
                  })
                }
              />
              <section className="panel balance">
                <h2>Today at the counter</h2>
                {metrics.map(([k, n]) => (
                  <div className="summaryrow" key={k}>
                    {n}
                    <b>{money(totals[k])}</b>
                  </div>
                ))}
                <div className="summaryrow">
                  Collections less expenses{" "}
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
              chooseName: "Choose customer",
              batch: "Review this visit",
              correctDemo: "Try a spoken correction",
              samples: "Try a voice example",
              edit: tr("Entry details"),
              confirm: tr("Confirm this entry"),
              detail: "Ledger entry",
              settings: "Ledger settings",
              reminder: "Payment reminder",
              clear: "Clear this ledger?",
              delete: "Delete entry?",
            }[modal]
          }
        >
          {modal === "chooseName" &&
            matches(draft.customer_name, people, meta.profiles).map((p) => (
              <button
                key={p.key}
                onClick={() =>
                  confirmEntry({ ...draft, customer_name: p.name })
                }
              >
                {p.name} · {money(p.cents / 100)}
              </button>
            ))}
          {modal === "batch" && (
            <Batch
              initial={batch}
              rows={rows}
              people={people}
              profiles={meta.profiles}
              commit={commitGroup}
              lang={lang}
              speak={localize}
            />
          )}
          {modal === "correctDemo" && (
            <>
              <p>Fictional spoken correction · “Nahi, paanch sau rupaye.”</p>
              <button
                onClick={() =>
                  confirmEntry({
                    ...draft,
                    amount_inr: 500,
                    previousAmount: draft.amount_inr,
                    correctionTranscript: "Nahi, paanch sau rupaye.",
                  })
                }
              >
                Review corrected ₹500
              </button>
            </>
          )}
          {modal === "samples" && (
            <>
              <p>
                Mock voice mode uses fictional transcripts. Choose a phrase to
                try the ledger.
              </p>
              <button
                className="example"
                onClick={() =>
                  result({
                    entries: [
                      {
                        type: "payment",
                        customer_name: "Sunita",
                        amount_inr: 300,
                      },
                      {
                        type: "udhaar",
                        customer_name: "Sunita",
                        amount_inr: 180,
                      },
                    ],
                    transcript:
                      "Sunita ne 300 diye aur 180 ka tel udhaar liya.",
                    fictional: true,
                  })
                }
              >
                Sunita · ₹300 payment + ₹180 credit
              </button>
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
                  Object.hasOwn(labels, draft.type) &&
                  validAmount(draft.amount_inr) &&
                  (!customerType(draft.type) || draft.customer_name.trim())
                )
                  confirmEntry(draft);
              }}
            >
              {details && <p>{details}</p>}
              {voiceClip && <audio controls src={voiceClip} />}{" "}
              {draft.transcript && <blockquote>{draft.transcript}</blockquote>}
              <label>
                {tr("Entry type")}
                <select
                  required
                  value={draft.type}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                >
                  <option value="" disabled>
                    Choose entry type
                  </option>
                  {Object.entries(labels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {customerType(draft.type) && (
                <label>
                  {tr("Customer name")}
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
                {tr("Amount (₹)")}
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
                {tr("Note")}
                <input
                  maxLength={240}
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                />
              </label>
              {["expense", "payment"].includes(draft.type) && (
                <label>
                  Payment method
                  <select
                    value={draft.tender || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, tender: e.target.value })
                    }
                  >
                    <option value="">Unspecified</option>
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                  </select>
                </label>
              )}
              {rows.some((r) => r.id === draft.id) && (
                <label>
                  Reason for correction
                  <input
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              )}
              <button className="dark" type="submit">
                {tr("Review entry")}
              </button>
            </form>
          )}
          {["confirm", "detail"].includes(modal) && (
            <>
              <p>
                {uiLang === "en-IN" ? labels[draft.type] : ui[draft.type]} ·{" "}
                {draft.customer_name || "Shop"}{" "}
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
              {draft.correctionTranscript && (
                <blockquote>
                  Correction · {draft.correctionTranscript}
                  <br />
                  {money(+draft.previousAmount)} → {money(+draft.amount_inr)}
                </blockquote>
              )}
              {draft.history?.map((h, i) => (
                <p key={i}>
                  Previously {h.previous.customer_name} ·{" "}
                  {labels[h.previous.type]} · {money(h.previous.amount_inr)} ·{" "}
                  {h.reason}
                </p>
              ))}
              {draft.note && <p>{draft.note}</p>}
              {draft.transcript && (
                <blockquote>“{draft.transcript}”</blockquote>
              )}
              {draft.fictional && <small>Fictional demo entry</small>}
              {modal === "confirm" && (
                <>
                  <p>{translated}</p>
                  <button disabled={busy} onClick={() => record(draft)}>
                    {recording
                      ? "Stop correction"
                      : busy
                        ? "Processing…"
                        : tr("Speak correction")}
                  </button>
                  <button onClick={() => confirmEntry(draft)}>
                    <Volume2 size={17} />
                    {tr("Replay confirmation")}
                  </button>
                </>
              )}
              <div className="actions">
                {modal === "confirm" && (
                  <button className="dark" onClick={save}>
                    <Check size={17} />
                    {tr("Save entry")}
                  </button>
                )}
                <button
                  onClick={() => {
                    stopAudio();
                    setModal("edit");
                  }}
                >
                  {tr("Edit")}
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
                  : "Demo mode uses fictional sample transcripts and a recorded Hindi sample. Other read-backs use a matching device voice or synthesized demo speech."}
              </p>
              <label>
                Confirmation & default customer language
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

                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Navigation language
                <select
                  value={uiLang}
                  onChange={(e) => {
                    setUiLang(e.target.value);
                    localStorage.setItem(
                      "hisaabbolo-ui-language",
                      e.target.value,
                    );
                  }}
                >
                  <option value="en-IN">English</option>
                  {Object.entries(langs).map(([k, v]) => (
                    <option value={k} key={k}>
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
                  if (await persist([], { profiles: {}, drawers: {} })) {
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
