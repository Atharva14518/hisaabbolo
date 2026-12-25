const root = "https://api.sarvam.ai/doc-ai/v1/job/";
const schema = {
  type: "object",
  properties: {
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          customer_name: { type: "string" },
          amount: {
            type: "string",
            description: "Decimal rupees only. Empty for unreadable amounts.",
          },
          type: {
            type: "string",
            enum: ["opening", "udhaar", "payment", "expense", "unknown"],
          },
          source: {
            type: "string",
            description:
              "Original row text, including original names and numbers.",
          },
          date: {
            type: "string",
            description: "YYYY-MM-DD only if unambiguous, otherwise empty.",
          },
        },
      },
    },
  },
};
async function remote(path, options = {}) {
  const response = await fetch(root + path, {
    ...options,
    headers: {
      "api-subscription-key": process.env.SARVAM_API_KEY,
      ...options.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error("Document AI returned " + response.status);
  return response.json();
}
export async function POST(req) {
  if (!process.env.SARVAM_API_KEY)
    return Response.json(
      {
        error:
          "Live Document AI requires a server key. Review your photo manually or open the fictional page.",
      },
      { status: 503 },
    );
  try {
    const input = await req.formData(),
      file = input.get("file");
    if (!["image/jpeg", "image/png"].includes(file?.type) || file.size > 4e6)
      return Response.json(
        { error: "Choose a JPEG or PNG under 4 MB." },
        { status: 400 },
      );
    const body = new FormData();
    body.set("file", file);
    body.set("schema", JSON.stringify(schema));
    body.set(
      "instructions",
      "Read individual ledger lines. Skip totals and headings. Never infer an unclear digit or customer. Distinguish carried balances from new sales.",
    );
    body.set("output_format", "json");
    body.set("language", input.get("language") || "indic");
    const job = await remote("extract", { method: "POST", body });
    return Response.json({ job: job.job_id });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}
export async function GET(req) {
  const id = new URL(req.url).searchParams.get("job");
  if (!process.env.SARVAM_API_KEY || !/^[-a-zA-Z0-9]{16,80}$/.test(id || ""))
    return Response.json({ error: "Invalid import." }, { status: 400 });
  try {
    const { status } = await remote(id + "/status");
    if (!["completed", "partially_completed"].includes(status))
      return Response.json({ status });
    const { result } = await remote(id + "/results");
    return Response.json({ status, entries: result?.entries || [] });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}
