#!/bin/bash

# DAO Keeper Script - Automatically executes approved proposals
# This script monitors the DAO and executes proposals that have passed

# Load environment variables
source .env 2>/dev/null || true
source web/.env.local 2>/dev/null || true

# Contract addresses
DAO_ADDRESS=${NEXT_PUBLIC_DAO_CONTRACT_ADDRESS:-"0x5FC8d32690cc91D4c39d9d3abcBD16989F875707"}
RPC_URL=${RPC_URL:-"http://127.0.0.1:8545"}

# Account to use for execution (needs to be funded)
EXECUTION_ACCOUNT=${EXECUTION_ACCOUNT:-"0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"}

echo "🔄 DAO Keeper - Monitoring for executable proposals..."
echo " DAO Address: $DAO_ADDRESS"
echo " RPC URL: $RPC_URL"
echo ""

# Function to get proposal data using Python for parsing
get_proposal_data() {
    local proposal_id=$1
    
    # Get the raw hex response
    local hex_result=$(cast call $DAO_ADDRESS "proposals(uint256)" $proposal_id --rpc-url $RPC_URL 2>/dev/null | tr -d ' \n')
    
    if [ -z "$hex_result" ]; then
        return 1
    fi
    
    # Use Python to parse the hex string
    python3 -c "
import sys

# Remove 0x prefix if present
hex_str = '$hex_result'
if hex_str.startswith('0x'):
    hex_str = hex_str[2:]

# The result is a tuple with fields
# Format: [id(32), recipient(32), amount(32), deadline(32), yesVotes(32), noVotes(32), abstainVotes(32), executed(32), description(dynamic)]
# Each field is 32 bytes (64 hex chars)

# Parse fixed-size fields (first 8 * 32 = 256 bytes = 512 hex chars)
id_hex = hex_str[0:64]
recipient_hex = hex_str[64:128]
amount_hex = hex_str[128:192]
deadline_hex = hex_str[192:256]
yes_hex = hex_str[256:320]
no_hex = hex_str[320:384]
abstain_hex = hex_str[384:448]
executed_hex = hex_str[448:512]

# Convert to integers
id_val = int(id_hex, 16) if id_hex else 0
amount_val = int(amount_hex, 16) if amount_hex else 0
deadline_val = int(deadline_hex, 16) if deadline_hex else 0
yes_val = int(yes_hex, 16) if yes_hex else 0
no_val = int(no_hex, 16) if no_hex else 0
abstain_val = int(abstain_hex, 16) if abstain_hex else 0

# Executed is a boolean (1 byte padded to 32 bytes)
executed_val = int(executed_hex, 16) if executed_hex else 0
executed_bool = executed_val == 1

print(f'{id_val},{recipient_hex},{amount_val},{deadline_val},{yes_val},{no_val},{abstain_val},{executed_bool}')
"
}

# Function to check if a proposal can be executed
check_and_execute() {
    local proposal_id=$1
    
    # Get proposal details
    local proposal_data=$(get_proposal_data $proposal_id)
    
    if [ $? -ne 0 ] || [ -z "$proposal_data" ]; then
        echo "  Proposal #$proposal_id does not exist or error"
        return
    fi
    
    # Parse the data
    local deadline=$(echo $proposal_data | cut -d',' -f4)
    local yes_votes=$(echo $proposal_data | cut -d',' -f5)
    local no_votes=$(echo $proposal_data | cut -d',' -f6)
    local abstain_votes=$(echo $proposal_data | cut -d',' -f7)
    local executed=$(echo $proposal_data | cut -d',' -f8)
    
    echo "  Proposal #$proposal_id:"
    echo "    Deadline: $deadline"
    echo "    Yes Votes: $yes_votes"
    echo "    No Votes: $no_votes"
    echo "    Abstain Votes: $abstain_votes"
    echo "    Executed: $executed"
    
    # Check if already executed
    if [ "$executed" = "True" ]; then
        echo "    Status: Already executed ✓"
        return
    fi
    
    # Get current block timestamp
    local current_time=$(cast block latest --rpc-url $RPC_URL | grep timestamp | awk '{print $2}' | tr -d ' ')
    current_time=$((16#${current_time:-0}))
    
    # Check if deadline has passed (deadline + 1 day execution delay)
    local execution_ready_time=$((deadline + 86400))
    
    if [ "$current_time" -lt "$execution_ready_time" ]; then
        local time_remaining=$((execution_ready_time - current_time))
        local days_remaining=$((time_remaining / 86400))
        local hours_remaining=$(((time_remaining % 86400) / 3600))
        echo "    Status: Waiting (can execute in ~${days_remaining}d ${hours_remaining}h)"
        return
    fi
    
    # Check if proposal passed (yes > no)
    if [ "$yes_votes" -le "$no_votes" ]; then
        echo "    Status: Rejected (Yes <= No)"
        return
    fi
    
    # Execute the proposal
    echo "    Status: ⭐ READY TO EXECUTE!"
    echo ""
    echo "  Executing proposal #$proposal_id..."
    
    cast send $DAO_ADDRESS "executeProposal(uint256)" $proposal_id \
        --from $EXECUTION_ACCOUNT \
        --rpc-url $RPC_URL \
        --unlocked \
        --gas-limit 100000
    
    if [ $? -eq 0 ]; then
        echo "  ✅ Proposal #$proposal_id executed successfully!"
    else
        echo "  ❌ Failed to execute proposal #$proposal_id"
    fi
}

# Get total number of proposals
proposal_count_hex=$(cast call $DAO_ADDRESS "getProposalCount()" --rpc-url $RPC_URL 2>/dev/null | tr -d ' \n')
proposal_count=$((16#${proposal_count_hex#0x}))

if [ -z "$proposal_count" ] || [ "$proposal_count" -eq 0 ]; then
    echo "❌ Error: Could not connect to DAO at $DAO_ADDRESS or no proposals exist"
    exit 1
fi

echo "📊 Checking DAO proposals..."
echo "Total proposals: $proposal_count"
echo ""

# Check each proposal
for i in $(seq 1 $proposal_count); do
    check_and_execute $i
    echo ""
done

echo "✅ Keeper scan complete!"
