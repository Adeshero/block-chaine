import { connectWallet, fetchJson, formatTs, shortAddress } from "./common.js";

const walletStatus = document.getElementById("walletStatus");
const connectBtn = document.getElementById("connectBtn");
const profileInfo = document.getElementById("profileInfo");
const announcementsList = document.getElementById("announcementsList");
const refreshBtn = document.getElementById("refreshAnnouncements");
const chatForm = document.getElementById("chatForm");
const chatQuestion = document.getElementById("chatQuestion");
const chatOutput = document.getElementById("chatOutput");
const dropzone = document.getElementById("dropzone");
const verifyOutput = document.getElementById("verifyOutput");

let currentAddress = "";
let profile = null;

function setStatus(text) {
  walletStatus.textContent = text;
}

async function loadProfile(address) {
  profile = await fetchJson(`/api/profile/${address}`);
  profileInfo.textContent = `Adresse: ${shortAddress(profile.address)} | Groupe: ${profile.group || "aucun"} | Etudiant: ${profile.isStudent ? "oui" : "non"}`;
}

async function loadAnnouncements() {
  if (!currentAddress) {
    announcementsList.innerHTML = "<p class='muted'>Connecte ton wallet d'abord.</p>";
    return;
  }

  const data = await fetchJson(`/api/announcements?userAddress=${currentAddress}`);
  if (!data.announcements || data.announcements.length === 0) {
    announcementsList.innerHTML = "<p class='muted'>Aucune annonce visible pour ton groupe.</p>";
    return;
  }

  announcementsList.innerHTML = "";
  for (const ann of data.announcements) {
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      <h3>${ann.category}</h3>
      <p><span class="tag">#${ann.id}</span> <span class="tag">${ann.targetGroup}</span></p>
      <p>Publiee par ${shortAddress(ann.publisher)}</p>
      <p>${formatTs(ann.timestamp)}</p>
      <button class="btn" data-ann-id="${ann.id}">J'ai lu</button>
    `;
    announcementsList.appendChild(card);
  }
}

async function acknowledgeViaMetaMask(announcementId) {
  const payload = await fetchJson(`/api/acknowledge/${announcementId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studentAddress: currentAddress }),
  });

  if (payload.mode !== "wallet_payload") {
    throw new Error("Payload de transaction invalide");
  }

  const txHash = await window.ethereum.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: currentAddress,
        to: payload.tx.to,
        data: payload.tx.data,
        value: payload.tx.value || "0x0",
      },
    ],
  });

  return txHash;
}

connectBtn.addEventListener("click", async () => {
  try {
    const address = await connectWallet();
    currentAddress = address;
    setStatus(`Connecte: ${shortAddress(address)}`);
    await loadProfile(address);
    await loadAnnouncements();
  } catch (error) {
    setStatus(error.message);
  }
});

refreshBtn.addEventListener("click", async () => {
  try {
    await loadAnnouncements();
  } catch (error) {
    announcementsList.innerHTML = `<p class='status-ko'>${error.message}</p>`;
  }
});

announcementsList.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-ann-id]");
  if (!btn) {
    return;
  }

  const id = btn.getAttribute("data-ann-id");
  try {
    btn.disabled = true;
    const txHash = await acknowledgeViaMetaMask(id);
    btn.textContent = "Lu sur la blockchain";
    btn.classList.add("btn-alt");

    const info = document.createElement("p");
    info.className = "muted";
    info.textContent = `Transaction: ${txHash}`;
    btn.parentElement.appendChild(info);
  } catch (error) {
    btn.disabled = false;
    btn.textContent = "J'ai lu";
    alert(`Echec signature: ${error.message}`);
  }
});

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentAddress) {
    chatOutput.textContent = "Connecte MetaMask d'abord.";
    return;
  }

  try {
    chatOutput.textContent = "Generation en cours...";
    const data = await fetchJson("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: chatQuestion.value, studentAddress: currentAddress }),
    });

    const sources = (data.sources || [])
      .map((s) => `- ${s.type} ${s.title} [${s.group}] score=${s.score}`)
      .join("\n");

    chatOutput.textContent = `${data.answer}\n\nSources:\n${sources || "aucune"}`;
  } catch (error) {
    chatOutput.textContent = error.message;
  }
});

dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzone.classList.add("drag");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("drag");
});

dropzone.addEventListener("drop", async (event) => {
  event.preventDefault();
  dropzone.classList.remove("drag");

  const file = event.dataTransfer.files?.[0];
  if (!file) {
    return;
  }

  const fd = new FormData();
  fd.append("file", file);

  try {
    verifyOutput.textContent = "Verification en cours...";
    const data = await fetchJson("/api/verify/document", {
      method: "POST",
      body: fd,
    });

    verifyOutput.innerHTML = `Hash: ${data.docHash}<br />Resultat: <strong class="${data.valid ? "status-ok" : "status-ko"}">${data.valid ? "Authentique" : "Introuvable"}</strong>`;
  } catch (error) {
    verifyOutput.textContent = error.message;
  }
});
