import hre from "hardhat";
import { createPublicClient, createWalletClient, encodeDeployData, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

async function main() {
  console.log("🚀 Début du déploiement des contrats académiques...");

  const rpcUrl = process.env.RPC_URL ?? "http://127.0.0.1:8545";
  const transport = http(rpcUrl);

  const publicClient = createPublicClient({ transport });
  const privateKeyValue = typeof process.env.PROFESSOR_PRIVATE_KEY === "string" ? process.env.PROFESSOR_PRIVATE_KEY.trim() : "";
  const hasPrivateKey = privateKeyValue.length > 0;

  const account = hasPrivateKey
    ? privateKeyToAccount(privateKeyValue.startsWith("0x") ? privateKeyValue : `0x${privateKeyValue}`)
    : null;

  const unlockedAccounts = hasPrivateKey
    ? []
    : await publicClient.request({ method: "eth_accounts" });

  const deploymentAddress = account?.address ?? unlockedAccounts[0];

  if (!deploymentAddress) {
    throw new Error("No deployment account available. Set PROFESSOR_PRIVATE_KEY or start a localhost node with unlocked accounts.");
  }

  const walletClient = account ? createWalletClient({ account, transport }) : null;

  console.log(`🌐 Réseau RPC : ${rpcUrl}`);
  console.log(`👤 Compte Admin Déployeur : ${deploymentAddress}`);

  const roleManagerArtifact = await hre.artifacts.readArtifact("RoleManager");
  const announcementLogArtifact = await hre.artifacts.readArtifact("AnnouncementLog");
  const documentRegistryArtifact = await hre.artifacts.readArtifact("DocumentRegistry");
  const acknowledgmentLogArtifact = await hre.artifacts.readArtifact("AcknowledgmentLog");

  async function deployArtifact(artifact, args) {
    const data = encodeDeployData({ abi: artifact.abi, bytecode: artifact.bytecode, args });

    if (walletClient) {
      const hash = await walletClient.sendTransaction({
        account,
        data,
        to: undefined,
      });
      return publicClient.waitForTransactionReceipt({ hash });
    }

    const hash = await publicClient.request({
      method: "eth_sendTransaction",
      params: [
        {
          from: deploymentAddress,
          data,
        },
      ],
    });

    return publicClient.waitForTransactionReceipt({ hash });
  }

  // 1. Déploiement de RoleManager
  console.log("\n1/4 Déploiement de RoleManager...");
  const roleManagerReceipt = await deployArtifact(roleManagerArtifact, [deploymentAddress]);
  const roleManager = roleManagerReceipt.contractAddress;
  console.log(`✅ RoleManager déployé à l'adresse : ${roleManager}`);

  // 2. Déploiement de AnnouncementLog
  console.log("\n2/4 Déploiement de AnnouncementLog...");
  const announcementLogReceipt = await deployArtifact(announcementLogArtifact, [roleManager]);
  const announcementLog = announcementLogReceipt.contractAddress;
  console.log(`✅ AnnouncementLog déployé à l'adresse : ${announcementLog}`);

  // 3. Déploiement de DocumentRegistry
  console.log("\n3/4 Déploiement de DocumentRegistry...");
  const documentRegistryReceipt = await deployArtifact(documentRegistryArtifact, [roleManager]);
  const documentRegistry = documentRegistryReceipt.contractAddress;
  console.log(`✅ DocumentRegistry déployé à l'adresse : ${documentRegistry}`);

  // 4. Déploiement de AcknowledgmentLog
  console.log("\n4/4 Déploiement de AcknowledgmentLog...");
  const acknowledgmentLogReceipt = await deployArtifact(acknowledgmentLogArtifact, [roleManager, announcementLog]);
  const acknowledgmentLog = acknowledgmentLogReceipt.contractAddress;
  console.log(`✅ AcknowledgmentLog déployé à l'adresse : ${acknowledgmentLog}`);

  console.log("\n🎉 Tous les contrats ont été déployés avec succès sur votre réseau local !");
}

main()
  .then(() => {
    process.exitCode = 0;
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });