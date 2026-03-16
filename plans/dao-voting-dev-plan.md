# DAO Voting with Gasless Meta-Transactions Implementation Plan

## 1. Project Overview

This project implements a complete DAO (Decentralized Autonomous Organization) voting system that enables users to vote on proposals **without paying gas fees** using meta-transactions (EIP-2771). The system consists of three main components: Solidity smart contracts (Foundry), a Next.js 15 frontend, and a relayer service.

---

## 2. Architecture Diagram

```mermaid
flowchart TB
    subgraph Blockchain["Blockchain (EVM)"]
        MC[MinimalForwarder<br/>EIP-2771]
        DAO[DAO Voting Contract]
    end
    
    subgraph Frontend["Next.js 15 Frontend"]
        WC[Wallet Connection]
        FP[Funding Panel]
        CP[Create Proposal]
        PL[Proposal List]
        VB[Vote Buttons]
    end
    
    subgraph Relayer["Relayer Service"]
        AR[/api/relay]
        DM[Daemon Service]
    end
    
    subgraph Users["Users"]
        UA[User A]
        UB[User B]
        UC[User C]
    end
    
    UA --> WC
    UB --> WC
    UC --> WC
    
    WC --> FP
    FP -->|fundDAO| DAO
    FP -->|meta-tx| MC
    
    WC --> CP
    CP -->|createProposal| DAO
    
    WC --> PL
    PL --> VB
    VB -->|sign vote| UA
    VB -->|sign vote| UB
    VB -->|sign vote| UC
    
    UA --> AR
    UB --> AR
    UC --> AR
    
    AR --> MC
    MC --> DAO
    
    DM -->|executeProposal| DAO
```

---

## 3. Smart Contracts Implementation (Part 1)

### 3.1 Project Setup

```bash
forge init sc
cd sc
forge install OpenZeppelin/openzeppelin-contracts
```

### 3.2 MinimalForwarder Contract (EIP-2771)

**File:** `sc/src/MinimalForwarder.sol`

**Purpose:** Act as a relayer for meta-transactions, validating off-chain signatures and executing calls on behalf of users.

**Key Functions:**
- `verify(ForwardRequest memory req, bytes calldata signature) external view returns (bool)` — Validates the signature and meta-transaction data
- `execute(ForwardRequest memory req, bytes calldata signature) external payable returns (bool, bytes memory)` — Executes the validated meta-transaction
- `getNonce(address from) external view returns (uint256)` — Returns current nonce for a user

**Implementation Details:**
- Use ECDSA for signature verification (OpenZeppelin's EIP712 signer)
- Maintain nonces per user to prevent replay attacks
- Forwarder must have sufficient ETH balance to pay for gas
- Implement `TrustedForwarder` interface for ERC2771 compatibility

### 3.3 DAO Voting Contract

**File:** `sc/src/DAOVoting.sol`

**Data Structures:**

```solidity
struct Proposal {
    uint256 id;
    address recipient;
    uint256 amount;
    uint256 deadline;
    uint256 yesVotes;
    uint256 noVotes;
    uint256 abstainVotes;
    bool executed;
    mapping(address => VoteType) votes;
}

enum VoteType { NONE, YES, NO, ABSTAIN }
```

**Key Functions:**
- `fundDAO() external payable` — Receive ETH funding
- `createProposal(address recipient, uint256 amount, uint256 deadline) external` — Create a new proposal (requires ≥10% of total DAO balance)
- `vote(uint256 proposalId, VoteType voteType) external` — Cast a vote (normal or via meta-tx)
- `executeProposal(uint256 proposalId) external` — Execute approved proposal after deadline + timelock
- `getProposal(uint256 proposalId) external view returns (Proposal memory)` — Get proposal details
- `getUserBalance(address user) external view returns (uint256)` — Get user's DAO balance

**Voting Rules:**
- Minimum balance required to vote (configurable)
- One vote per user per proposal
- Three vote types: YES, NO, ABSTAIN
- Users can change their vote before the deadline

**Execution Rules:**
- Deadline must have passed
- YES votes must exceed NO votes
- Wait additional security period (timelock)
- Automatically transfer ETH to beneficiary

### 3.4 Test Suite

**File:** `sc/test/DAOVoting.t.sol`

**Required Tests:**
- Proposal creation (success and failure cases)
- Normal voting (YES/NO/ABSTAIN)
- Gasless voting via MinimalForwarder
- Proposal execution (approved and rejected)
- Edge cases: double voting, insufficient balance, expired deadline

---

## 4. Frontend Implementation (Part 2)

### 4.1 Project Setup

```bash
npx create-next-app@latest web --typescript --tailwind --app
cd web
npm install ethers
```

### 4.2 Environment Configuration

**File:** `sc/.env`
```
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
RPC_URL=http://127.0.0.1:8545
MINIMUM_BALANCE=100000000000000000
```

**File:** `web/.env.local`
```
# Smart Contract Addresses (Public)
NEXT_PUBLIC_DAO_CONTRACT_ADDRESS=0x...
NEXT_PUBLIC_FORWARDER_CONTRACT_ADDRESS=0x...

# Relayer Configuration (Private - Server Side Only)
RELAYER_PRIVATE_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
RELAYER_ADDRESS=0x70997970C51812dc3A010C7d01b50e0d17dc79C8

# Blockchain RPC URL
RPC_URL=http://127.0.0.1:8545
```

**Chain ID:** 31337 (Anvil local)

### 4.3 Components Architecture

```
web/app/
├── page.tsx                 # Main dashboard
├── layout.tsx               # Root layout with providers
├── globals.css              # Global styles
├── providers.tsx           # Wallet context provider
├── context/
│   └── WalletContext.tsx    # Wallet state management
├── components/
│   ├── ConnectWallet.tsx    # Wallet connection button
│   ├── FundingPanel.tsx     # ETH deposit/withdraw
│   ├── CreateProposal.tsx  # Proposal creation form
│   ├── ProposalList.tsx    # List all proposals
│   ├── ProposalCard.tsx    # Individual proposal display
│   └── VoteButtons.tsx     # Voting interface
├── lib/
│   ├── contracts.ts        # Contract ABIs and addresses
│   ├── signatures.ts       # EIP-712 signing utilities
│   └── relayer.ts          # Relayer API client
└── api/
    └── relay/
        └── route.ts         # Relayer endpoint
```

### 4.4 Component Details

#### 4.4.1 ConnectWallet.tsx
- Connect/disconnect MetaMask button
- Display connected address (truncated)
- Show user ETH balance
- Handle account/network change events

#### 4.4.2 FundingPanel.tsx
- Input field for ETH amount
- Deposit button (calls `fundDAO`)
- Display user's DAO balance
- Display total DAO balance

#### 4.4.3 CreateProposal.tsx
- Form fields: recipient address, amount (ETH), deadline
- Validation: user must have ≥10% of DAO balance
- Transaction feedback (pending/success/error)
- Disable form if insufficient balance

#### 4.4.4 ProposalList.tsx
- Fetch all proposals from contract
- Render ProposalCard for each
- Filter by status (active/executed/rejected)

#### 4.4.5 ProposalCard.tsx
- Display: ID, recipient, amount, deadline
- Vote counts: YES/NO/ABSTAIN (with progress bars)
- Status badge: Active/Approved/Rejected/Executed
- Show user's current vote
- Include VoteButtons for active proposals

#### 4.4.6 VoteButtons.tsx
- Three buttons: YES, NO, ABSTAIN
- Two modes: direct transaction or gasless
- Gasless mode: generate EIP-712 signature, send to relayer
- Show transaction status
- Highlight current user's vote

### 4.5 Gasless Voting Flow

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Relayer
    participant MinimalForwarder
    participant DAO
    
    User->>Frontend: Click "Vote YES"
    Frontend->>Frontend: Generate EIP-712 vote message
    Frontend->>User: Request MetaMask signature
    User->>Frontend: Return signed vote
    Frontend->>Relayer: POST /api/relay with signed vote
    Relayer->>MinimalForwarder: execute(forwardRequest, signature)
    MinimalForwarder->>MinimalForwarder: verify signature
    MinimalForwarder->>DAO: vote(proposalId, YES)
    DAO->>DAO: Update vote counts
    MinimalForwarder-->>Relayer: Execution result
    Relayer-->>Frontend: Transaction hash
    Frontend->>User: Show success (no MetaMask confirmation needed)
```

### 4.6 Relayer API Route

**Endpoint:** `POST /api/relay`

**Request Body:**
```json
{
  "from": "0x...",
  "to": "0x...",
  "value": 0,
  "gas": 50000,
  "nonce": 5,
  "data": "0x...",
  "signature": "0x..."
}
```

**Response:**
```json
{
  "success": true,
  "txHash": "0x..."
}
```

**Logic:**
1. Validate request format
2. Call `forwarder.execute(req, signature)`
3. Pay gas from relayer's account
4. Return transaction hash

### 4.7 Execution Daemon

**Implementation Options:**
- API route with cron trigger
- Separate Node.js process
- Runs every X seconds

**Logic:**
1. Fetch all non-executed proposals
2. For each proposal where deadline passed:
   - Check if YES > NO
   - Check if timelock period elapsed
   - Execute if conditions met
3. Log execution results

---

## 5. Integration & Testing (Part 3)

### 5.1 Local Development Setup

```bash
# Terminal 1: Start Anvil
anvil

# Terminal 2: Deploy contracts
cd sc
forge script script/Deploy.s.sol --broadcast

# Terminal 3: Start frontend
cd web
npm run dev
```

### 5.2 Test Scenarios

**Scenario 1: Basic Flow**
1. User A deposits 10 ETH
2. User B deposits 5 ETH
3. User A creates proposal (has >10%)
4. User B tries to create proposal (fails, <10%)
5. User A votes YES (gasless)
6. User B votes NO (gasless)
7. User C deposits 20 ETH
8. User C votes YES (gasless)
9. Wait for deadline
10. Daemon executes approved proposal
11. Verify ETH transfer to beneficiary

**Scenario 2: Edge Cases**
- Vote on non-existent proposal
- Vote after deadline
- Execute non-approved proposal
- Execute already-executed proposal
- Change vote before deadline
- Create proposal without sufficient balance

---

## 6. File Structure Summary

```
dao_voting/
├── sc/                          # Foundry project
│   ├── src/
│   │   ├── MinimalForwarder.sol
│   │   └── DAOVoting.sol
│   ├── script/
│   │   └── Deploy.s.sol
│   ├── test/
│   │   └── DAOVoting.t.sol
│   └── foundry.toml
├── web/                         # Next.js project
│   ├── app/
│   │   ├── page.tsx
│   │   ├── layout.tsx
│   │   ├── providers.tsx
│   │   └── api/
│   │       └── relay/
│   │           └── route.ts
│   ├── components/
│   │   ├── ConnectWallet.tsx
│   │   ├── FundingPanel.tsx
│   │   ├── CreateProposal.tsx
│   │   ├── ProposalList.tsx
│   │   ├── ProposalCard.tsx
│   │   └── VoteButtons.tsx
│   ├── context/
│   │   └── WalletContext.tsx
│   ├── lib/
│   │   ├── contracts.ts
│   │   ├── signatures.ts
│   │   └── relayer.ts
│   └── .env.local
├── console_scripts/
│   ├── deploy-local.sh
│   ├── advance-time.sh
│   └── check-setup.sh
└── plans/
    └── TAREA PARA ESTUDIANTE.md
```

---

## 7. Implementation Order

### Phase 1: Smart Contracts (Priority: HIGH)
1. Initialize Foundry project
2. Install OpenZeppelin dependencies
3. Implement MinimalForwarder
4. Implement DAOVoting
5. Write comprehensive tests
6. Create deployment scripts

### Phase 2: Frontend Core (Priority: HIGH)
1. Initialize Next.js project
2. Configure environment variables
3. Implement WalletContext
4. Build ConnectWallet component
5. Build FundingPanel component

### Phase 3: Proposal System (Priority: MEDIUM)
1. Create CreateProposal component
2. Create ProposalList and ProposalCard
3. Implement proposal state management

### Phase 4: Gasless Voting (Priority: HIGH)
1. Implement EIP-712 signing utilities
2. Build VoteButtons component
3. Create relayer API route
4. Connect frontend to relayer

### Phase 5: Execution Daemon (Priority: MEDIUM)
1. Implement daemon service
2. Connect to blockchain
3. Handle proposal execution

### Phase 6: Integration & Polish (Priority: MEDIUM)
1. End-to-end testing
2. UI/UX improvements
3. Error handling
4. Documentation

---

## 8. Evaluation Criteria

| Component | Weight | Key Focus |
|-----------|--------|-----------|
| Smart Contracts | 40% | Correct implementation, tests, security |
| Frontend | 30% | UI/UX, Web3 integration, state handling |
| Meta-Transactions | 20% | Gasless voting, functional relayer |
| Documentation | 10% | Clarity, completeness, diagrams |

---

## 9. Key Technical Decisions

1. **EIP-2771 Implementation:** Use OpenZeppelin's ERC2771Context for trusted forwarder support
2. **Signature Standard:** EIP-712 for typed data signing
3. **Frontend Framework:** Next.js 15 with App Router
4. **Ethereum Library:** ethers.js v6
5. **Testing Framework:** Foundry (Forge)
6. **Styling:** Tailwind CSS

---

## 10. Dependencies

### Smart Contracts
- forge
- OpenZeppelin Contracts v5

### Frontend
- Next.js 15
- TypeScript
- Tailwind CSS
- ethers.js

### Development
- Anvil (from Foundry)
- MetaMask

---

## 11. References

- [EIP-2771 Standard](https://eips.ethereum.org/EIPS/eip-2771)
- [Foundry Book](https://book.getfoundry.sh/)
- [Next.js 15 Docs](https://nextjs.org/docs)
- [ethers.js Documentation](https://docs.ethers.org/)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)

---

*Plan created based on TAREA PARA ESTUDIANTE.md specifications*

---

## 12. Additional Insights from Console Scripts

### 12.1 Project Structure Details

Based on the existing `console_scripts/` folder, the project uses:

**ABI Location:** `web/src/lib/` (JSON files, not TypeScript)
- `DAOVoting.abi.json`
- `MinimalForwarder.abi.json`

**Environment Variables Summary:**
| Variable | Location | Purpose |
|----------|----------|--------|
| PRIVATE_KEY | sc/.env | Deployer account (Anvil #1) |
| RPC_URL | sc/.env, web/.env.local | Blockchain endpoint |
| MINIMUM_BALANCE | sc/.env | Minimum balance to vote (0.1 ETH = 100000000000000000 wei) |
| NEXT_PUBLIC_DAO_CONTRACT_ADDRESS | web/.env.local | DAO contract address |
| NEXT_PUBLIC_FORWARDER_CONTRACT_ADDRESS | web/.env.local | Forwarder contract address |
| RELAYER_PRIVATE_KEY | web/.env.local | Relayer account (Anvil #2) |
| RELAYER_ADDRESS | web/.env.local | Relayer ETH address |

### 12.2 Deployment Workflow

The deployment is automated via `console_scripts/deploy-local.sh`:

1. Verify Anvil is running on http://127.0.0.1:8545
2. Compile contracts with `forge build`
3. Deploy using `forge script`
4. Extract contract addresses from deployment output
5. Generate ABI files using `jq`:
   ```bash
   jq -r '.abi' sc/out/DAOVoting.sol/DAOVoting.json > web/src/lib/DAOVoting.abi.json
   jq -r '.abi' sc/out/MinimalForwarder.sol/MinimalForwarder.json > web/src/lib/MinimalForwarder.abi.json
   ```
6. Create `web/.env.local` with deployed addresses
7. Install npm dependencies if needed

### 12.3 Test Accounts (Anvil Defaults)

| Account | Private Key | Address | Purpose |
|---------|-------------|---------|---------|
| Anvil #1 | 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 | 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 | Deployer |
| Anvil #2 | 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d | 0x70997970C51812dc3A010C7d01b50e0d17dc79C8 | Relayer / User |
| Anvil #3 | 0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a | 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC | User |

### 12.4 Time Advancement for Testing

Use `console_scripts/advance-time.sh` to simulate time passing:

```bash
# Advance 7 days (voting period)
./advance-time.sh 604800

# Advance 8 days (voting + execution delay)
./advance-time.sh 691200
```

Useful time values:
- 1 hour = 3600 seconds
- 1 day = 86400 seconds
- 7 days = 604800 seconds

### 12.5 Setup Verification

Run `console_scripts/check-setup.sh` to verify the entire setup:
- Anvil is running
- Environment files exist and are configured
- Contracts are compiled
- ABIs are generated
- npm dependencies are installed
