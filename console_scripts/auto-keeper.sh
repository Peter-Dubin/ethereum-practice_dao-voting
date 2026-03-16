#!/bin/bash

# Auto-Keeper Script - Runs continuously and monitors the DAO
# Executes approved proposals automatically when conditions are met

# Load environment variables
source .env 2>/dev/null || true
source web/.env.local 2>/dev/null || true

# Contract addresses
DAO_ADDRESS=${NEXT_PUBLIC_DAO_CONTRACT_ADDRESS:-"0x5FC8d32690cc91D4c39d9d3abcBD16989F875707"}
RPC_URL=${RPC_URL:-"http://127.0.0.1:8545"}
EXECUTION_ACCOUNT=${EXECUTION_ACCOUNT:-"0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"}
CHECK_INTERVAL=${CHECK_INTERVAL:-30}  # Check every 30 seconds by default

echo "🤖 DAO Auto-Keeper - Starting continuous monitoring..."
echo " DAO Address: $DAO_ADDRESS"
echo " RPC URL: $RPC_URL"
echo " Check Interval: $CHECK_INTERVAL seconds"
echo ""

# Function to get proposal count
get_proposal_count() {
    local result=$(cast call $DAO_ADDRESS "getProposalCount()" --rpc-url $RPC_URL 2>/dev/null | tr -d ' ')
    echo $((result))
}

# Function to get proposal data
get_proposal() {
    local proposal_id=$1
    cast call $DAO_ADDRESS "proposals(uint256)" $proposal_id --rpc-url $RPC_URL 2>/dev/null
}

# Function to execute a proposal
execute_proposal() {
    local proposal_id=$1
    
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 🔨 Executing Proposal #$proposal_id..."
    
    # Execute the proposal and capture output
    exec_output=$(cast send $DAO_ADDRESS "executeProposal(uint256)" $proposal_id \
        --from $EXECUTION_ACCOUNT \
        --rpc-url $RPC_URL \
        --unlocked \
        --gas-limit 100000 2>&1)
    exec_exit_code=$?
    
    # Check if transaction was successful by looking for "status               1" in output
    if echo "$exec_output" | grep -q "status               1"; then
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] ✅ Proposal #$proposal_id executed successfully!"
    else
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] ❌ Failed to execute Proposal #$proposal_id"
        # Print the revert reason if available
        revert_reason=$(echo "$exec_output" | grep "revertReason" | head -1)
        if [ -n "$revert_reason" ]; then
            echo "         Reason: $revert_reason"
        fi
    fi
}

# Main loop
while true; do
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 🔍 Scanning for executable proposals..."
    
    # Get proposal count
    proposal_count=$(get_proposal_count)
    
    if [ -z "$proposal_count" ] || [ "$proposal_count" -eq 0 ]; then
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] ❌ Error connecting to DAO or no proposals"
        sleep $CHECK_INTERVAL
        continue
    fi
    
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 📊 Total proposals: $proposal_count"
    
    # Check each proposal
    executed_count=0
    for i in $(seq 1 $proposal_count); do
        # Get proposal data
        proposal=$(get_proposal $i)
        
        if [ -z "$proposal" ]; then
            continue
        fi
        
        # Parse the proposal fields
        # The cast output has format: 0xAAAA BBBB CCCC DDDD EEEE FFFF GGGG HHHH ...
        # Where each field is a 32-byte word (64 hex chars)
        # Proposal struct: id(0), recipient(1), amount(2), deadline(3), yesVotes(4), noVotes(5), abstainVotes(6), executed(7)
        
        # Remove 0x prefix and split into individual 32-byte words
        proposal_clean=${proposal#0x}
        
        # Extract each field (each is 64 hex chars = 32 bytes)
        # Position 0=id(1-64), 1=recipient(65-128), 2=amount(129-192), 3=deadline(193-256), 4=yesVotes(257-320), 5=noVotes(321-384), 6=abstain(385-448), 7=executed(449-512)
        deadline=$(echo $proposal_clean | cut -c193-256)
        yes_votes=$(echo $proposal_clean | cut -c257-320)
        no_votes=$(echo $proposal_clean | cut -c321-384)
        executed=$(echo $proposal_clean | cut -c449-512)
        
        # Convert hex to decimal (use unsigned arithmetic to avoid negative numbers from sign bit overflow)
        deadline_dec=$(printf "%d" 0x${deadline:-0} 2>/dev/null || echo 0)
        yes_dec=$(printf "%u" 0x${yes_votes:-0} 2>/dev/null || echo 0)
        no_dec=$(printf "%u" 0x${no_votes:-0} 2>/dev/null || echo 0)
        
        # Skip if already executed
        if [ "$executed" = "true" ] || [ "$executed" = "0x01" ]; then
            continue
        fi
        
        # Get current block timestamp (already in decimal from cast)
        current_time=$(cast block latest --rpc-url $RPC_URL | grep timestamp | awk '{print $2}' | tr -d ' ')
        
        # Check if execution delay has passed (deadline + 1 day = 86400 seconds)
        execution_ready_time=$(printf "%d" $((deadline_dec + 86400)) 2>/dev/null || echo 0)
        
        # Use awk for large number comparisons
        if [ $(awk "BEGIN {print ($current_time >= $execution_ready_time)}") -eq 1 ]; then
            # Check if proposal passed (yes > no) using awk for large numbers
            if [ $(awk "BEGIN {print ($yes_dec > $no_dec)}") -eq 1 ]; then
                echo "[$(date '+%Y-%m-%d %H:%M:%S')] ✅ Proposal #$i is ready to execute!"
                execute_proposal $i
                executed_count=$((executed_count + 1))
            else
                echo "[$(date '+%Y-%m-%d %H:%M:%S')] ❌ Proposal #$i rejected (Yes: $yes_dec <= No: $no_dec)"
            fi
        else
            time_left=$(awk "BEGIN {print ($execution_ready_time - $current_time)}")
            echo "[$(date '+%Y-%m-%d %H:%M:%S')] ⏳ Proposal #$i: $time_left seconds until executable"
        fi
    done
    
    if [ $executed_count -eq 0 ]; then
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] 💤 No proposals to execute right now"
    fi
    
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 😴 Sleeping for $CHECK_INTERVAL seconds..."
    echo "---"
    sleep $CHECK_INTERVAL
done
