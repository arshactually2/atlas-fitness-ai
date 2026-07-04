import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!OPENAI_API_KEY) return jsonResponse({ error: "OPENAI_API_KEY is not configured" }, 500);

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return jsonResponse({ error: "file is required" }, 400);
    }

    const upstream = new FormData();
    upstream.append("file", file);
    upstream.append("model", "gpt-4o-mini-transcribe");

    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: upstream
    });

    if (!response.ok) {
      return jsonResponse({ error: await response.text() }, response.status);
    }

    const payload = await response.json();
    return jsonResponse({ text: payload.text ?? "" });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
