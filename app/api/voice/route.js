import { voice } from "../../../lib/voice.mjs";
export const dynamic = "force-dynamic";
export function GET(request) {
  return voice(request, process.env.SARVAM_API_KEY);
}
export function POST(request) {
  return voice(request, process.env.SARVAM_API_KEY);
}
