import "@nomicfoundation/hardhat-toolbox-viem";

/** @type {import('hardhat/config').HardhatUserConfig} */
const config = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },
  networks: {
    hardhat: {
      // Sous Hardhat 3, on spécifie explicitement le type du réseau simulé
      type: "edr-simulated" 
    },
    localhost: {
      url: "http://127.0.0.1:8545"
    }
  }
};

export default config;
