import { connectWallet, fetchJson, formatTs, shortAddress, txLink } from "./common.js";

const walletStatus = document.getElementById("walletStatus");
const connectBtn = document.getElementById("connectBtn");
const profileInfo = document.getElementById("profileInfo");

const announcementForm = document.getElementById("announcementForm");
const announcementResult = document.getElementById("announcementResult");

const documentForm = document.getElementById("documentForm");
const documentResult = document.getElementById("documentResult");

const loadAcksBtn = document.getElementById("loadAcks");
const acksTable = document.getElementById("acksTable");

const loadHistoryBtn = document.getElementById("loadHistory");
const historyTable = document.getElementById("historyTable");

let currentAddress = "";
let profile = null;

function setStatus(text) {
  walletStatus.textContent = text;
}

async function loadProfile(address) {
  profile = await fetchJson(`/api/profile/${address}`);
  profileInfo.textContent = `Adresse: ${shortAddress(profile.address)} | Groupe: ${profile.group || "n/a"} | Enseignant: ${profile.isProfessor ? "oui" : "non"}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function loadAcks() {
  const data = await fetchJson("/api/acknowledgments");
  if (!data.rows || data.rows.length === 0) {
    acksTable.innerHTML = "<p class='muted'>Aucun accuse de reception.</p>";
    return;
  }

  const rows = data.rows
    .map(
      (row) => `
      <tr>
        <td>${escapeHtml(row.announcementId)}</td>
        <td>${escapeHtml(shortAddress(row.student))}</td>
        <td>${escapeHtml(formatTs(row.timestamp || row.blockTimestamp))}</td>
        <td>${escapeHtml(shortAddress(row.transactionHash))}</td>
      </tr>
    `,
    )
    .join("");

  acksTable.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Annonce</th>
          <th>Etudiant</th>
          <th>Date</th>
          <th>TX</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

async function loadHistory() {
  const data = await fetchJson("/api/history/onchain");
  if (!data.rows || data.rows.length === 0) {
    historyTable.innerHTML = "<p class='muted'>Historique vide.</p>";
    return;
  }

  const rows = data.rows
    .map((row) => {
      const target = row.targetGroup || "-";
      const label = row.category || row.fileName || `ack #${row.announcementId || ""}`;
      const tx = row.transactionHash || "";
      const href = txLink(tx);
      const txCell = href && href !== tx ? `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${escapeHtml(shortAddress(tx))}</a>` : escapeHtml(shortAddress(tx));

      return `
        <tr>
          <td>${escapeHtml(row.type)}</td>
          <td>${escapeHtml(label)}</td>
          <td>${escapeHtml(target)}</td>
          <td>${escapeHtml(formatTs(row.blockTimestamp || row.timestamp))}</td>
          <td>${txCell}</td>
        </tr>
      `;
    })
    .join("");

  historyTable.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Type</th>
          <th>Detail</th>
          <th>Groupe</th>
          <th>Date</th>
          <th>Transaction</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

connectBtn.addEventListener("click", async () => {
  try {
    const address = await connectWallet();
    currentAddress = address;
    setStatus(`Connecte: ${shortAddress(address)}`);
    await loadProfile(address);
  } catch (error) {
    setStatus(error.message);
  }
});

announcementForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentAddress) {
    announcementResult.textContent = "Connecte MetaMask d'abord.";
    return;
  }

  try {
    const payload = {
      category: document.getElementById("annCategory").value,
      targetGroup: document.getElementById("annGroup").value,
      content: document.getElementById("annContent").value,
      teacherAddress: currentAddress,
    };

    const data = await fetchJson("/api/announcement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    announcementResult.innerHTML = `<span class='status-ok'>Publiee (#${data.announcementId})</span> - TX: ${data.txHash}`;
  } catch (error) {
    announcementResult.innerHTML = `<span class='status-ko'>${error.message}</span>`;
  }
});

documentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentAddress) {
    documentResult.textContent = "Connecte MetaMask d'abord.";
    return;
  }

  try {
    const payload = {
      fileName: document.getElementById("docName").value,
      targetGroup: document.getElementById("docGroup").value,
      textContent: document.getElementById("docText").value,
      teacherAddress: currentAddress,
    };

    const data = await fetchJson("/api/document", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    documentResult.innerHTML = `<span class='status-ok'>Document enregistre</span> - Hash: ${data.docHash}`;
  } catch (error) {
    documentResult.innerHTML = `<span class='status-ko'>${error.message}</span>`;
  }
});

loadAcksBtn.addEventListener("click", async () => {
  try {
    await loadAcks();
  } catch (error) {
    acksTable.innerHTML = `<p class='status-ko'>${error.message}</p>`;
  }
});

loadHistoryBtn.addEventListener("click", async () => {
  try {
    await loadHistory();
  } catch (error) {
    historyTable.innerHTML = `<p class='status-ko'>${error.message}</p>`;
  }
});
