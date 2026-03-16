# Contract Architecture Diagram

```mermaid
classDiagram
    direction TB
    
    class ERC2771Context {
        <<abstract>>
        +trustedForwarder: address
        +_msgSender()→address
        +_msgData()→bytes
    }
    
    class EIP712 {
        <<abstract>>
        +_domainSeparator()→bytes32
        +_hashTypedDataV4(hash)→bytes32
    }
    
    class ECDSA {
        <<library>>
        +recover(hash, signature)→address
    }
    
    class MinimalForwarder {
        -_nonces: mapping~address~uint256
        -_FORWARD_REQUEST_TYPEHASH: bytes32
        +constructor()
        +getNonce(from)→uint256
        +verify(req, signature)→bool
        +execute(req, signature)→(bool, bytes)
    }
    
    class DAOVoting {
        -VoteType: enum
        -Proposal: struct
        -balances: mapping~address~uint256
        -proposals: mapping~uint256~Proposal
        -proposalVotes: mapping~uint256~mapping~address~VoteType~
        -proposalVoteWeights: mapping~uint256~mapping~address~uint256~
        -totalFunds: uint256
        -_proposalCount: uint256
        -proposalCreationThreshold: uint256
        -minimumBalanceToVote: uint256
        +constructor(_trustedForwarder, _minimumBalance)
        +fundDAO() 
        +createProposal(recipient, amount, deadline, description)
        +vote(proposalId, voteType)
        +executeProposal(proposalId)
        +getProposal(proposalId)→Proposal
        +getUserBalance(user)→uint256
        +getUserVote(proposalId, user)→VoteType
        +getProposalCount()→uint256
    }
    
    class Proposal {
        <<struct>>
        +id: uint256
        +recipient: address
        +amount: uint256
        +deadline: uint256
        +yesVotes: uint256
        +noVotes: uint256
        +abstainVotes: uint256
        +executed: bool
        +description: string
    }
    
    class ForwardRequest {
        <<struct>>
        +from: address
        +to: address
        +value: uint256
        +gas: uint256
        +nonce: uint256
        +data: bytes
    }
    
    %% Relationships
    ERC2771Context <|-- DAOVoting
    EIP712 <|-- MinimalForwarder
    ECDSA ..> MinimalForwarder
    
    MinimalForwarder ..> ForwardRequest
    DAOVoting ..> Proposal
```

## Data Flow Diagram

```mermaid
flowchart TB
    subgraph User["User Layer"]
        User1[Wallet (MetaMask)]
    end
    
    subgraph RelayerLayer["Relayer Layer"]
        API[API Endpoint<br/>/api/relay]
    end
    
    subgraph Contracts["Smart Contracts"]
        subgraph Forwarder["MinimalForwarder"]
            Verify[verify()]
            Execute[execute()]
            Nonces[Nonce Manager]
        end
        
        subgraph DAO["DAOVoting"]
            Fund[fundDAO()]
            Create[createProposal()]
            Vote[vote()]
            Execute[executeProposal()]
        end
    end
    
    subgraph Storage["Data Storage"]
        Balances[balances<br/mapping]
        Proposals[proposals<br/mapping]
        Votes[proposalVotes<br/mapping]
        Thresholds[thresholds]
    end
    
    User1 -->|1. Signs tx| API
    API -->|2. verify()| Verify
    Verify -->|3. execute()| Execute
    Execute -->|4. Delegate call| DAO
    DAO -->|5. Read/Write| Balances
    DAO -->|6. Read/Write| Proposals
    DAO -->|7. Read/Write| Votes
    DAO -->|8. Read| Thresholds
    
    style User1 fill:#e1f5fe
    style API fill:#fff3e0
    style Contracts fill:#e8f5e9
    style Storage fill:#fce4ec
```

## Contract Interactions

```mermaid
sequenceDiagram
    participant U as User
    participant F as MinimalForwarder
    participant D as DAOVoting
    participant S as Storage

    Note over U,S: User funds DAO
    U->>F: fundDAO() via forwarder
    F->>D: _msgSender() = user, fundDAO()
    D->>S: balances[user] += msg.value
    D->>S: totalFunds += msg.value
    D->>S: proposalCreationThreshold = totalFunds * 10%

    Note over U,S: User creates proposal
    U->>F: createProposal() via forwarder
    F->>D: _msgSender() = user
    D->>S: Verify balance >= threshold
    D->>S: proposals[id] = new Proposal

    Note over U,S: User votes
    U->>F: vote() via forwarder
    F->>D: _msgSender() = user
    D->>S: Verify balance >= minimumBalanceToVote
    D->>S: Update vote counts
    D->>S: proposalVotes[id][user] = voteType

    Note over U,S: Execute proposal
    U->>D: executeProposal(id)
    D->>S: Check deadline + delay passed
    D->>S: Check yesVotes > noVotes
    D->>S: Mark executed = true
    D->>S: Transfer ETH to recipient
```

## Inheritance Hierarchy

```
Context (OpenZeppelin)
    │
    └── ERC2771Context (OpenZeppelin)
            │
            └── DAOVoting

EIP712 (OpenZeppelin)
    │
    └── MinimalForwarder
```

## Key Security Patterns

1. **Checks-Effects-Interactions**: All state changes happen before external calls
2. **Reentrancy Guards**: Using checks-effects-interactions prevents reentrancy
3. **Access Control**: Threshold-based proposal creation
4. **Signature Verification**: EIP-712 typed data signing
5. **Nonce Management**: Prevents replay attacks
