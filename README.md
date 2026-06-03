# Sample Hardhat 3 Project (`node:test` and `viem`)

This project showcases a Hardhat 3 project using the native Node.js test runner (`node:test`) and the `viem` library for Ethereum interactions.

To learn more about Hardhat 3, please visit the [Getting Started guide](https://hardhat.org/docs/getting-started#getting-started-with-hardhat-3). To share your feedback, join our [Hardhat 3](https://hardhat.org/hardhat3-telegram-group) Telegram group or [open an issue](https://github.com/NomicFoundation/hardhat/issues/new) in our GitHub issue tracker.

## Project Overview

This example project includes:

- A simple Hardhat configuration file.
- Foundry-compatible Solidity unit tests.
- TypeScript integration tests using [`node:test`](nodejs.org/api/test.html), the new Node.js native test runner, and [`viem`](https://viem.sh/).
- Examples demonstrating how to connect to different types of networks, including locally simulating OP mainnet.

## Usage

### Running Tests

To run all the tests in the project, execute the following command:

```shell
npx hardhat test
```

You can also selectively run the Solidity or `node:test` tests:

```shell
npx hardhat test solidity
npx hardhat test nodejs
```

### Make a deployment to Sepolia

This project includes an example Ignition module to deploy the contract. You can deploy this module to a locally simulated chain or to Sepolia.

To run the deployment to a local chain:

```shell
npx hardhat ignition deploy ignition/modules/Counter.ts
```

To run the deployment to Sepolia, you need an account with funds to send the transaction. The provided Hardhat configuration includes a Configuration Variable called `SEPOLIA_PRIVATE_KEY`, which you can use to set the private key of the account you want to use.

You can set the `SEPOLIA_PRIVATE_KEY` variable using the `hardhat-keystore` plugin or by setting it as an environment variable.

To set the `SEPOLIA_PRIVATE_KEY` config variable using `hardhat-keystore`:

```shell
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

After setting the variable, you can run the deployment with the Sepolia network:

```shell
npx hardhat ignition deploy --network sepolia ignition/modules/Counter.ts
```

## Backend Node.js API with RAG Agent

This repository now includes a backend API in `serveur/src/server.js`.

### Start backend

1. Copy `.env.example` to `.env` and fill RPC URL, contract addresses, and private key.
2. Start the API:

```shell
npm run backend:start
```

### RAG pipeline

1. Indexation: each announcement/document is chunked and embedded.
2. Retrieval: question embedding is compared against chunk vectors with cosine similarity.
3. Generation: top K chunks are injected into the LLM prompt.

Permission filtering is applied before generation: only chunks tagged `all` or matching the student group are retrieved.

### API Endpoints

- `POST /api/announcement`
- `POST /api/document`
- `POST /api/chat`
- `GET /api/announcements`
- `POST /api/acknowledge/:id`
- `GET /api/verify/:id`
- `POST /api/verify/document`
- `GET /api/profile/:address`
- `GET /api/acknowledgments`
- `GET /api/history/onchain`

## Frontend DApp (HTML/CSS/JS pur)

The frontend is served by the backend at `/dapp`:

- Student app: `/dapp/student.html`
- Teacher app: `/dapp/teacher.html`

### Features

- MetaMask wallet connection (wallet = identity)
- Student chat panel connected to `/api/chat`
- Student announcements filtered by role/group from `RoleManager`
- Student "J'ai lu" button signing `acknowledge` with MetaMask
- Document drag/drop verification against on-chain SHA-256 hash
- Teacher announcement publishing and document indexing
- Teacher acknowledgment tracking table
- Teacher on-chain activity history
