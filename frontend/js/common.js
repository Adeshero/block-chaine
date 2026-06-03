export const API_BASE = window.location.origin;
export const EXPLORER_TX_BASE = "";

export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error("MetaMask non detecte");
  }

  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  if (!accounts || accounts.length === 0) {
    throw new Error("Aucun compte MetaMask disponible");
  }

  return accounts[0];
}

export async function fetchJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }

  return data;
}

export function shortAddress(address = "") {
  if (!address || address.length < 10) {
    return address;
  }
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function formatTs(ts) {
  if (!ts) {
    return "-";
  }
  const d = new Date(Number(ts) * 1000);
  return d.toLocaleString();
}

export function txLink(txHash) {
  if (!EXPLORER_TX_BASE) {
    return txHash;
  }
  return `${EXPLORER_TX_BASE}${txHash}`;
}
