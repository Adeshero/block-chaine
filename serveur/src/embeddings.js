function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1);
}

function stableHash(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalizeVector(vector) {
  const norm = Math.sqrt(vector.reduce((acc, value) => acc + value * value, 0));
  if (norm === 0) {
    return vector;
  }
  return vector.map((value) => value / norm);
}

function localEmbedding(text, dims = 256) {
  const vector = Array.from({ length: dims }, () => 0);
  const tokens = tokenize(text);

  for (const token of tokens) {
    const index = stableHash(token) % dims;
    vector[index] += 1;
  }

  return normalizeVector(vector);
}

export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return 0;
  }

  let score = 0;
  for (let i = 0; i < a.length; i += 1) {
    score += a[i] * b[i];
  }
  return score;
}

export function chunkText(text, chunkSize = 700, overlap = 120) {
  const safeText = String(text ?? "").replace(/\s+/g, " ").trim();
  if (safeText.length === 0) {
    return [];
  }

  const chunks = [];
  let start = 0;

  while (start < safeText.length) {
    const end = Math.min(start + chunkSize, safeText.length);
    const chunk = safeText.slice(start, end).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    if (end === safeText.length) {
      break;
    }

    start = Math.max(0, end - overlap);
  }

  return chunks;
}

export class EmbeddingService {
  constructor({ apiKey, model }) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async embed(text) {
    return (await this.embedMany([text]))[0];
  }

  async embedMany(texts) {
    if (!this.apiKey) {
      return texts.map((text) => localEmbedding(text));
    }

    const response = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        input: texts,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Embedding request failed: ${response.status} ${err}`);
    }

    const json = await response.json();
    return json.data.map((item) => item.embedding);
  }
}
