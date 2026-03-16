// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {ERC2771Context} from "@openzeppelin/contracts/metatx/ERC2771Context.sol";
import {Context} from "@openzeppelin/contracts/utils/Context.sol";

/**
 * @title DAOVoting
 * @dev DAO Voting contract with gasless meta-transaction support (EIP-2771)
 * @notice Allows members to create proposals, vote on them, and execute approved proposals
 */
contract DAOVoting is ERC2771Context {
    /// @notice Vote types enum
    enum VoteType { NONE, YES, NO, ABSTAIN }

    /// @notice Proposal structure
    struct Proposal {
        uint256 id;
        address recipient;
        uint256 amount;
        uint256 deadline;
        uint256 yesVotes;
        uint256 noVotes;
        uint256 abstainVotes;
        bool executed;
        string description;
    }

    /// @notice Minimum percentage of total DAO balance required to create a proposal (10%)
    uint256 public constant PROPOSAL_CREATION_THRESHOLD_PERCENT = 10;

    /// @notice Minimum balance required to vote (in wei)
    uint256 public immutable minimumBalanceToVote;

    /// @notice Execution delay after deadline passes (1 day)
    uint256 public constant EXECUTION_DELAY = 1 days;

    /// @notice Mapping of user addresses to their ETH balance in the DAO
    mapping(address => uint256) public balances;

    /// @notice Mapping of proposal IDs to Proposal structs
    mapping(uint256 => Proposal) public proposals;

    /// @notice Mapping of proposal IDs to user addresses to their vote
    mapping(uint256 => mapping(address => VoteType)) public proposalVotes;
    
    /// @notice Mapping of proposal IDs to user addresses to their vote weight at time of voting
    mapping(uint256 => mapping(address => uint256)) public proposalVoteWeights;

    /// @notice Total ETH held by the DAO
    uint256 public totalFunds;

    /// @notice Counter for generating proposal IDs
    uint256 private _proposalCount;

    /// @notice Relayer address (trusted forwarder) - inherited from ERC2771Context
    // address public trustedForwarder; // Already defined in ERC2771Context

    /// @notice Thresholds for proposal creation
    uint256 public proposalCreationThreshold;

    /// @notice Events
    event Funded(address indexed user, uint256 amount, uint256 newBalance);
    event ProposalCreated(
        uint256 indexed proposalId,
        address indexed creator,
        address recipient,
        uint256 amount,
        uint256 deadline,
        string description
    );
    event Voted(
        address indexed voter,
        uint256 indexed proposalId,
        VoteType voteType,
        uint256 yesVotes,
        uint256 noVotes,
        uint256 abstainVotes
    );
    event ProposalExecuted(
        uint256 indexed proposalId,
        address indexed recipient,
        uint256 amount
    );
    event ThresholdUpdated(uint256 newThreshold);

    /**
     * @dev Contract constructor
     * @param _trustedForwarder The address of the MinimalForwarder contract
     * @param _minimumBalance Minimum balance required to vote (in wei)
     */
    constructor(address _trustedForwarder, uint256 _minimumBalance) ERC2771Context(_trustedForwarder) {
        require(_trustedForwarder != address(0), "Invalid forwarder address");
        // trustedForwarder is already set by ERC2771Context constructor
        minimumBalanceToVote = _minimumBalance;
    }

    /// @notice Modifier to check if caller can vote
    modifier canVote() {
        require(balances[_msgSender()] >= minimumBalanceToVote, "Insufficient balance to vote");
        _;
    }

    /// @notice Modifier to check if proposal exists
    modifier proposalExists(uint256 proposalId) {
        require(proposalId > 0 && proposalId <= _proposalCount, "Proposal does not exist");
        _;
    }

    /// @notice Modifier to check if proposal is active
    modifier proposalActive(uint256 proposalId) {
        require(!proposals[proposalId].executed, "Proposal already executed");
        require(block.timestamp < proposals[proposalId].deadline, "Voting period ended");
        _;
    }

    /**
     * @notice Fund the DAO with ETH
     * @dev Users deposit ETH to participate in voting
     */
    function fundDAO() external payable {
        require(msg.value > 0, "Must send ETH to fund");

        balances[_msgSender()] += msg.value;
        totalFunds += msg.value;

        // Update proposal creation threshold (10% of total funds)
        proposalCreationThreshold = (totalFunds * PROPOSAL_CREATION_THRESHOLD_PERCENT) / 100;

        emit Funded(_msgSender(), msg.value, balances[_msgSender()]);
    }

    /**
     * @notice Create a new proposal
     * @param recipient Address that will receive funds if proposal passes
     * @param amount Amount of ETH to transfer
     * @param deadline Timestamp when voting ends
     * @param description Description of the proposal
     */
    function createProposal(
        address recipient,
        uint256 amount,
        uint256 deadline,
        string calldata description
    ) external {
        require(recipient != address(0), "Invalid recipient address");
        require(amount > 0, "Amount must be greater than 0");
        require(deadline > block.timestamp, "Deadline must be in the future");
        require(
            balances[_msgSender()] >= proposalCreationThreshold,
            "Insufficient balance to create proposal"
        );

        _proposalCount++;

        proposals[_proposalCount] = Proposal({
            id: _proposalCount,
            recipient: recipient,
            amount: amount,
            deadline: deadline,
            yesVotes: 0,
            noVotes: 0,
            abstainVotes: 0,
            executed: false,
            description: description
        });

        emit ProposalCreated(_proposalCount, _msgSender(), recipient, amount, deadline, description);
    }

    /**
     * @notice Vote on a proposal
     * @param proposalId ID of the proposal to vote on
     * @param voteType Type of vote (YES, NO, or ABSTAIN)
     */
    function vote(uint256 proposalId, VoteType voteType)
        external
        proposalExists(proposalId)
        proposalActive(proposalId)
    {
        require(voteType != VoteType.NONE, "Invalid vote type");
        require(balances[_msgSender()] >= minimumBalanceToVote, "Insufficient balance to vote");

        VoteType previousVote = proposalVotes[proposalId][_msgSender()];
        uint256 previousWeight = proposalVoteWeights[proposalId][_msgSender()];
        uint256 currentWeight = balances[_msgSender()];

        // If user has already voted, remove their previous vote weight
        if (previousVote == VoteType.YES) {
            proposals[proposalId].yesVotes -= previousWeight;
        } else if (previousVote == VoteType.NO) {
            proposals[proposalId].noVotes -= previousWeight;
        } else if (previousVote == VoteType.ABSTAIN) {
            proposals[proposalId].abstainVotes -= previousWeight;
        }

        // Add new vote with current weight
        if (voteType == VoteType.YES) {
            proposals[proposalId].yesVotes += currentWeight;
        } else if (voteType == VoteType.NO) {
            proposals[proposalId].noVotes += currentWeight;
        } else if (voteType == VoteType.ABSTAIN) {
            proposals[proposalId].abstainVotes += currentWeight;
        }

        proposalVotes[proposalId][_msgSender()] = voteType;
        proposalVoteWeights[proposalId][_msgSender()] = currentWeight;

        emit Voted(
            _msgSender(),
            proposalId,
            voteType,
            proposals[proposalId].yesVotes,
            proposals[proposalId].noVotes,
            proposals[proposalId].abstainVotes
        );
    }

    /**
     * @notice Execute an approved proposal
     * @param proposalId ID of the proposal to execute
     */
    function executeProposal(uint256 proposalId)
        external
        proposalExists(proposalId)
    {
        Proposal storage proposal = proposals[proposalId];

        require(!proposal.executed, "Proposal already executed");
        require(block.timestamp >= proposal.deadline, "Voting period not ended");
        require(
            block.timestamp >= proposal.deadline + EXECUTION_DELAY,
            "Execution delay not met"
        );
        require(proposal.yesVotes > proposal.noVotes, "Proposal not approved");

        // Check if DAO has enough funds
        require(totalFunds >= proposal.amount, "Insufficient DAO funds");

        proposal.executed = true;
        totalFunds -= proposal.amount;

        // Transfer ETH to recipient
        (bool success, ) = proposal.recipient.call{value: proposal.amount}("");
        require(success, "Transfer failed");

        emit ProposalExecuted(proposalId, proposal.recipient, proposal.amount);
    }

    /**
     * @notice Get a proposal by ID
     * @param proposalId ID of the proposal
     * @return Proposal struct with all proposal details
     */
    function getProposal(uint256 proposalId)
        external
        view
        proposalExists(proposalId)
        returns (Proposal memory)
    {
        return proposals[proposalId];
    }

    /**
     * @notice Get user's balance in the DAO
     * @param user Address of the user
     * @return User's ETH balance in the DAO
     */
    function getUserBalance(address user) external view returns (uint256) {
        return balances[user];
    }

    /**
     * @notice Get user's vote for a specific proposal
     * @param proposalId ID of the proposal
     * @param user Address of the user
     * @return User's vote type
     */
    function getUserVote(uint256 proposalId, address user)
        external
        view
        returns (VoteType)
    {
        return proposalVotes[proposalId][user];
    }

    /**
     * @notice Get current proposal count
     * @return Current number of proposals
     */
    function getProposalCount() external view returns (uint256) {
        return _proposalCount;
    }

    /**
     * @notice Get the proposal creation threshold
     * @return Minimum balance required to create a proposal
     */
    function getProposalCreationThreshold() external view returns (uint256) {
        return proposalCreationThreshold;
    }

    /**
     * @notice Allow contract to receive ETH
     */
    receive() external payable {
        totalFunds += msg.value;
    }
}
