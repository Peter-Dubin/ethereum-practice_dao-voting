import { ethers, TypedDataDomain } from 'ethers';

/**
 * Domain type for EIP-712 signing
 */
export interface Domain {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: string;
}

/**
 * Forward request structure for meta-transactions
 */
export interface ForwardRequest {
  from: string;
  to: string;
  value: number | bigint;
  gas: number | bigint;
  nonce: number | bigint;
  data: string;
}

/**
 * Creates the domain separator for EIP-712 signing
 * @param domain The domain configuration
 * @returns The domain separator hash
 */
export function createDomainSeparator(domain: Domain): string {
  return ethers.id(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['bytes32', 'bytes32', 'bytes32', 'uint256', 'address'],
      [
        ethers.id('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'),
        ethers.id(domain.name),
        ethers.id(domain.version),
        domain.chainId,
        domain.verifyingContract,
      ]
    )
  );
}

/**
 * Creates a forward request type hash for EIP-712
 */
export const FORWARD_REQUEST_TYPEHASH = ethers.id(
  'ForwardRequest(address from,address to,uint256 value,uint256 gas,uint256 nonce,bytes data)'
);

/**
 * Encodes a forward request to its EIP-712 hash structure
 * @param request The forward request
 * @returns The encoded struct hash
 */
export function encodeForwardRequest(request: ForwardRequest): string {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['bytes32', 'address', 'address', 'uint256', 'uint256', 'uint256', 'bytes32'],
      [
        FORWARD_REQUEST_TYPEHASH,
        request.from,
        request.to,
        request.value,
        request.gas,
        request.nonce,
        ethers.keccak256(request.data || '0x'),
      ]
    )
  );
}

/**
 * Creates the typed data hash for signing a forward request
 * @param domain The domain configuration
 * @param request The forward request
 * @returns The digest to sign
 */
export function getTypedDataHash(domain: Domain, request: ForwardRequest): string {
  const domainSeparator = createDomainSeparator(domain);
  const requestHash = encodeForwardRequest(request);
  
  return ethers.keccak256(
    ethers.solidityPacked(
      ['bytes1', 'bytes1', 'bytes32', 'bytes32'],
      ['0x19', '0x01', domainSeparator, requestHash]
    )
  );
}

/**
 * Signs a forward request using a wallet
 * @param domain The domain configuration
 * @param request The forward request
 * @param signer The signer to sign with
 * @returns The signature
 */
export async function signForwardRequest(
  domain: Domain,
  request: ForwardRequest,
  signer: ethers.Signer
): Promise<string> {
  const digest = getTypedDataHash(domain, request);
  return signer.signMessage(ethers.getBytes(digest));
}

/**
 * Validates a forward request structure
 * @param request The forward request to validate
 * @returns True if valid, false otherwise
 */
export function isValidForwardRequest(request: unknown): request is ForwardRequest {
  if (!request || typeof request !== 'object') {
    return false;
  }
  
  const req = request as Record<string, unknown>;
  return (
    typeof req.from === 'string' &&
    typeof req.to === 'string' &&
    'value' in req &&
    'gas' in req &&
    'nonce' in req &&
    typeof req.data === 'string'
  );
}
