import load from "@echogarden/espeak-ng-emscripten";
import { langs } from "../../../lib/ledger.mjs";
let engine;
export async function POST(req) {
  try {
    const { text, language } = await req.json();
    if (
      !Object.hasOwn(langs, language) ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 1400
    )
      return new Response(null, { status: 400 });
    engine ??= load().then((module) => new module.eSpeakNGWorker());
    const w = await engine;
    if (w.set_voice(language.slice(0, 2)) !== 0)
      throw Error("Unavailable voice");
    w.set_rate(155);
    const blocks = [];
    w.synthesize(text.replace(/[<>]/g, " "), (samples) => {
      if (samples.length)
        blocks.push(
          Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength),
        );
      return false;
    });
    const pcm = Buffer.concat(blocks),
      head = Buffer.alloc(44);
    head.write("RIFF");
    head.writeUInt32LE(pcm.length + 36, 4);
    head.write("WAVEfmt ", 8);
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20);
    head.writeUInt16LE(1, 22);
    head.writeUInt32LE(w.get_samplerate(), 24);
    head.writeUInt32LE(w.get_samplerate() * 2, 28);
    head.writeUInt16LE(2, 32);
    head.writeUInt16LE(16, 34);
    head.write("data", 36);
    head.writeUInt32LE(pcm.length, 40);
    return new Response(Buffer.concat([head, pcm]), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response("Demo speech unavailable", { status: 503 });
  }
}
