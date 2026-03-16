'use client';

import ConnectWallet from '@/components/ConnectWallet';
import FundingPanel from '@/components/FundingPanel';
import ProposalsPanel from '@/components/ProposalsPanel';

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">DAO Voting</h1>
          <ConnectWallet />
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Left Column - Funding */}
          <div className="space-y-8">
            <FundingPanel />
          </div>

          {/* Right Column - Proposals */}
          <div className="space-y-8">
            <ProposalsPanel />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <p className="text-center text-gray-500 text-sm">
            DAO Voting with Gasless Meta-Transactions (EIP-2771)
          </p>
        </div>
      </footer>
    </div>
  );
}
