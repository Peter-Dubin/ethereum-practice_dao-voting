import { ethers } from 'ethers';
import { NextRequest, NextResponse } from 'next/server';

// MinimalForwarder ABI - only what we need
const ForwarderABI = [
  'function execute((address from, address to, uint256 value, uint256 gas, uint256 nonce, bytes data) req, bytes signature) returns (bool success, bytes memory returnedData)',
  'function getNonce(address from) view returns (uint256)'
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { request: forwardRequest, signature } = body;

    if (!forwardRequest || !signature) {
      return NextResponse.json(
        { error: 'Missing forwardRequest or signature' },
        { status: 400 }
      );
    }

    // Get configuration from environment
    const forwarderAddress = process.env.NEXT_PUBLIC_FORWARDER_CONTRACT_ADDRESS;
    const relayerPrivateKey = process.env.RELAYER_PRIVATE_KEY;
    const rpcUrl = process.env.RPC_URL || process.env.NEXT_PUBLIC_RPC_URL;

    if (!forwarderAddress || !relayerPrivateKey || !rpcUrl) {
      console.error('Missing relayer configuration:', { forwarderAddress, hasPrivateKey: !!relayerPrivateKey, rpcUrl });
      return NextResponse.json(
        { error: 'Relayer not configured' },
        { status: 500 }
      );
    }

    // Create signer from relayer's private key
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const relayerWallet = new ethers.Wallet(relayerPrivateKey, provider);

    // Create forwarder contract instance
    const forwarderContract = new ethers.Contract(forwarderAddress, ForwarderABI, relayerWallet);

    // Execute the forward request
    // The relayer pays for the gas
    let tx;
    try {
      tx = await forwarderContract.execute(forwardRequest, signature);
    } catch (executeError: any) {
      console.error('Forwarder execution error:', executeError);
      // Try to extract revert reason
      let errorMessage = 'Forward request execution failed';
      if (executeError.reason) {
        errorMessage = executeError.reason;
      } else if (executeError.message) {
        errorMessage = executeError.message;
      }
      return NextResponse.json(
        { error: errorMessage },
        { status: 500 }
      );
    }
    
    console.log('Relayer submitted transaction:', tx.hash);
    
    // Wait for transaction receipt
    let receipt;
    try {
      receipt = await tx.wait();
    } catch (waitError: any) {
      console.error('Transaction wait error:', waitError);
      return NextResponse.json(
        { error: 'Transaction failed to confirm: ' + (waitError.reason || waitError.message) },
        { status: 500 }
      );
    }
    
    console.log('Transaction confirmed:', receipt.hash);
    console.log('Transaction status:', receipt.status);
    
    // Check if the transaction was successful
    if (receipt.status === 0) {
      // Transaction failed on-chain
      console.error('Transaction failed:', receipt);
      return NextResponse.json(
        { error: 'Transaction failed on-chain. This usually means the relayer does not have enough balance to pay for gas, or the meta-transaction reverted.' },
        { status: 500 }
      );
    }
    
    return NextResponse.json({
      success: true,
      transactionHash: receipt.hash
    });
  } catch (error: any) {
    console.error('Relayer error:', error);
    return NextResponse.json(
      { error: error.message || 'Relayer failed to execute transaction' },
      { status: 500 }
    );
  }
}
