'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { ethers } from 'ethers';
import { 
  DAO_CONTRACT_ADDRESS, 
  CHAIN_ID, 
  getDAOVotingContract,
  getMinimalForwarder,
  Proposal 
} from '@/lib/contracts';

interface WalletState {
  address: string | null;
  balance: string | null;
  chainId: number | null;
  isConnected: boolean;
  provider: ethers.BrowserProvider | null;
  signer: ethers.Signer | null;
  daoContract: ethers.Contract | null;
  forwarderContract: ethers.Contract | null;
}

interface WalletContextType extends WalletState {
  connectWallet: () => Promise<void>;
  disconnectWallet: () => void;
  refreshBalance: () => Promise<void>;
  refreshAll: () => Promise<void>;
  getUserDaoBalance: () => Promise<string>;
  getTotalDaoFunds: () => Promise<string>;
  getProposalCount: () => Promise<number>;
  getProposalCreationThreshold: () => Promise<string>;
  getProposal: (id: number) => Promise<Proposal | null>;
  fundDao: (amount: string) => Promise<void>;
  createProposal: (recipient: string, amount: string, deadline: number, description: string, useGasless?: boolean) => Promise<string>;
  vote: (proposalId: number, voteType: number, useGasless?: boolean) => Promise<string>;
  executeProposal: (proposalId: number) => Promise<void>;
  refreshTrigger: number;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WalletState>({
    address: null,
    balance: null,
    chainId: null,
    isConnected: false,
    provider: null,
    signer: null,
    daoContract: null,
    forwarderContract: null,
  });

  // Refresh trigger for signaling components to refresh their data
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Save wallet address to localStorage when connected
  useEffect(() => {
    if (state.isConnected && state.address) {
      localStorage.setItem('dao_wallet_address', state.address);
    } else if (!state.isConnected) {
      localStorage.removeItem('dao_wallet_address');
    }
  }, [state.isConnected, state.address]);

  // Switch to the correct network
  const switchNetwork = useCallback(async () => {
    if (typeof window === 'undefined' || !window.ethereum) {
      throw new Error('MetaMask not installed');
    }

    try {
      // Try to switch to the expected network
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${CHAIN_ID.toString(16)}` }],
      });
    } catch (switchError: any) {
      // This error code indicates that the chain has not been added to MetaMask
      if (switchError.code === 4902) {
        throw new Error('Please add the Localhost 8545 network to MetaMask');
      }
      throw switchError;
    }
  }, []);

  const connectWallet = useCallback(async () => {
    if (typeof window === 'undefined' || !window.ethereum) {
      throw new Error('MetaMask not installed');
    }

    try {
      // Get chain ID directly from MetaMask
      const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
      const currentChainId = parseInt(chainIdHex, 16);
      
      // Validate we're on the correct chain
      const expectedChainId = CHAIN_ID;
      if (currentChainId !== expectedChainId) {
        throw new Error(`Please switch to the correct network. Expected Chain ID: ${expectedChainId}, Current: ${currentChainId}`);
      }

      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await browserProvider.send('eth_requestAccounts', []);
      const signer = await browserProvider.getSigner();
      
      const address = accounts[0];
      const balance = await browserProvider.getBalance(address);

      const daoContract = getDAOVotingContract(signer);
      const forwarderContract = getMinimalForwarder(signer);

      setState({
        address,
        balance: ethers.formatEther(balance),
        chainId: currentChainId,
        isConnected: true,
        provider: browserProvider,
        signer,
        daoContract,
        forwarderContract,
      });
      // Trigger refresh after connecting
      setRefreshTrigger(prev => prev + 1);
    } catch (error) {
      console.error('Failed to connect wallet:', error);
      throw error;
    }
  }, []);

  // Try to restore wallet connection from localStorage on mount (after connectWallet is defined)
  useEffect(() => {
    const restoreConnection = async () => {
      if (typeof window === 'undefined' || !window.ethereum) return;
      
      const savedAddress = localStorage.getItem('dao_wallet_address');
      
      try {
        // Always try to request accounts - if user previously allowed, it will work without prompt
        // If not allowed, it will fail silently and user can click connect
        const browserProvider = new ethers.BrowserProvider(window.ethereum);
        
        // Check current chain first
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        const currentChainId = parseInt(chainIdHex, 16);
        
        // Only try to connect if we're on the correct chain
        if (currentChainId !== CHAIN_ID) {
          console.log('Wrong network on restore, not auto-connecting');
          return;
        }
        
        const accounts = await browserProvider.send('eth_requestAccounts', []);
        
        if (accounts.length > 0) {
          // Check if this account matches what we saved, or just connect if wallet is available
          const address = accounts[0];
          
          // Verify the address matches our saved address (if we have one)
          if (savedAddress && address.toLowerCase() !== savedAddress.toLowerCase()) {
            console.log('Different account connected, not restoring saved address');
            return;
          }
          
          const signer = await browserProvider.getSigner();
          const balance = await browserProvider.getBalance(address);

          const daoContract = getDAOVotingContract(signer);
          const forwarderContract = getMinimalForwarder(signer);

          setState({
            address,
            balance: ethers.formatEther(balance),
            chainId: currentChainId,
            isConnected: true,
            provider: browserProvider,
            signer,
            daoContract,
            forwarderContract,
          });
          
          // Save the address if not already saved
          if (!savedAddress) {
            localStorage.setItem('dao_wallet_address', address);
          }
          
          // Trigger refresh after connecting
          setRefreshTrigger(prev => prev + 1);
          console.log('Wallet connection restored successfully');
        }
      } catch (error) {
        // Silently fail - user can manually connect
        console.log('Could not auto-restore wallet connection:', error);
      }
    };
    
    // Small delay to ensure MetaMask is ready
    setTimeout(restoreConnection, 100);
  }, [connectWallet]);

  const disconnectWallet = useCallback(() => {
    setState({
      address: null,
      balance: null,
      chainId: null,
      isConnected: false,
      provider: null,
      signer: null,
      daoContract: null,
      forwarderContract: null,
    });
    localStorage.removeItem('dao_wallet_address');
  }, []);

  const refreshBalance = useCallback(async () => {
    if (!state.provider || !state.address) return;

    try {
      const balance = await state.provider.getBalance(state.address);
      setState(prev => ({
        ...prev,
        balance: ethers.formatEther(balance),
      }));
    } catch (error) {
      console.error('Failed to refresh balance:', error);
    }
  }, [state.provider, state.address]);

  // Refresh all DAO-related data - used when account changes or after funding
  const refreshAll = useCallback(async () => {
    if (!state.provider || !state.address || !state.daoContract) return;

    try {
      const [balance, userDaoBal, totalFunds, threshold, proposalCount] = await Promise.all([
        state.provider.getBalance(state.address),
        state.daoContract.getUserBalance(state.address),
        state.daoContract.totalFunds(),
        state.daoContract.getProposalCreationThreshold(),
        state.daoContract.getProposalCount(),
      ]);
      
      setState(prev => ({
        ...prev,
        balance: ethers.formatEther(balance),
      }));
      
      // Trigger UI refresh in components
      setRefreshTrigger(prev => prev + 1);
      
      console.log('Refreshed all DAO data:', {
        balance: ethers.formatEther(balance),
        userDaoBalance: ethers.formatEther(userDaoBal),
        totalFunds: ethers.formatEther(totalFunds),
        threshold: ethers.formatEther(threshold),
        proposalCount: Number(proposalCount),
      });
    } catch (error) {
      console.error('Failed to refresh all data:', error);
    }
  }, [state.provider, state.address, state.daoContract]);

  const getUserDaoBalance = useCallback(async (): Promise<string> => {
    if (!state.daoContract || !state.address) return '0';

    try {
      const balance = await state.daoContract.getUserBalance(state.address);
      return ethers.formatEther(balance);
    } catch (error) {
      console.error('Failed to get DAO balance:', error);
      return '0';
    }
  }, [state.daoContract, state.address]);

  const getTotalDaoFunds = useCallback(async (): Promise<string> => {
    if (!state.daoContract) return '0';

    try {
      const totalFunds = await state.daoContract.totalFunds();
      return ethers.formatEther(totalFunds);
    } catch (error) {
      console.error('Failed to get total DAO funds:', error);
      return '0';
    }
  }, [state.daoContract]);

  const getProposalCount = useCallback(async (): Promise<number> => {
    if (!state.daoContract) return 0;

    try {
      const count = await state.daoContract.getProposalCount();
      return Number(count);
    } catch (error) {
      console.error('Failed to get proposal count:', error);
      return 0;
    }
  }, [state.daoContract]);

  const getProposalCreationThreshold = useCallback(async (): Promise<string> => {
    if (!state.daoContract) return '0';

    try {
      const threshold = await state.daoContract.getProposalCreationThreshold();
      return ethers.formatEther(threshold);
    } catch (error) {
      console.error('Failed to get proposal creation threshold:', error);
      return '0';
    }
  }, [state.daoContract]);

  const getProposal = useCallback(async (id: number): Promise<Proposal | null> => {
    if (!state.daoContract) return null;

    try {
      const proposal = await state.daoContract.getProposal(id);
      return {
        id: Number(proposal.id),
        recipient: proposal.recipient,
        amount: proposal.amount,
        deadline: Number(proposal.deadline),
        yesVotes: proposal.yesVotes,
        noVotes: proposal.noVotes,
        abstainVotes: proposal.abstainVotes,
        executed: proposal.executed,
        description: proposal.description,
      };
    } catch (error) {
      console.error('Failed to get proposal:', error);
      return null;
    }
  }, [state.daoContract]);

  const fundDao = useCallback(async (amount: string) => {
    if (!state.daoContract || !state.signer) {
      throw new Error('Wallet not connected');
    }

    try {
      const value = ethers.parseEther(amount);
      const tx = await state.daoContract.fundDAO({ value });
      await tx.wait();
      await refreshBalance();
      // Trigger refresh for all components after funding
      setRefreshTrigger(prev => prev + 1);
    } catch (error) {
      console.error('Failed to fund DAO:', error);
      throw error;
    }
  }, [state.daoContract, state.signer, refreshBalance]);

  const createProposal = useCallback(async (recipient: string, amount: string, deadline: number, description: string, useGasless?: boolean) => {
    if (!state.daoContract) {
      throw new Error('Wallet not connected');
    }

    try {
      const value = ethers.parseEther(amount);
      
      if (useGasless && state.forwarderContract) {
        // Build the meta-transaction request (matching MinimalForwarder.ForwardRequest struct)
        const from = state.address;
        const nonce = await state.forwarderContract.getNonce(from);
        const request = {
          from,
          to: DAO_CONTRACT_ADDRESS,
          value: 0,
          gas: 200000, // enough for createProposal
          nonce: Number(nonce),
          data: state.daoContract.interface.encodeFunctionData('createProposal', [recipient, value, deadline, description])
        };

        // Get the forwarder address
        const forwarderAddress = await state.forwarderContract.getAddress();
        
        // Sign the typed data (EIP-712) - must match the ForwardRequest struct exactly
        const domain = {
          name: 'MinimalForwarder',
          version: '0.0.1',
          chainId: CHAIN_ID,
          verifyingContract: forwarderAddress
        };
        
        // Types must match the ForwardRequest struct in MinimalForwarder.sol
        const types = {
          ForwardRequest: [
            { name: 'from', type: 'address' },
            { name: 'to', type: 'address' },
            { name: 'value', type: 'uint256' },
            { name: 'gas', type: 'uint256' },
            { name: 'nonce', type: 'uint256' },
            { name: 'data', type: 'bytes' }
          ]
        };
        
        // Sign the typed data - this is the ONLY MetaMask confirmation the user sees
        const signature = await state.signer!.signTypedData(domain, types, request);
        
        // Send to backend relayer API (not directly to the contract)
        const response = await fetch('/api/relay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ request, signature })
        });
        
        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Relayer failed to execute transaction');
        }
        
        const result = await response.json();
        console.log('Gasless transaction submitted via relayer:', result.transactionHash);
        return result.transactionHash;
      } else {
        // Regular transaction
        const tx = await state.daoContract.createProposal(recipient, value, deadline, description);
        await tx.wait();
        return tx.hash;
      }
    } catch (error) {
      console.error('Failed to create proposal:', error);
      throw error;
    }
  }, [state.daoContract, state.forwarderContract, state.signer, state.address]);

  const vote = useCallback(async (proposalId: number, voteType: number, useGasless?: boolean) => {
    if (!state.daoContract) {
      throw new Error('Wallet not connected');
    }

    try {
      if (useGasless && state.forwarderContract) {
        // Build the meta-transaction request (matching MinimalForwarder.ForwardRequest struct)
        const from = state.address;
        const nonce = await state.forwarderContract.getNonce(from);
        const request = {
          from,
          to: DAO_CONTRACT_ADDRESS,
          value: 0,
          gas: 100000, // enough for vote
          nonce: Number(nonce),
          data: state.daoContract.interface.encodeFunctionData('vote', [proposalId, voteType])
        };

        // Get the forwarder address
        const forwarderAddress = await state.forwarderContract.getAddress();
        
        // Sign the typed data (EIP-712) - must match the ForwardRequest struct exactly
        const domain = {
          name: 'MinimalForwarder',
          version: '0.0.1',
          chainId: CHAIN_ID,
          verifyingContract: forwarderAddress
        };
        
        // Types must match the ForwardRequest struct in MinimalForwarder.sol
        const types = {
          ForwardRequest: [
            { name: 'from', type: 'address' },
            { name: 'to', type: 'address' },
            { name: 'value', type: 'uint256' },
            { name: 'gas', type: 'uint256' },
            { name: 'nonce', type: 'uint256' },
            { name: 'data', type: 'bytes' }
          ]
        };
        
        // Sign the typed data - this is the ONLY MetaMask confirmation the user sees
        const signature = await state.signer!.signTypedData(domain, types, request);
        
        // Send to backend relayer API (not directly to the contract)
        const response = await fetch('/api/relay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ request, signature })
        });
        
        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Relayer failed to execute transaction');
        }
        
        const result = await response.json();
        console.log('Gasless vote submitted via relayer:', result.transactionHash);
        return result.transactionHash;
      } else {
        // Regular transaction
        const tx = await state.daoContract.vote(proposalId, voteType);
        await tx.wait();
        return tx.hash;
      }
    } catch (error) {
      console.error('Failed to vote:', error);
      throw error;
    }
  }, [state.daoContract, state.forwarderContract, state.signer, state.address]);

  const executeProposal = useCallback(async (proposalId: number) => {
    if (!state.daoContract) {
      throw new Error('Wallet not connected');
    }

    try {
      const tx = await state.daoContract.executeProposal(proposalId);
      await tx.wait();
    } catch (error) {
      console.error('Failed to execute proposal:', error);
      throw error;
    }
  }, [state.daoContract]);

  // Handle account changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.ethereum) return;

    const handleAccountsChanged = (accounts: string[]) => {
      if (accounts.length === 0) {
        disconnectWallet();
      } else if (accounts[0] !== state.address) {
        connectWallet();
      }
    };

    const handleChainChanged = async () => {
      // Get the new chain ID directly from MetaMask
      const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
      const newChainId = parseInt(chainIdHex, 16);
      
      if (newChainId === CHAIN_ID) {
        // If we're on the correct chain, reconnect
        window.location.reload();
      } else {
        // If we switched to wrong network, disconnect
        disconnectWallet();
      }
    };

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);

    return () => {
      window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      window.ethereum.removeListener('chainChanged', handleChainChanged);
    };
  }, [state.address, connectWallet, disconnectWallet]);

  return (
    <WalletContext.Provider
      value={{
        ...state,
        connectWallet,
        disconnectWallet,
        refreshBalance,
        refreshAll,
        getUserDaoBalance,
        getTotalDaoFunds,
        getProposalCount,
        getProposalCreationThreshold,
        getProposal,
        fundDao,
        createProposal,
        vote,
        executeProposal,
        refreshTrigger,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (context === undefined) {
    throw new Error('useWallet must be used within a WalletProvider');
  }
  return context;
}

// Extend window type for MetaMask
declare global {
  interface Window {
    ethereum?: any;
  }
}
