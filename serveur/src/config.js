import dotenv from "dotenv";

dotenv.config();

function required(name) {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function optional(name, fallback) {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    return fallback;
  }
  return value.trim();
}

export const config = {
  port: Number(optional("PORT", "3000")),
  rpcUrl: required("RPC_URL"),
  roleManagerAddress: required("ROLE_MANAGER_ADDRESS"),
  announcementLogAddress: required("ANNOUNCEMENT_LOG_ADDRESS"),
  documentRegistryAddress: required("DOCUMENT_REGISTRY_ADDRESS"),
  acknowledgmentLogAddress: required("ACKNOWLEDGMENT_LOG_ADDRESS"),
  professorPrivateKey: required("PROFESSOR_PRIVATE_KEY"),
  openAiApiKey: optional("OPENAI_API_KEY", ""),
  openAiModel: optional("OPENAI_MODEL", "gpt-4.1-mini"),
  openAiEmbeddingModel: optional("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
  ragTopK: Number(optional("RAG_TOP_K", "4")),
};
