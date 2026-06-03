import crypto from "node:crypto";
import cors from "cors";
import express from "express";
import multer from "multer";
import { isAddress, keccak256, toHex } from "viem";

import { AIAgent } from "./aiAgent.js";
import { createBlockchainClient } from "./blockchain.js";
import { config } from "./config.js";
import { EmbeddingService } from "./embeddings.js";
import { defaultVectorStorePath, VectorStore } from "./vectorStore.js";

import dotenv from 'dotenv';
import path from 'path';

// Force dotenv à charger le fichier .env situé à la racine absolue du projet
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/dapp", express.static("frontend"));

const blockchain = createBlockchainClient(config);
const embeddingService = new EmbeddingService({
  apiKey: config.openAiApiKey,
  model: config.openAiEmbeddingModel,
});
const vectorStore = new VectorStore(defaultVectorStorePath(), embeddingService);
const aiAgent = new AIAgent({
  apiKey: config.openAiApiKey,
  model: config.openAiModel,
});

function toPublicAnnouncement(item) {
  return {
    id: item.id.toString(),
    contentHash: item.contentHash,
    category: item.category,
    targetGroup: item.targetGroup,
    timestamp: Number(item.timestamp),
    publisher: item.publisher,
  };
}

function normalizeGroup(value) {
  return String(value ?? "").trim().toLowerCase();
}

function allowedGroupsForStudent(group) {
  const normalized = normalizeGroup(group);
  if (!normalized) {
    return ["all"];
  }
  return ["all", normalized];
}

function normalizePrivateKey(value) {
  if (typeof value !== "string") {
    throw new Error("studentPrivateKey must be a string");
  }

  const trimmed = value.trim();
  if (!trimmed.startsWith("0x")) {
    return `0x${trimmed}`;
  }

  return trimmed;
}

function readFileText(fileBuffer) {
  // Best effort extraction for text-like formats.
  return fileBuffer.toString("utf8").replace(/\u0000/g, " ").slice(0, 15000);
}

app.get("/health", async (_req, res) => {
  res.json({
    ok: true,
    professorAddress: blockchain.professorAddress,
  });
});

app.get("/api/profile/:address", async (req, res) => {
  try {
    const address = req.params.address;
    if (!isAddress(address)) {
      return res.status(400).json({ error: "address is not a valid EVM address" });
    }

    const profile = await blockchain.getUserProfile(address);
    return res.json({
      ...profile,
      group: normalizeGroup(profile.group),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post("/api/announcement", async (req, res) => {
  try {
    const { content, category, targetGroup, teacherAddress } = req.body ?? {};

    if (!content || !category || !targetGroup) {
      return res.status(400).json({ error: "content, category and targetGroup are required" });
    }

    if (teacherAddress) {
      const teacherIsProfessor = await blockchain.isProfessor(teacherAddress);
      if (!teacherIsProfessor) {
        return res.status(403).json({ error: "teacherAddress is not a professor on-chain" });
      }
    }

    const contentHash = keccak256(toHex(content));
    const tx = await blockchain.publishAnnouncement({ contentHash, category, targetGroup });

    await vectorStore.upsert({
      id: `ann-${tx.announcementId.toString()}`,
      type: "announcement",
      group: normalizeGroup(targetGroup),
      title: category,
      text: content,
      metadata: {
        announcementId: tx.announcementId.toString(),
        txHash: tx.txHash,
        contentHash,
      },
    });

    return res.status(201).json({
      message: "Announcement published and indexed",
      announcementId: tx.announcementId.toString(),
      txHash: tx.txHash,
      contentHash,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post("/api/document", upload.single("file"), async (req, res) => {
  try {
    const { fileName, targetGroup, textContent, teacherAddress } = req.body ?? {};

    if (!fileName || !targetGroup) {
      return res.status(400).json({ error: "fileName and targetGroup are required" });
    }

    if (teacherAddress) {
      const teacherIsProfessor = await blockchain.isProfessor(teacherAddress);
      if (!teacherIsProfessor) {
        return res.status(403).json({ error: "teacherAddress is not a professor on-chain" });
      }
    }

    const inputBuffer = req.file?.buffer ?? Buffer.from(textContent ?? "", "utf8");
    if (!inputBuffer || inputBuffer.length === 0) {
      return res.status(400).json({ error: "Provide either a file or textContent" });
    }

    const docHash = `0x${crypto.createHash("sha256").update(inputBuffer).digest("hex")}`;
    const tx = await blockchain.registerDocument({ docHash, fileName, targetGroup });

    const ragText = textContent?.trim() || readFileText(inputBuffer) || fileName;

    await vectorStore.upsert({
      id: `doc-${docHash}`,
      type: "document",
      group: normalizeGroup(targetGroup),
      title: fileName,
      text: ragText,
      metadata: {
        fileName,
        txHash: tx.txHash,
        docHash,
      },
    });

    return res.status(201).json({
      message: "Document hashed on-chain and indexed",
      txHash: tx.txHash,
      docHash,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const { question, studentAddress } = req.body ?? {};

    if (!question) {
      return res.status(400).json({ error: "question is required" });
    }

    let studentGroup = "";
    if (studentAddress) {
      if (!isAddress(studentAddress)) {
        return res.status(400).json({ error: "studentAddress is not a valid EVM address" });
      }
      studentGroup = await blockchain.getUserGroup(studentAddress);
    }

    const contextItems = await vectorStore.search({
      query: question,
      topK: config.ragTopK,
      allowedGroups: allowedGroupsForStudent(studentGroup),
    });

    const answer = await aiAgent.answer({
      question,
      contextItems,
      studentGroup,
      studentIdentity: studentAddress || "anonymous",
    });

    return res.json({
      answer: answer.text,
      provider: answer.provider,
      studentGroup,
      sources: contextItems.map((item) => ({
        id: item.id,
        type: item.type,
        title: item.title,
        group: item.group,
        score: Number(item.score.toFixed(4)),
        metadata: item.metadata,
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/api/announcements", async (req, res) => {
  try {
    const userAddress = typeof req.query.userAddress === "string" ? req.query.userAddress : "";
    let userGroup = "";

    if (userAddress) {
      if (!isAddress(userAddress)) {
        return res.status(400).json({ error: "userAddress is not a valid EVM address" });
      }
      userGroup = normalizeGroup(await blockchain.getUserGroup(userAddress));
    }

    const allAnnouncements = await blockchain.listAnnouncements();
    const allowed = allowedGroupsForStudent(userGroup);

    const filtered = allAnnouncements.filter((item) => {
      return allowed.includes(normalizeGroup(item.targetGroup));
    });

    return res.json({
      total: filtered.length,
      userGroup,
      announcements: filtered.map(toPublicAnnouncement),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post("/api/acknowledge/:id", async (req, res) => {
  try {
    const announcementId = req.params.id;
    if (!announcementId || !/^\d+$/.test(announcementId)) {
      return res.status(400).json({ error: "id must be a positive integer" });
    }

    const { studentPrivateKey, studentAddress } = req.body ?? {};

    if (studentPrivateKey) {
      const tx = await blockchain.acknowledgeWithPrivateKey({
        announcementId,
        studentPrivateKey: normalizePrivateKey(studentPrivateKey),
      });

      const acknowledged = await blockchain.isAcknowledged(announcementId, tx.studentAddress);

      return res.json({
        mode: "relayed",
        txHash: tx.txHash,
        studentAddress: tx.studentAddress,
        acknowledged,
      });
    }

    const txPayload = blockchain.buildAcknowledgeTransaction({ announcementId });

    return res.json({
      mode: "wallet_payload",
      message: "Sign this transaction in the student wallet",
      studentAddress: studentAddress && isAddress(studentAddress) ? studentAddress : undefined,
      tx: txPayload,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/api/verify/:id", async (req, res) => {
  try {
    const announcementId = req.params.id;
    const content = typeof req.query.content === "string" ? req.query.content : "";

    if (!announcementId || !/^\d+$/.test(announcementId)) {
      return res.status(400).json({ error: "id must be a positive integer" });
    }

    if (!content) {
      return res.status(400).json({ error: "Query parameter content is required" });
    }

    const computedHash = keccak256(toHex(content));
    const valid = await blockchain.verifyAnnouncementHash(announcementId, computedHash);
    const announcement = await blockchain.getAnnouncement(announcementId);

    return res.json({
      valid,
      computedHash,
      onChain: toPublicAnnouncement(announcement),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post("/api/verify/document", upload.single("file"), async (req, res) => {
  try {
    const bodyHash = typeof req.body?.hash === "string" ? req.body.hash : "";
    let docHash = bodyHash;

    if (!docHash) {
      const inputBuffer = req.file?.buffer;
      if (!inputBuffer || inputBuffer.length === 0) {
        return res.status(400).json({ error: "Provide either hash or file" });
      }
      docHash = `0x${crypto.createHash("sha256").update(inputBuffer).digest("hex")}`;
    }

    const normalizedHash = docHash.startsWith("0x") ? docHash : `0x${docHash}`;
    const valid = await blockchain.verifyDocumentHash(normalizedHash);

    return res.json({
      docHash: normalizedHash,
      valid,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/api/acknowledgments", async (req, res) => {
  try {
    const announcementId = typeof req.query.announcementId === "string" ? req.query.announcementId : undefined;
    const rows = await blockchain.getAcknowledgmentHistory(announcementId);

    return res.json({
      total: rows.length,
      rows,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/api/history/onchain", async (_req, res) => {
  try {
    const [announcements, documents, acknowledgments] = await Promise.all([
      blockchain.getAnnouncementHistory(),
      blockchain.getDocumentHistory(),
      blockchain.getAcknowledgmentHistory(),
    ]);

    const rows = [...announcements, ...documents, ...acknowledgments].sort((a, b) => {
      if (a.blockNumber !== b.blockNumber) {
        return b.blockNumber - a.blockNumber;
      }
      return a.type.localeCompare(b.type);
    });

    return res.json({
      total: rows.length,
      rows,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

async function start() {
  await vectorStore.init();

  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`Backend API running on http://localhost:${config.port}`);
  });
}

start().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start backend:", error);
  process.exit(1);
});
