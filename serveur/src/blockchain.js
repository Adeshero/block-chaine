import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  getContract,
  http,
  isAddress,
  parseAbi,
  parseAbiItem,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const announcementAbi = parseAbi([
  "event AnnouncementPublished(uint256 indexed id, bytes32 indexed contentHash, string category, string indexed targetGroup, uint256 timestamp, address publisher)",
  "function publish(bytes32 _contentHash, string _category, string _targetGroup) returns (uint256)",
  "function announcementCount() view returns (uint256)",
  "function announcements(uint256 id) view returns (uint256, bytes32, string, string, uint256, address)",
  "function verify(uint256 _id, bytes32 _hashToVerify) view returns (bool)",
]);

const documentAbi = parseAbi([
  "event DocumentRegistered(bytes32 indexed docHash, string fileName, string indexed targetGroup, address uploader)",
  "function register(bytes32 _docHash, string _fileName, string _targetGroup)",
  "function verifyDocument(bytes32 _docHash) view returns (bool)",
]);

const ackAbi = parseAbi([
  "event Acknowledged(uint256 indexed announcementId, address indexed student, uint256 timestamp)",
  "function acknowledge(uint256 _announcementId)",
  "function acknowledgments(uint256, address) view returns (bool)",
]);

const roleManagerAbi = parseAbi([
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "function getGroup(address account) view returns (string)",
  "function PROFESSOR_ROLE() view returns (bytes32)",
  "function STUDENT_ROLE() view returns (bytes32)",
]);

const announcementPublishedEvent = parseAbiItem(
  "event AnnouncementPublished(uint256 indexed id, bytes32 indexed contentHash, string category, string indexed targetGroup, uint256 timestamp, address publisher)",
);
const documentRegisteredEvent = parseAbiItem(
  "event DocumentRegistered(bytes32 indexed docHash, string fileName, string indexed targetGroup, address uploader)",
);
const acknowledgedEvent = parseAbiItem(
  "event Acknowledged(uint256 indexed announcementId, address indexed student, uint256 timestamp)",
);

function assertAddress(name, value) {
  if (!isAddress(value)) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
}

function wait(receiptPromise) {
  return receiptPromise.then((receipt) => {
    if (receipt.status !== "success") {
      throw new Error("Transaction reverted on-chain");
    }
    return receipt;
  });
}

export function createBlockchainClient(cfg) {
  assertAddress("ROLE_MANAGER_ADDRESS", cfg.roleManagerAddress);
  assertAddress("ANNOUNCEMENT_LOG_ADDRESS", cfg.announcementLogAddress);
  assertAddress("DOCUMENT_REGISTRY_ADDRESS", cfg.documentRegistryAddress);
  assertAddress("ACKNOWLEDGMENT_LOG_ADDRESS", cfg.acknowledgmentLogAddress);

  const professorAccount = privateKeyToAccount(cfg.professorPrivateKey);
  const transport = http(cfg.rpcUrl);

  const publicClient = createPublicClient({ transport });
  const professorWalletClient = createWalletClient({
    account: professorAccount,
    transport,
  });

  const announcement = getContract({
    address: cfg.announcementLogAddress,
    abi: announcementAbi,
    client: { public: publicClient, wallet: professorWalletClient },
  });

  const documentRegistry = getContract({
    address: cfg.documentRegistryAddress,
    abi: documentAbi,
    client: { public: publicClient, wallet: professorWalletClient },
  });

  const acknowledgment = getContract({
    address: cfg.acknowledgmentLogAddress,
    abi: ackAbi,
    client: { public: publicClient, wallet: professorWalletClient },
  });

  const roleManager = getContract({
    address: cfg.roleManagerAddress,
    abi: roleManagerAbi,
    client: { public: publicClient, wallet: professorWalletClient },
  });

  async function publishAnnouncement({ contentHash, category, targetGroup }) {
    const txHash = await announcement.write.publish([contentHash, category, targetGroup]);
    await wait(publicClient.waitForTransactionReceipt({ hash: txHash }));
    const announcementId = await announcement.read.announcementCount();

    return { txHash, announcementId };
  }

  async function registerDocument({ docHash, fileName, targetGroup }) {
    const txHash = await documentRegistry.write.register([docHash, fileName, targetGroup]);
    await wait(publicClient.waitForTransactionReceipt({ hash: txHash }));
    return { txHash };
  }

  async function getAnnouncement(announcementId) {
    const id = BigInt(announcementId);
    const [annId, contentHash, category, targetGroup, timestamp, publisher] = await announcement.read.announcements([id]);

    return {
      id: annId,
      contentHash,
      category,
      targetGroup,
      timestamp,
      publisher,
    };
  }

  async function listAnnouncements() {
    const count = await announcement.read.announcementCount();
    const output = [];

    for (let i = 1n; i <= count; i += 1n) {
      output.push(await getAnnouncement(i));
    }

    return output;
  }

  async function verifyAnnouncementHash(announcementId, contentHash) {
    return announcement.read.verify([BigInt(announcementId), contentHash]);
  }

  async function verifyDocumentHash(docHash) {
    return documentRegistry.read.verifyDocument([docHash]);
  }

  async function getUserGroup(address) {
    if (!isAddress(address)) {
      return "";
    }

    return roleManager.read.getGroup([address]);
  }

  async function isProfessor(address) {
    if (!isAddress(address)) {
      return false;
    }

    const professorRole = await roleManager.read.PROFESSOR_ROLE();
    return roleManager.read.hasRole([professorRole, address]);
  }

  async function getUserProfile(address) {
    if (!isAddress(address)) {
      return {
        address,
        group: "",
        isProfessor: false,
        isStudent: false,
      };
    }

    const [group, professorRole, studentRole] = await Promise.all([
      roleManager.read.getGroup([address]),
      roleManager.read.PROFESSOR_ROLE(),
      roleManager.read.STUDENT_ROLE(),
    ]);

    const [isProfessorRole, isStudentRole] = await Promise.all([
      roleManager.read.hasRole([professorRole, address]),
      roleManager.read.hasRole([studentRole, address]),
    ]);

    return {
      address,
      group,
      isProfessor: isProfessorRole,
      isStudent: isStudentRole,
    };
  }

  async function mapLogsWithBlockTimestamp(logs, mapper) {
    const blockNumbers = [...new Set(logs.map((log) => log.blockNumber))];
    const blocks = await Promise.all(
      blockNumbers.map(async (blockNumber) => {
        const block = await publicClient.getBlock({ blockNumber });
        return [blockNumber.toString(), Number(block.timestamp)];
      }),
    );
    const timestampByBlock = new Map(blocks);

    return logs.map((log) => {
      const blockTimestamp = timestampByBlock.get(log.blockNumber.toString()) ?? 0;
      return mapper(log, blockTimestamp);
    });
  }

  async function getAnnouncementHistory() {
    const logs = await publicClient.getLogs({
      address: cfg.announcementLogAddress,
      event: announcementPublishedEvent,
      fromBlock: 0n,
      toBlock: "latest",
    });

    return mapLogsWithBlockTimestamp(logs, (log, blockTimestamp) => ({
      type: "announcement",
      blockNumber: Number(log.blockNumber),
      transactionHash: log.transactionHash,
      blockTimestamp,
      id: log.args.id?.toString() ?? "",
      contentHash: log.args.contentHash,
      category: log.args.category,
      targetGroup: log.args.targetGroup,
      publisher: log.args.publisher,
      timestamp: Number(log.args.timestamp ?? 0n),
    }));
  }

  async function getDocumentHistory() {
    const logs = await publicClient.getLogs({
      address: cfg.documentRegistryAddress,
      event: documentRegisteredEvent,
      fromBlock: 0n,
      toBlock: "latest",
    });

    return mapLogsWithBlockTimestamp(logs, (log, blockTimestamp) => ({
      type: "document",
      blockNumber: Number(log.blockNumber),
      transactionHash: log.transactionHash,
      blockTimestamp,
      docHash: log.args.docHash,
      fileName: log.args.fileName,
      targetGroup: log.args.targetGroup,
      uploader: log.args.uploader,
    }));
  }

  async function getAcknowledgmentHistory(announcementId) {
    const filters = {
      address: cfg.acknowledgmentLogAddress,
      event: acknowledgedEvent,
      fromBlock: 0n,
      toBlock: "latest",
    };

    if (announcementId !== undefined && announcementId !== null) {
      filters.args = { announcementId: BigInt(announcementId) };
    }

    const logs = await publicClient.getLogs(filters);

    return mapLogsWithBlockTimestamp(logs, (log, blockTimestamp) => ({
      type: "acknowledgment",
      blockNumber: Number(log.blockNumber),
      transactionHash: log.transactionHash,
      blockTimestamp,
      announcementId: log.args.announcementId?.toString() ?? "",
      student: log.args.student,
      timestamp: Number(log.args.timestamp ?? 0n),
    }));
  }

  async function acknowledgeWithPrivateKey({ announcementId, studentPrivateKey }) {
    const account = privateKeyToAccount(studentPrivateKey);
    const walletClient = createWalletClient({ account, transport });

    const txHash = await walletClient.writeContract({
      address: cfg.acknowledgmentLogAddress,
      abi: ackAbi,
      functionName: "acknowledge",
      args: [BigInt(announcementId)],
      account,
    });

    await wait(publicClient.waitForTransactionReceipt({ hash: txHash }));
    return { txHash, studentAddress: account.address };
  }

  function buildAcknowledgeTransaction({ announcementId }) {
    return {
      to: cfg.acknowledgmentLogAddress,
      data: encodeFunctionData({
        abi: ackAbi,
        functionName: "acknowledge",
        args: [BigInt(announcementId)],
      }),
      value: "0x0",
    };
  }

  async function isAcknowledged(announcementId, studentAddress) {
    return acknowledgment.read.acknowledgments([BigInt(announcementId), studentAddress]);
  }

  return {
    publicClient,
    professorAddress: professorAccount.address,
    publishAnnouncement,
    registerDocument,
    getAnnouncement,
    listAnnouncements,
    verifyAnnouncementHash,
    verifyDocumentHash,
    getUserGroup,
    getUserProfile,
    isProfessor,
    acknowledgeWithPrivateKey,
    buildAcknowledgeTransaction,
    isAcknowledged,
    getAnnouncementHistory,
    getDocumentHistory,
    getAcknowledgmentHistory,
  };
}
