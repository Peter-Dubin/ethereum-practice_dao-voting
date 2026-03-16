'use client';

import { useState, useEffect } from 'react';
import { useWallet } from '@/context/WalletContext';
import { ethers } from 'ethers';

interface ProposalDisplay {
  id: number;
  recipient: string;
  amount: string;
  deadline: string;
  yesVotes: string;
  noVotes: string;
  abstainVotes: string;
  executed: boolean;
  description?: string;
}

export default function ProposalsPanel() {
  const { isConnected, address, createProposal, getProposalCount, getProposal, vote, executeProposal, getTotalDaoFunds, getUserDaoBalance, getProposalCreationThreshold, refreshTrigger } = useWallet();
  
  const [proposals, setProposals] = useState<ProposalDisplay[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState<string>('0');
  const [threshold, setThreshold] = useState<string>('0');
  const [totalFunds, setTotalFunds] = useState<string>('0');
  
  // Create proposal form
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [deadlineDays, setDeadlineDays] = useState('7');
  const [description, setDescription] = useState('');
  const [useGasless, setUseGasless] = useState(false);
  const [useGaslessForVote, setUseGaslessForVote] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (isConnected) {
      loadProposals();
      loadThreshold();
    }
  }, [isConnected]);

  // Listen to refreshTrigger to reload data after funding or account change
  useEffect(() => {
    if (isConnected && refreshTrigger > 0) {
      loadProposals();
      loadThreshold();
    }
  }, [isConnected, refreshTrigger]);

  const loadThreshold = async () => {
    try {
      const [bal, thresh, total] = await Promise.all([
        getUserDaoBalance(),
        getProposalCreationThreshold(),
        getTotalDaoFunds()
      ]);
      setUserBalance(bal);
      setThreshold(thresh);
      setTotalFunds(total);
    } catch (err) {
      console.error('Failed to load threshold:', err);
    }
  };

  const canCreateProposal = () => {
    const total = parseFloat(totalFunds);
    const userBal = parseFloat(userBalance);
    const thresh = parseFloat(threshold);
    
    // Must have DAO funds and meet threshold
    return total > 0 && userBal >= thresh;
  };

  const loadProposals = async () => {
    try {
      const count = await getProposalCount();
      const loadedProposals: ProposalDisplay[] = [];
      
      // Proposal IDs start from 1 in the contract
      for (let i = 1; i <= count; i++) {
        const proposal = await getProposal(i);
        if (proposal) {
          loadedProposals.push({
            id: proposal.id,
            recipient: proposal.recipient,
            amount: ethers.formatEther(proposal.amount),
            deadline: new Date(proposal.deadline * 1000).toLocaleDateString(),
            yesVotes: ethers.formatEther(proposal.yesVotes),
            noVotes: ethers.formatEther(proposal.noVotes),
            abstainVotes: ethers.formatEther(proposal.abstainVotes),
            executed: proposal.executed,
            description: proposal.description || '',
          });
        }
      }
      
      setProposals(loadedProposals);
    } catch (err) {
      console.error('Failed to load proposals:', err);
    }
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!recipient || !ethers.isAddress(recipient)) {
      setError('Please enter a valid recipient address');
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    const deadline = Math.floor(Date.now() / 1000) + (parseInt(deadlineDays) * 24 * 60 * 60);

    setIsLoading(true);
    try {
      const txHash = await createProposal(recipient, amount, deadline, description, useGasless);
      if (useGasless) {
        setSuccess(`Successfully created proposal for ${amount} ETH (Gasless tx: ${txHash.slice(0, 10)}...)`);
      } else {
        setSuccess(`Successfully created proposal for ${amount} ETH`);
      }
      setRecipient('');
      setAmount('');
      setDeadlineDays('7');
      setDescription('');
      setUseGasless(false);
      setShowForm(false);
      await loadProposals();
    } catch (err: any) {
      // Provide user-friendly error messages
      const errorMsg = err.message || '';
      if (errorMsg.includes('Insufficient balance to create proposal')) {
        setError('You need at least 0.03 ETH (10% of DAO funds) in your DAO balance to create a proposal. Please fund the DAO first.');
      } else if (errorMsg.includes('Invalid recipient address')) {
        setError('Please enter a valid recipient address.');
      } else if (errorMsg.includes('Amount must be greater than 0')) {
        setError('Please enter a valid amount greater than 0.');
      } else if (errorMsg.includes('Deadline must be in the future')) {
        setError('Please select a deadline in the future.');
      } else if (errorMsg.includes('Relayer')) {
        setError('Gasless transaction failed. Please try without the gasless option.');
      } else {
        setError(err.message || 'Failed to create proposal');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVote = async (proposalId: number, voteType: number) => {
    setError(null);
    setIsLoading(true);
    try {
      const txHash = await vote(proposalId, voteType, useGaslessForVote);
      if (useGaslessForVote) {
        setSuccess(`Vote submitted successfully (Gasless tx: ${txHash.slice(0, 10)}...)`);
      } else {
        setSuccess('Vote submitted successfully');
      }
      // Wait for the blockchain to confirm the transaction (increased to 20s for gasless transactions)
      await new Promise(resolve => setTimeout(resolve, 20000));
      await loadProposals();
    } catch (err: any) {
      // Provide user-friendly error messages
      const errorMsg = err.message || '';
      
      // Check for gasless-specific errors first
      if (useGaslessForVote) {
        if (errorMsg.includes('MinimalForwarder: execution failed') || errorMsg.includes('execution failed')) {
          // The inner call failed - check if it's an insufficient balance error
          // Extract the underlying error from the response
          setError('Voting failed. This is usually because you need at least 0.1 ETH in your DAO balance to vote. Please fund the DAO first.');
        } else if (errorMsg.includes('Relayer')) {
          setError('Gasless transaction failed. Please try without the gasless option.');
        } else {
          setError(err.message || 'Failed to submit vote');
        }
      } else {
        // Regular transaction errors
        if (errorMsg.includes('Insufficient balance to vote')) {
          setError('You need at least 0.1 ETH in your DAO balance to vote. Please fund the DAO first.');
        } else if (errorMsg.includes('Voting period ended')) {
          setError('Voting has ended for this proposal.');
        } else if (errorMsg.includes('Proposal already executed')) {
          setError('This proposal has already been executed.');
        } else {
          setError(err.message || 'Failed to submit vote');
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecute = async (proposalId: number) => {
    setError(null);
    setIsLoading(true);
    try {
      await executeProposal(proposalId);
      setSuccess('Proposal executed successfully');
      await loadProposals();
    } catch (err: any) {
      setError(err.message || 'Failed to execute proposal');
    } finally {
      setIsLoading(false);
    }
  };

  const getVotePercentages = (yes: string, no: string, abstain: string) => {
    const total = parseFloat(yes) + parseFloat(no) + parseFloat(abstain);
    if (total === 0) return { yes: 0, no: 0, abstain: 0 };
    return {
      yes: (parseFloat(yes) / total) * 100,
      no: (parseFloat(no) / total) * 100,
      abstain: (parseFloat(abstain) / total) * 100
    };
  };

  if (!isConnected) {
    return (
      <div className="p-6 bg-white rounded-lg shadow-md">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Proposals</h2>
        <p className="text-gray-500">Connect your wallet to view and create proposals</p>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white rounded-lg shadow-md">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-bold text-gray-900">Proposals</h2>
        <div className="relative group">
          <button
            onClick={() => setShowForm(!showForm)}
            disabled={!canCreateProposal()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
          >
            {showForm ? 'Cancel' : 'Create Proposal'}
          </button>
          {!canCreateProposal() && (
            <div className="absolute right-0 mt-2 w-64 px-3 py-2 bg-gray-800 text-white text-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
              You need at least {parseFloat(threshold).toFixed(4)} ETH (10% of DAO funds) to create a proposal. Your balance: {parseFloat(userBalance).toFixed(4)} ETH
            </div>
          )}
        </div>
      </div>

      {/* Create Proposal Form */}
      {showForm && (
        <form onSubmit={handleCreateProposal} className="mb-6 p-4 bg-gray-50 rounded-lg space-y-4">
          <div>
            <label htmlFor="recipient" className="block text-sm font-medium text-gray-700 mb-1">
              Recipient Address
            </label>
            <input
              type="text"
              id="recipient"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="0x..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 placeholder-gray-400"
            />
          </div>
          
          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-1">
              Amount (ETH)
            </label>
            <input
              type="number"
              id="amount"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.0"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 placeholder-gray-400"
            />
          </div>
          
          <div>
            <label htmlFor="deadline" className="block text-sm font-medium text-gray-700 mb-1">
              Voting Deadline (days)
            </label>
            <input
              type="number"
              id="deadline"
              min="1"
              value={deadlineDays}
              onChange={(e) => setDeadlineDays(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900"
            />
          </div>

          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what this proposal is about..."
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 placeholder-gray-400"
            />
          </div>

          <div className="flex items-center">
            <input
              type="checkbox"
              id="useGasless"
              checked={useGasless}
              onChange={(e) => setUseGasless(e.target.checked)}
              className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
            />
            <label htmlFor="useGasless" className="ml-2 block text-sm text-gray-700">
              Use Gasless transaction (Relayer pays gas fee)
            </label>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2 px-4 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium rounded-lg transition-colors"
          >
            {isLoading ? 'Creating...' : 'Submit Proposal'}
          </button>
        </form>
      )}

      {/* Error/Success Messages */}
      {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
      {success && <p className="text-green-500 text-sm mb-4">{success}</p>}

      {/* Threshold Info */}
      <div className="mb-4 p-3 bg-gray-50 rounded-lg">
        <p className="text-sm text-gray-900">
          <span className="font-medium">Your DAO Balance:</span> {parseFloat(userBalance).toFixed(4)} ETH
          <span className="mx-2">|</span>
          <span className="font-medium">Minimum required:</span> {parseFloat(threshold).toFixed(4)} ETH (10% of DAO funds)
        </p>
        {parseFloat(totalFunds) === 0 ? (
          <p className="text-sm text-red-600 mt-1">
            ✗ The DAO has no funds. Fund the DAO first to enable proposal creation.
          </p>
        ) : !canCreateProposal() ? (
          <p className="text-sm text-red-600 mt-1">
            ✗ You don't meet the threshold to create proposals. Fund the DAO to increase your balance.
          </p>
        ) : (
          <p className="text-sm text-green-600 mt-1">
            ✓ You can create proposals!
          </p>
        )}
      </div>

      {/* Divider */}
      <hr className="my-6 border-gray-300" />

      {/* Gasless option for voting */}
      <div className="mb-4 flex items-center">
        <input
          type="checkbox"
          id="useGaslessForVote"
          checked={useGaslessForVote}
          onChange={(e) => setUseGaslessForVote(e.target.checked)}
          className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
        <label htmlFor="useGaslessForVote" className="ml-2 block text-sm text-gray-700">
          Use Gasless transaction for voting (Relayer pays gas fee)
        </label>
      </div>

      {/* Proposals List */}
      {proposals.length === 0 ? (
        <p className="text-gray-500">No proposals yet. Create a proposal to get started.</p>
      ) : (
        <div className="space-y-4">
          {proposals.map((proposal) => (
            <div key={proposal.id} className="border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Proposal #{proposal.id}</h3>
                  <p className="text-sm text-gray-600">
                    Recipient: {proposal.recipient.slice(0, 6)}...{proposal.recipient.slice(-4)}
                  </p>
                  <p className="text-lg font-bold text-blue-600">{proposal.amount} ETH</p>
                  {proposal.description && (
                    <p className="text-sm text-gray-700 mt-2">{proposal.description}</p>
                  )}
                </div>
                <span className={`px-2 py-1 rounded text-xs font-medium ${
                  proposal.executed ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                }`}>
                  {proposal.executed ? 'Executed' : 'Active'}
                </span>
              </div>

              {/* Voting Progress */}
              <div className="mt-3">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-green-600">Yes: {proposal.yesVotes} ETH ({getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).yes.toFixed(1)}%)</span>
                  <span className="text-red-600">No: {proposal.noVotes} ETH ({getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).no.toFixed(1)}%)</span>
                  <span className="text-gray-500">Abstain: {proposal.abstainVotes} ETH ({getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).abstain.toFixed(1)}%)</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-4 flex overflow-hidden">
                  <div 
                    className="bg-green-600 h-4"
                    style={{ width: `${getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).yes}%` }}
                    title={`Yes: ${getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).yes.toFixed(1)}%` }
                  ></div>
                  <div 
                    className="bg-red-600 h-4"
                    style={{ width: `${getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).no}%` }}
                    title={`No: ${getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).no.toFixed(1)}%` }
                  ></div>
                  <div 
                    className="bg-gray-400 h-4"
                    style={{ width: `${getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).abstain}%` }}
                    title={`Abstain: ${getVotePercentages(proposal.yesVotes, proposal.noVotes, proposal.abstainVotes).abstain.toFixed(1)}%` }
                  ></div>
                </div>
                <p className="text-xs text-gray-500 mt-1">Deadline: {proposal.deadline}</p>
              </div>

              {/* Action Buttons */}
              {!proposal.executed && (
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => handleVote(proposal.id, 1)}
                    disabled={isLoading}
                    className="px-3 py-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white text-sm rounded"
                  >
                    Vote Yes
                  </button>
                  <button
                    onClick={() => handleVote(proposal.id, 2)}
                    disabled={isLoading}
                    className="px-3 py-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white text-sm rounded"
                  >
                    Vote No
                  </button>
                  <button
                    onClick={() => handleVote(proposal.id, 3)}
                    disabled={isLoading}
                    className="px-3 py-1 bg-gray-500 hover:bg-gray-600 disabled:bg-gray-400 text-white text-sm rounded"
                  >
                    Abstain
                  </button>
                  <button
                    onClick={() => handleExecute(proposal.id)}
                    disabled={isLoading}
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white text-sm rounded ml-auto"
                  >
                    Execute
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
