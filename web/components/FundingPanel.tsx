'use client';

import { useState, useEffect } from 'react';
import { useWallet } from '@/context/WalletContext';

export default function FundingPanel() {
  const { isConnected, fundDao, getUserDaoBalance, getTotalDaoFunds, refreshTrigger } = useWallet();
  const [amount, setAmount] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState('0');
  const [totalFunds, setTotalFunds] = useState('0');

  useEffect(() => {
    if (isConnected) {
      loadBalances();
    }
  }, [isConnected]);

  // Listen to refreshTrigger to reload data after funding or account change
  useEffect(() => {
    if (isConnected && refreshTrigger > 0) {
      loadBalances();
    }
  }, [isConnected, refreshTrigger]);

  const loadBalances = async () => {
    try {
      const [userBal, total] = await Promise.all([
        getUserDaoBalance(),
        getTotalDaoFunds(),
      ]);
      setUserBalance(userBal);
      setTotalFunds(total);
    } catch (err) {
      console.error('Failed to load balances:', err);
    }
  };

  const handleFund = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!amount || parseFloat(amount) <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    setIsLoading(true);
    try {
      await fundDao(amount);
      setSuccess(`Successfully funded ${amount} ETH`);
      setAmount('');
      await loadBalances();
    } catch (err: any) {
      setError(err.message || 'Failed to fund DAO');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="p-6 bg-white rounded-lg shadow-md">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Funding Panel</h2>
        <p className="text-gray-500">Connect your wallet to fund the DAO</p>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold text-gray-900 mb-4">Funding Panel</h2>
      
      {/* Balance Display */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="p-4 bg-gray-50 rounded-lg">
          <p className="text-sm text-gray-600">Your DAO Balance</p>
          <p className="text-2xl font-bold text-blue-600">{parseFloat(userBalance).toFixed(4)} ETH</p>
        </div>
        <div className="p-4 bg-gray-50 rounded-lg">
          <p className="text-sm text-gray-600">Total DAO Funds</p>
          <p className="text-2xl font-bold text-green-600">{parseFloat(totalFunds).toFixed(4)} ETH</p>
        </div>
      </div>

      {/* Fund Form */}
      <form onSubmit={handleFund} className="space-y-4">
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
            placeholder="Enter amount to fund"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 placeholder-gray-400"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading || !amount}
          className="w-full py-2 px-4 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium rounded-lg transition-colors"
        >
          {isLoading ? 'Funding...' : 'Fund DAO'}
        </button>

        {error && (
          <p className="text-red-500 text-sm">{error}</p>
        )}
        {success && (
          <p className="text-green-500 text-sm">{success}</p>
        )}
      </form>
    </div>
  );
}
