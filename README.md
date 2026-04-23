# DAO Voting - Gasless Meta-Transaction Voting System

A decentralized autonomous organization (DAO) voting system with gasless meta-transaction support (EIP-2771). This project enables DAO members to participate in governance without paying for gas fees.

## Watch the full Demo

- **Peter-Dubin_Ethereum-practice_DAO-Voting**: https://drive.google.com/file/d/1r2jlcx8R6-8nJu1z5alYaIFpbjrUOG-J/view?usp=sharing

## Table of Contents

- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Deployment](#deployment)
- [Usage Guide](#usage-guide)
- [Testing](#testing)
- [Smart Contracts](#smart-contracts)

---

## Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           User Interface (Web)                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │                    Next.js Frontend                              │   │
│  │  • Wallet Connection (MetaMask)                                 │   │
│  │  • Proposal Management UI                                        │   │
│  │  • Voting Interface                                              │   │
│  │  • Meta-transaction Signing                                      │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        Relayer Service (API)                           │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  /api/relay - Forwards signed meta-transactions to blockchain    │   │
│  │  • Verifies off-chain signatures                                 │   │
│  │  • Pays gas on behalf of users                                   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      Blockchain Layer (Ethereum)                      │
│  ┌──────────────────────────┐    ┌──────────────────────────────┐     │
│  │   MinimalForwarder       │    │         DAOVoting            │     │
│  │   (EIP-2771)             │    │                              │     │
│  │  • Verifies signatures   │◄───│  • Proposal Management      │     │
│  │  • Executes meta-txs     │    │  • Voting Logic              │     │
│  │  • Tracks nonces         │    │  • Fund Management           │     │
│  └──────────────────────────┘    │  • Execution                 │     │
│                                   └──────────────────────────────┘     │
└─────────────────────────────────────────────────────────────────────────┘
```

### Meta-Transaction Flow

```
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐     ┌──────────────┐
│   User     │     │   Frontend   │     │    Relayer     │     │  Blockchain  │
└──────┬──────┘     └──────┬───────┘     └───────┬─────────┘     └──────┬───────┘
       │                  │                      │                      │
       │ 1. Signs tx      │                      │                      │
       │────────────────►│                      │                      │
       │                  │                      │                      │
       │                  │ 2. Sends signed req  │                      │
       │                  │────────────────────►│                      │
       │                  │                      │                      │
       │                  │                      │ 3. Verifies sig      │
       │                  │                      │    & executes        │
       │                  │                      │────────────────────►│
       │                  │                      │                      │
       │                  │                      │    4. Event/log     │◄────┐
       │                  │                      │◄────────────────────┘     │
       │                  │                      │                      │
       │    5. Success    │◄─────────────────────│                      │
       │◄─────────────────│                      │                      │
       │                  │                      │                      │
```

---

## Project Structure

```
dao_voting/
├── sc/                          # Smart Contracts (Foundry)
│   ├── src/
│   │   ├── DAOVoting.sol       # Main DAO voting contract
│   │   └── MinimalForwarder.sol # EIP-2771 meta-transaction forwarder
│   ├── test/
│   │   ├── DAOVoting.t.sol    # Contract tests
│   │   └── Counter.t.sol      # Sample test
│   ├── script/
│   │   └── Deploy.s.sol        # Deployment scripts
│   ├── foundry.toml           # Foundry configuration
│   └── lib/                   # Dependencies (forge-std, OpenZeppelin)
│
├── web/                        # Frontend (Next.js)
│   ├── app/
│   │   ├── page.tsx          # Main page
│   │   ├── layout.tsx        # Root layout
│   │   ├── providers.tsx     # Web3 providers
│   │   └── api/relay/        # Relayer API endpoint
│   ├── components/           # React components
│   ├── context/              # React context (Web3)
│   ├── lib/                  # Utilities
│   └── package.json
│
├── console_scripts/          # Shell scripts
│   ├── deploy-local.sh      # Local blockchain deployment
│   ├── keeper.sh            # Automation script
│   └── advance-time.sh      # Time manipulation
│
└── README.md                 # This file
```

---

## Installation

### Prerequisites

- **Node.js** >= 18.0.0
- **npm** or **yarn**
- **Foundry** (for smart contracts)
- **Git**

### 1. Clone the Repository

```bash
git clone <repository-url>
cd dao_voting
```

### 2. Install Frontend Dependencies

```bash
cd web
npm install
```

### 3. Install Smart Contract Dependencies

```bash
cd ../sc
forge install
```

---

## Deployment

### Option 1: Local Development (Recommended)

Start a local Ethereum node (Anvil) and deploy contracts:

```bash
# From project root
cd console_scripts
./deploy-local.sh
```

This script will:
1. Start a local Anvil node
2. Deploy the MinimalForwarder contract
3. Deploy the DAOVoting contract
4. Update the configuration files with contract addresses

### Option 2: Testnet Deployment

Deploy to a testnet (Sepolia):

```bash
cd sc

# Set up environment variables
cp .env.example .env
# Edit .env with your private key and RPC URL

# Deploy to Sepolia
forge script script/Deploy.s.sol:DeployScript --rpc-url $SEPOLIA_RPC_URL --broadcast --verify
```

### Option 3: Mainnet Deployment

```bash
cd sc
forge script script/Deploy.s.sol:DeployScript --rpc-url $MAINNET_RPC_URL --broadcast --verify -i
```

---

## Usage Guide

### Starting the Development Environment

#### 1. Start the Local Blockchain

```bash
cd console_scripts
./deploy-local.sh
```

#### 2. Start the Frontend

```bash
cd web
npm run dev
```

The application will be available at `http://localhost:3000`

### Using the Application

#### Connecting Wallet

1. Open the application in your browser
2. Click "Connect Wallet" button
3. Approve the MetaMask connection request
4. Your address will be displayed in the header

#### Funding the DAO

1. Ensure you have ETH in your wallet
2. Click "Fund DAO" button
3. Enter the amount of ETH to deposit
4. Confirm the transaction in MetaMask

#### Creating a Proposal

1. Ensure your balance meets the proposal creation threshold (10% of total DAO funds)
2. Click "Create Proposal" button
3. Fill in the proposal details:
   - Recipient address
   - Amount to transfer
   - Deadline (when voting ends)
   - Description
4. Sign the meta-transaction (no gas required!)

#### Voting on a Proposal

1. Ensure your balance meets the minimum voting requirement
2. Browse active proposals on the main page
3. Click "Vote" on a proposal
4. Select your vote (YES, NO, or ABSTAIN)
5. Sign the meta-transaction (no gas required!)

#### Executing a Proposal

After the voting deadline passes and the execution delay (1 day) elapses:
1. The proposal becomes executable if YES votes > NO votes
2. Anyone can execute the proposal
3. Click "Execute" on the approved proposal
4. The funds will be transferred to the recipient

---

## Testing

### Smart Contract Tests

Run all tests:

```bash
cd sc
forge test
```

Run with gas report:

```bash
forge test --gas-report
```

Run specific test:

```bash
forge test --match-test testVote
```

### Test Coverage

Generate coverage report:

```bash
cd sc
forge coverage
```

Target: >80% coverage

### Frontend Tests

```bash
cd web
npm test
```

---

## Smart Contracts

### DAOVoting.sol

The main DAO voting contract with the following features:

- **Token-based voting**: Voting power is determined by ETH balance in the DAO
- **Proposal creation**: Members with >=10% of total DAO funds can create proposals
- **Voting**: Members with minimum balance can vote YES, NO, or ABSTAIN
- **Proposal execution**: After deadline + 1 day delay, approved proposals can be executed
- **Meta-transactions**: Supports EIP-2771 for gasless transactions

**Key Parameters:**
- `PROPOSAL_CREATION_THRESHOLD_PERCENT`: 10%
- `EXECUTION_DELAY`: 1 day
- `minimumBalanceToVote`: Configurable (set at deployment)

### MinimalForwarder.sol

EIP-2771 compliant meta-transaction forwarder:

- Verifies off-chain signatures using EIP-712
- Maintains nonce per user to prevent replay attacks
- Executes transactions on behalf of users
- Relayers pay gas on behalf of users

---

## Environment Variables

### Smart Contracts (.env)

```env
PRIVATE_KEY=your_private_key
RPC_URL=your_rpc_url
```

### Frontend (.env.local)

```env
NEXT_PUBLIC_DAO_ADDRESS=0x...
NEXT_PUBLIC_FORWARDER_ADDRESS=0x...
NEXT_PUBLIC_ANVIL_URL=http://localhost:8545
```

---

## Security Considerations

1. **Trusted Forwarder**: The MinimalForwarder is a trusted component. Ensure only verified relayers are used.
2. **Signature Verification**: Always verify signatures server-side before submitting meta-transactions.
3. **Reentrancy**: The contracts use checks-effects-interactions pattern to prevent reentrancy.
4. **Access Control**: Proposal creation requires meeting the threshold balance.

---

## License

MIT
