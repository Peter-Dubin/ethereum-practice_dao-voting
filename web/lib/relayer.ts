import { ForwardRequest } from './signatures';

interface RelayResponse {
  success: boolean;
  txHash?: string;
  error?: string;
}

/**
 * Send a signed forward request to the relayer
 */
export async function relayTransaction(
  request: ForwardRequest,
  signature: string,
  relayerUrl: string = '/api/relay'
): Promise<RelayResponse> {
  try {
    const response = await fetch(relayerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: request.from,
        to: request.to,
        value: request.value.toString(),
        gas: request.gas.toString(),
        nonce: request.nonce.toString(),
        data: request.data,
        signature,
      }),
    });

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Relayer request failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Check if the relayer is available
 */
export async function checkRelayerHealth(relayerUrl: string = '/api/health'): Promise<boolean> {
  try {
    const response = await fetch(relayerUrl, { method: 'GET' });
    return response.ok;
  } catch {
    return false;
  }
}
