"use client";

import { useEffect, useRef, useState } from "react";

export default function Counter() {
  const recorder = useRef(null);
  const mounted = useRef(false);
  const [phase, setPhase] = useState("ready");
  const [clip, setClip] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      recorder.current?.stream.getTracks().forEach(track => track.stop());
    };
  }, []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip); }, [clip]);

  async function toggle() {
    setError("");
    if (phase === "recording") {
      setPhase("closing");
      recorder.current.stop();
      return;
    }
    setPhase("opening");
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error("Open this page on HTTPS or localhost in a browser with microphone support.");
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const session = new MediaRecorder(stream);
      const chunks = [];
      session.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      session.onerror = () => {
        stream.getTracks().forEach(track => track.stop());
        if (mounted.current) {
          setError("Recording interrupted. Check your microphone and try again.");
          setPhase("ready");
        }
      };
      session.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (!mounted.current) return;
        if (chunks.length) setClip(URL.createObjectURL(new Blob(chunks, { type: session.mimeType })));
        else setError("No audio captured. Try another recording.");
        setPhase("ready");
      };
      recorder.current = session;
      session.start();
      setClip("");
      setPhase("recording");
    } catch (cause) {
      stream?.getTracks().forEach(track => track.stop());
      setError(cause.name === "NotAllowedError" ? "Allow microphone access in your browser, then tap Record again." : cause.message);
      setPhase("ready");
    }
  }

  return <main>
    <header><strong>HisaabBolo</strong><span>Dukaan counter</span></header>
    <section>
      <p className="kicker">MICROPHONE CHECK</p>
      <h1>Bolo, hisaab<br/><em>ho gaya.</em></h1>
      <p>Try a counter entry aloud, then listen back.</p>
      <blockquote lang="hi-Latn">“Ramesh ko paanch sau ka saaman udhaar diya.”</blockquote>
      <button disabled={phase === "opening" || phase === "closing"} onClick={toggle}>
        {({ ready: "●  Record entry", recording: "■  Stop recording", opening: "Opening microphone…", closing: "Preparing audio…" })[phase]}
      </button>
      <p role="status">{phase === "recording" ? "Listening · Tap Stop when you finish." : "Practice recording · Audio stays in this browser."}</p>
      {error && <p role="alert">{error}</p>}
      {clip && <div><h2>Your recording</h2><audio controls src={clip} aria-label="Play your entry"/><button className="discard" onClick={() => setClip("")}>Discard recording</button></div>}
    </section>
  </main>;
}
