import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!OPENAI_API_KEY) return jsonResponse({ error: "OPENAI_API_KEY is not configured" }, 500);

  try {
    const { input, messages = [], context = {} } = await req.json();
    if (!input || typeof input !== "string") {
      return jsonResponse({ error: "input is required" }, 400);
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        messages: [
          {
            role: "system",
            content:
              "You are Atlas, a concise, warm AI fitness coach. Use the user's profile, goals, targets, recent meals, workouts, and food memories when useful. Keep answers practical and short unless asked for detail. Do not create logs in chat replies."
          },
          { role: "user", content: `Context JSON: ${JSON.stringify(context).slice(0, 7000)}` },
          ...(Array.isArray(messages) ? messages.slice(-8) : []),
          { role: "user", content: input }
        ]
      })
    });

    if (!response.ok) return jsonResponse({ error: await response.text() }, response.status);
    const payload = await response.json();
    return jsonResponse({ coachReply: payload.choices?.[0]?.message?.content ?? "" });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
