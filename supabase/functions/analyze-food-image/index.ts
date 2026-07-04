import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!OPENAI_API_KEY) return jsonResponse({ error: "OPENAI_API_KEY is not configured" }, 500);

  try {
    const { imageBase64, mode = "food_package" } = await req.json();
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return jsonResponse({ error: "imageBase64 is required" }, 400);
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are Atlas, a nutrition image extraction assistant. Return JSON only with this exact shape: {\"mode\":\"nutrition_label|food_package|prepared_food\",\"name\":\"string\",\"brand\":\"string\",\"serving\":\"string\",\"calories\":number,\"protein\":number,\"carbs\":number,\"fat\":number,\"confidence\":number,\"aliases\":[\"string\"],\"missingFields\":[\"string\"],\"notes\":\"string\",\"perServing\":boolean}. Use grams for macros. Use 0 for unreadable values and list missing fields."
          },
          {
            role: "user",
            content: [
              { type: "text", text: `Analyze this image as ${mode}.` },
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64}` } }
            ]
          }
        ]
      })
    });

    if (!response.ok) return jsonResponse({ error: await response.text() }, response.status);
    const payload = await response.json();
    const content = payload.choices?.[0]?.message?.content;
    if (!content) return jsonResponse({ error: "OpenAI returned no content" }, 502);

    const decoded = JSON.parse(content);
    return jsonResponse({
      mode: normalizeMode(decoded.mode ?? decoded.imageType, mode),
      imageUri: "",
      name: stringValue(decoded.name ?? decoded.productName ?? decoded.foodName, "uploaded food"),
      brand: typeof decoded.brand === "string" ? decoded.brand : undefined,
      serving: stringValue(decoded.serving, "serving"),
      calories: numberValue(decoded.calories),
      protein: numberValue(decoded.protein),
      carbs: numberValue(decoded.carbs),
      fat: numberValue(decoded.fat),
      confidence: confidenceValue(decoded.confidence),
      aliases: Array.isArray(decoded.aliases) ? decoded.aliases.filter((value: unknown) => typeof value === "string") : [],
      missingFields: Array.isArray(decoded.missingFields) ? decoded.missingFields.filter((value: unknown) => typeof value === "string") : [],
      notes: typeof decoded.notes === "string" ? decoded.notes : undefined,
      perServing: typeof decoded.perServing === "boolean" ? decoded.perServing : mode !== "prepared_food"
    });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

function normalizeMode(value: unknown, fallback: string) {
  return value === "nutrition_label" || value === "food_package" || value === "prepared_food" ? value : fallback;
}

function stringValue(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function numberValue(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function confidenceValue(value: unknown) {
  return Math.max(0, Math.min(1, numberValue(value)));
}
