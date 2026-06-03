function fallbackAnswer(question, contextItems) {
  if (contextItems.length === 0) {
    return "I could not find enough indexed context. Ask your teacher to publish announcements/documents first.";
  }

  const snippets = contextItems
    .map((item, index) => {
      const text = item.text.length > 280 ? `${item.text.slice(0, 280)}...` : item.text;
      return `${index + 1}. ${item.title} | ${text}`;
    })
    .join("\n");

  return [
    "Answer generated from indexed academic context:",
    `Question: ${question}`,
    "Relevant sources:",
    snippets,
  ].join("\n");
}

export class AIAgent {
  constructor({ apiKey, model }) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async answer({ question, contextItems, studentGroup, studentIdentity }) {
    if (!this.apiKey) {
      return {
        text: fallbackAnswer(question, contextItems),
        provider: "fallback",
      };
    }

    const contextBlock = contextItems
      .map((item, index) => {
        return [
          `Source ${index + 1}`,
          `Type: ${item.type}`,
          `Group: ${item.group || "n/a"}`,
          `Title: ${item.title}`,
          `Text: ${item.text}`,
        ].join("\n");
      })
      .join("\n\n");

    const systemPrompt = [
      "You are an academic assistant for students.",
      "Use only the retrieved context to answer factual questions.",
      "Do not reveal data outside the student permission scope.",
      "If context is insufficient, say clearly what is missing.",
      "Keep answers concise and structured.",
    ].join(" ");

    const userPrompt = [
      `Student identity: ${studentIdentity || "anonymous"}`,
      `Student group: ${studentGroup || "unknown"}`,
      "Permission scope: only documents tagged all or the student group.",
      `Question: ${question}`,
      "Retrieved context:",
      contextBlock || "No context found.",
    ].join("\n\n");

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`OpenAI request failed: ${response.status} ${text}`);
    }

    const json = await response.json();
    const text = json?.choices?.[0]?.message?.content;

    return {
      text: typeof text === "string" && text.length > 0 ? text : fallbackAnswer(question, contextItems),
      provider: "openai",
    };
  }
}
