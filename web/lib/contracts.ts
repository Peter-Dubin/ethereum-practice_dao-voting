import { ethers } from 'ethers';
import DAOVotingABI from './DAOVoting.abi.json';
import MinimalForwarderABI from './MinimalForwarder.abi.json';

// Contract addresses - Update these after deployment
// For local development with Anvil, these will be set after running deploy-local.sh
export const DAO_CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_DAO_CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000';
export const FORWARDER_CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_FORWARDER_CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000';

// Chain ID for local Anvil
export const CHAIN_ID = 31337;

// ABI definitions
export const DAOVOTING_ABI = DAOVotingABI;
export const FORWARDER_ABI = MinimalForwarderABI;

// Vote types matching the contract enum
export enum VoteType {
  NONE = 0,
  YES = 1,
  NO = 2,
  ABSTAIN = 3,
}

// Proposal interface
export interface Proposal {
  id: number;
  recipient: string;
  amount: bigint;
  deadline: number;
  yesVotes: bigint;
  noVotes: bigint;
  abstainVotes: bigint;
  executed: boolean;
  description: string;
}

// Helper to get contract instances
export function getDAOVotingContract(signerOrProvider: ethers.Signer | ethers.Provider) {
  return new ethers.Contract(DAO_CONTRACT_ADDRESS, DAOVOTING_ABI, signerOrProvider);
}

export function getMinimalForwarder(signerOrProvider: ethers.Signer | ethers.Provider) {
  return new ethers.Contract(FORWARDER_CONTRACT_ADDRESS, FORWARDER_ABI, signerOrProvider);
}

// Format ETH amount
export function formatEther(value: bigint | string): string {
  return ethers.formatEther(value);
}

// Parse ETH amount to wei
export function parseEther(value: string): bigint {
  return ethers.parseEther(value);
}

// Format address (truncate)
export function formatAddress(address: string): string {
  if (!address) return '';
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
