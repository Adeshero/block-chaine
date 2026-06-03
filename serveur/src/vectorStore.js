import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chunkText, cosineSimilarity } from "./embeddings.js";

export class VectorStore {
  constructor(filePath, embeddingService) {
    this.filePath = filePath;
    this.embeddingService = embeddingService;
    this.items = [];
  }

  async init() {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw);
      this.items = Array.isArray(parsed.items) ? parsed.items : [];
    } catch {
      this.items = [];
      await this.persist();
    }
  }

  async persist() {
    const payload = JSON.stringify({ items: this.items }, null, 2);
    await writeFile(this.filePath, payload, "utf8");
  }

  async upsert(entry) {
    const fullText = `${entry.title ?? ""}\n${entry.text ?? ""}`.trim();
    const chunks = chunkText(fullText);
    const vectors = await this.embeddingService.embedMany(chunks.length > 0 ? chunks : [fullText]);

    this.items = this.items.filter((item) => item.parentId !== entry.id);

    const normalizedChunks = (chunks.length > 0 ? chunks : [fullText]).map((chunk, index) => ({
      id: `${entry.id}::${index}`,
      parentId: entry.id,
      chunkIndex: index,
      type: entry.type,
      group: String(entry.group ?? "").toLowerCase(),
      title: entry.title ?? "",
      text: chunk,
      metadata: entry.metadata ?? {},
      embedding: vectors[index],
    }));

    for (const item of normalizedChunks) {
      this.items.push(item);
    }

    await this.persist();
  }

  async search({ query, topK = 4, allowedGroups = [] }) {
    const queryVec = await this.embeddingService.embed(query);
    const normalizedAllowedGroups = allowedGroups.map((group) => String(group).toLowerCase());

    return this.items
      .filter((item) => {
        if (normalizedAllowedGroups.length === 0) {
          return true;
        }

        return normalizedAllowedGroups.includes(item.group);
      })
      .map((item) => {
        const score = cosineSimilarity(queryVec, item.embedding ?? []);
        return { ...item, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}

export function defaultVectorStorePath() {
  return path.resolve("serveur", "data", "vector-store.json");
}
