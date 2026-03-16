# Meta-Transaction Flow Diagram

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Relayer
    participant MinimalForwarder
    participant DAOVoting

    Note over User,DAOVoting: Step 1: User signs transaction off-chain

    User->>Frontend: 1. Initiates action<br/>(fund, vote, create proposal)
    
    Frontend->>Frontend: 2. Prepares ForwardRequest<br/>(from, to, value, gas, nonce, data)
    
    Frontend->>User: 3. Request signature<br/>(EIP-712 typed data)
    
    User->>Frontend: 4. Signs ForwardRequest<br/>(metamask)
    
    Note over Frontend,Relayer: Step 2: Submit to relayer
    
    Frontend->>Relayer: 5. POST /api/relay<br/>(ForwardRequest + signature)
    
    Relayer->>Relayer: 6. Verify signature<br/>(verify request.from matches signer)
    
    Relayer->>MinimalForwarder: 7. execute(ForwardRequest, signature)
    
    Note over MinimalForwarder,DAOVoting: Step 3: Forwarder executes
    
    MinimalForwarder->>MinimalForwarder: 8. Verify signature<br/>(EIP-712 verification)
    
    MinimalForwarder->>MinimalForwarder: 9. Increment nonce
    
    MinimalForwarder->>DAOVoting: 10. Execute via proxy<br/>(data + from address)
    
    DAOVoting->>DAOVoting: 11. Execute logic<br/>(_msgSender() = user)
    
    DAOVoting-->>MinimalForwarder: 12. Return data
    
    MinimalForwarder-->>Relayer: 13. Return (success, data)
    
    Relayer-->>Frontend: 14. HTTP 200 OK
    
    Frontend-->>User: 15. Transaction confirmed
    
    Note over User,DAOVoting: User paid 0 gas fees!
```

## Detailed Flow Explanation

### Phase 1: Off-Chain Signature

1. **User Action**: User initiates an action on the frontend (fund DAO, create proposal, vote)
2. **Request Preparation**: Frontend creates a `ForwardRequest` struct containing:
   - `from`: User's address
   - `to`: DAOVoting contract address
   - `value`: ETH amount (if applicable)
   - `gas`: Gas limit for execution
   - `nonce`: Unique nonce for the user
   - `data`: Encoded function call data
3. **Signing**: User signs the typed data (EIP-712) using their wallet

### Phase 2: Relayer Submission

4. **Submission**: Frontend sends signed request to relayer API endpoint
5. **Verification**: Relayer verifies the signature locally before submitting

### Phase 3: On-Chain Execution

6. **Forwarder Verification**: MinimalForwarder verifies:
   - Signature validity (EIP-712)
   - Nonce correctness
   - Sufficient gas
7. **Execution**: Forwarder executes the call via proxy, appending `req.from` to `msg.data`
8. **Context**: DAOVoting uses ERC2771Context to extract sender from `msg.data`

### Benefits

- **Gasless**: Users don't need ETH to participate
- **UX**: No wallet popup for gas approval
- **Batched**: Relayers can batch multiple transactions
- **Standard**: Uses EIP-2771 standard for meta-transactions
