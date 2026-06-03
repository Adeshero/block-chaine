import hre from "hardhat";

async function main() {
  console.log("🚀 Début du déploiement des contrats académiques...");

  // Récupérer le compte par défaut (l'admin qui déploie)
  const [adminWallet] = await hre.viem.getWalletClients();
  console.log(`👤 Compte Admin Déployeur : ${adminWallet.account.address}`);

  // 1. Déploiement de RoleManager
  console.log("\n1/4 Déploiement de RoleManager...");
  const roleManager = await hre.viem.deployContract("RoleManager", [adminWallet.account.address]);
  console.log(`✅ RoleManager déployé à l'adresse : ${roleManager.address}`);

  // 2. Déploiement de AnnouncementLog
  console.log("\n2/4 Déploiement de AnnouncementLog...");
  const announcementLog = await hre.viem.deployContract("AnnouncementLog", [roleManager.address]);
  console.log(`✅ AnnouncementLog déployé à l'adresse : ${announcementLog.address}`);

  // 3. Déploiement de DocumentRegistry
  console.log("\n3/4 Déploiement de DocumentRegistry...");
  const documentRegistry = await hre.viem.deployContract("DocumentRegistry", [roleManager.address]);
  console.log(`✅ DocumentRegistry déployé à l'adresse : ${documentRegistry.address}`);

  // 4. Déploiement de AcknowledgmentLog
  console.log("\n4/4 Déploiement de AcknowledgmentLog...");
  const acknowledgmentLog = await hre.viem.deployContract("AcknowledgmentLog", [
    roleManager.address,
    announcementLog.address,
  ]);
  console.log(`✅ AcknowledgmentLog déployé à l'adresse : ${acknowledgmentLog.address}`);

  console.log("\n🎉 Tous les contrats ont été déployés avec succès sur votre réseau local !");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });