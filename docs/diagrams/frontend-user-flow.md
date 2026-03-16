# Frontend User Flow Diagram

```mermaid
flowchart TD
    Start([User Opens App]) --> Connect{Connect Wallet?}
    
    Connect -->|No| ShowConnect[Show Connect Button]
    ShowConnect --> Connect
    
    Connect -->|Yes| CheckNetwork{Valid Network?}
    
    CheckNetwork -->|No| SwitchNetwork[Prompt Network Switch]
    SwitchNetwork --> CheckNetwork
    
    CheckNetwork -->|Yes| LoadApp[Load Dashboard]
    
    LoadApp --> ViewBalance[View DAO Balance]
    ViewBalance --> ViewProposals[View Proposals List]
    
    ViewProposals --> Choice{User Action?}
    
    Choice -->|Fund DAO| FundFlow
    Choice -->|Create Proposal| CreateFlow
    Choice -->|Vote| VoteFlow
    Choice -->|Execute| ExecuteFlow
    Choice -->|Refresh| ViewProposals
    
    subgraph FundFlow["Fund DAO Flow"]
        Fund1[Click Fund Button]
        Fund2[Enter ETH Amount]
        Fund3[Sign Meta-Tx]
        Fund4[Submit to Relayer]
        Fund5{Relayer Success?}
        Fund6[Show Success Toast]
        Fund7[Update Balance Display]
    end
    
    Fund1 --> Fund2
    Fund2 --> Fund3
    Fund3 --> Fund4
    Fund4 --> Fund5
    Fund5 -->|Yes| Fund6
    Fund5 -->|No| Fund8[Show Error]
    Fund6 --> Fund7
    Fund7 --> ViewProposals
    
    subgraph CreateFlow["Create Proposal Flow"]
        C1[Click Create Proposal]
        C2[Fill Form: recipient, amount, deadline, description]
        C3{Check Threshold?}
        C4[Sign Meta-Tx]
        C5[Submit to Relayer]
        C6{Relayer Success?}
        C7[Show Success + Add to List]
        C8[Show Error: Insufficient Balance]
    end
    
    C1 --> C2
    C2 --> C3
    C3 -->|Yes| C4
    C3 -->|No| C8
    C4 --> C5
    C5 --> C6
    C6 -->|Yes| C7
    C7 --> ViewProposals
    
    subgraph VoteFlow["Vote Flow"]
        V1[Select Proposal]
        V2[Choose Vote: YES / NO / ABSTAIN]
        V3{Check Balance?}
        V4[Sign Meta-Tx]
        V5[Submit to Relayer]
        V6{Relayer Success?}
        V7[Update Vote Display]
        V8[Show Error: Insufficient Balance]
    end
    
    V1 --> V2
    V2 --> V3
    V3 -->|Yes| V4
    V3 -->|No| V8
    V4 --> V5
    V5 --> V6
    V6 -->|Yes| V7
    V7 --> ViewProposals
    
    subgraph ExecuteFlow["Execute Proposal Flow"]
        E1[View Eligible Proposal]
        E2{Check Conditions?}
        E3[Click Execute]
        E4[Send On-Chain Tx]
        E5{Tx Success?}
        E6[Mark as Executed]
        E7[Transfer Funds]
        E8[Show Error Message]
    end
    
    E1 --> E2
    E2 -->|Ready| E3
    E2 -->|Not Ready| E9[Show Countdown]
    E3 --> E4
    E4 --> E5
    E5 -->|Yes| E6
    E6 --> E7
    E7 --> ViewProposals
    
    style Start fill:#e3f2fd
    style Connect fill:#fff3e0
    style LoadApp fill:#e8f5e9
    style FundFlow fill:#fce4ec
    style CreateFlow fill:#f3e5f5
    style VoteFlow fill:#e0f2f1
    style ExecuteFlow fill:#fffde7
```

## Component Architecture

```mermaid
graph TB
    subgraph Pages["Next.js Pages"]
        Home[page.tsx<br/>Main Dashboard]
    end
    
    subgraph Components["React Components"]
        Header[Header<br/>- Logo<br/>- Wallet Connect]
        ConnectBtn[ConnectButton<br/>- Connect wallet<br/>- Network switch]
        FundForm[FundDAO<br/>- Input amount<br/>- Submit button]
        ProposalList[ProposalList<br/>- Filter active/executed<br/>- Sort by date]
        ProposalCard[ProposalCard<br/>- Title & description<br/>- Vote counts<br/>- Actions]
        VoteModal[VoteModal<br/>- YES/NO/ABSTAIN buttons<br/>- Confirm]
        CreateForm[CreateProposal<br/>- Form fields<br/>- Validation]
        Status[StatusBar<br/>- Loading states<br/>- Errors]
    end
    
    subgraph Context["React Context"]
        Web3Ctx[Web3Context<br/>- provider<br/>- signer<br/>- address]
        DAOContext[DAOContext<br/>- contract<br/>- forwarder<br/>- methods]
    end
    
    subgraph Lib["Utilities"]
        DAOLib[dao.ts<br/>- Contract ABIs<br/>- Type definitions]
        ForwarderLib[forwarder.ts<br/>- Sign typed data<br/>- Build requests]
        RelayLib[relay.ts<br/>- Submit to API<br/>- Handle response]
    end
    
    Home --> Components
    Components --> Context
    Context --> Lib
    
    style Pages fill:#e3f2fd
    style Components fill:#fff3e0
    style Context fill:#e8f5e9
    style Lib fill:#fce4ec
```

## State Management

```mermaid
stateDiagram-v2
    [*] --> Disconnected
    
    Disconnected --> Connecting: Click Connect
    Connecting --> Connected: Wallet Approved
    Connecting --> Disconnected: Wallet Rejected
    
    Connected --> Loading: View DAO Data
    Loading --> Connected: Data Loaded
    
    Connected --> Signing: Fund/Create/Vote
    Signing --> Submitting: Meta-Tx Signed
    Submitting --> Success: Relayer Success
    Submitting --> Error: Relayer Error
    
    Success --> Connected: Reset State
    Error --> Connected: Show Error
    
    Connected --> Disconnected: Disconnect Wallet
```

## API Routes

```mermaid
graph LR
    subgraph API["Next.js API Routes"]
        Relay[POST /api/relay]
    end
    
    subgraph Request["Request Flow"]
        Client[Client]
        Relayer[Relayer Service]
    end
    
    subgraph Contract["Blockchain"]
        Forwarder[MinimalForwarder]
    end
    
    Client -->|1. Signed Request| Relay
    Relay -->|2. Verify Sig| Relayer
    Relayer -->|3. execute()| Forwarder
    Forwarder -->|4. Return| Relayer
    Relayer -->|5. Response| Client
    
    style Client fill:#e3f2fd
    style Relay fill:#fff3e0
    style Relayer fill:#e8f5e9
    style Forwarder fill:#fce4ec
```

## Error Handling

```mermaid
flowchart TB
    Error[Error Occurs] --> Type{Error Type?}
    
    Type -->|Wallet| WalletError[Show Wallet Error]
    Type -->|Network| NetworkError[Show Network Switch]
    Type -->|Signature| SigError[Show Signature Error]
    Type -->|Relayer| RelayerError[Show Relayer Error]
    Type -->|Contract| ContractError[Show Contract Error]
    Type -->|Transaction| TxError[Show Transaction Error]
    
    WalletError --> Retry{Retry Possible?}
    NetworkError --> Retry
    SigError --> Retry
    RelayerError --> Retry
    ContractError --> ShowUser[Show to User]
    TxError --> Retry
    
    Retry -->|Yes| Action[Retry Action]
    Retry -->|No| ShowUser
    
    Action --> Success
    ShowUser --> End
    
    style Error fill:#ffcdd2
    style Success fill:#c8e6c9
```
