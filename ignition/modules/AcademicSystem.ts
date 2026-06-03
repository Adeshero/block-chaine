import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const AcademicSystemModule = buildModule("AcademicSystemModule", (m) => {
  // On récupère le compte admin par défaut pour l'initialisation du RoleManager
  const defaultAdmin = m.getAccount(0);

  // 1. Déploiement de RoleManager
  const roleManager = m.contract("RoleManager", [defaultAdmin]);

  // 2. Déploiement de AnnouncementLog (dépend de roleManager)
  const announcementLog = m.contract("AnnouncementLog", [roleManager]);

  // 3. Déploiement de DocumentRegistry (dépend de roleManager)
  const documentRegistry = m.contract("DocumentRegistry", [roleManager]);

  // 4. Déploiement de AcknowledgmentLog (dépend de roleManager et announcementLog)
  const acknowledgmentLog = m.contract("AcknowledgmentLog", [roleManager, announcementLog]);

  return { roleManager, announcementLog, documentRegistry, acknowledgmentLog };
});

export default AcademicSystemModule;