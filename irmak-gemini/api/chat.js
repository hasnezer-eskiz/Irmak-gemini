export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "API key yapılandırılmamış" });
  }

  try {
    const { systemPrompt, messages, useWebSearch } = req.body;

    // Gemini'ye gönderilecek içeriği hazırla
    const contents = messages.map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: Array.isArray(m.content)
        ? m.content.map(block => {
            if (block.type === "text") return { text: block.text };
            if (block.type === "image") return { inlineData: { mimeType: block.mimeType, data: block.data } };
            if (block.type === "document") return { inlineData: { mimeType: "application/pdf", data: block.data } };
            return { text: "[desteklenmeyen içerik]" };
          })
        : [{ text: m.content }],
    }));

    const body = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { maxOutputTokens: 2048, temperature: 0.9 },
    };

    if (useWebSearch) {
      body.tools = [{ google_search: {} }];
    }

    const model = "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || "API hatası" });
    }

    // Yanıtı ayrıştır
    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const text = parts.filter(p => p.text).map(p => p.text).join("");
    const didSearch = parts.some(p => p.executableCode || p.codeExecutionResult) ||
      (candidate?.groundingMetadata?.webSearchQueries?.length > 0);

    return res.status(200).json({ text, didSearch });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
