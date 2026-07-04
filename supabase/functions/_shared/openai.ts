const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

export async function openAIJson<T>(input: {
  model?: string;
  system: string;
  user: unknown;
  fallback: T;
}): Promise<T> {
  if (!OPENAI_API_KEY) return input.fallback;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: input.model ?? "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: input.system },
        { role: "user", content: JSON.stringify(input.user) }
      ]
    })
  });

  if (!response.ok) return input.fallback;

  const payload = await response.json();
  const text = payload.choices?.[0]?.message?.content;
  if (!text) return input.fallback;

  try {
    return JSON.parse(text) as T;
  } catch {
    return input.fallback;
  }
}
