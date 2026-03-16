/**
 * @jest-environment jsdom
 */

import { ethers } from 'ethers';
import {
  Domain,
  ForwardRequest,
  createDomainSeparator,
  encodeForwardRequest,
  getTypedDataHash,
  signForwardRequest,
  isValidForwardRequest,
  FORWARD_REQUEST_TYPEHASH,
} from '../lib/signatures';

describe('Signature Utilities', () => {
  const mockDomain: Domain = {
    name: 'MinimalForwarder',
    version: '0.0.1',
    chainId: 31337,
    verifyingContract: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  };

  const mockRequest: ForwardRequest = {
    from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
    to: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    value: 0,
    gas: 50000,
    nonce: 0,
    data: '0x',
  };

  describe('createDomainSeparator', () => {
    it('should create a valid domain separator', () => {
      const domainSeparator = createDomainSeparator(mockDomain);
      
      expect(domainSeparator).toBeDefined();
      expect(typeof domainSeparator).toBe('string');
      expect(domainSeparator.startsWith('0x')).toBe(true);
      expect(domainSeparator.length).toBe(66); // 0x + 64 hex chars
    });

    it('should produce consistent results for the same domain', () => {
      const separator1 = createDomainSeparator(mockDomain);
      const separator2 = createDomainSeparator(mockDomain);
      
      expect(separator1).toBe(separator2);
    });

    it('should produce different results for different domains', () => {
      const separator1 = createDomainSeparator(mockDomain);
      const separator2 = createDomainSeparator({
        ...mockDomain,
        name: 'DifferentContract',
      });
      
      expect(separator1).not.toBe(separator2);
    });
  });

  describe('encodeForwardRequest', () => {
    it('should encode a forward request correctly', () => {
      const encoded = encodeForwardRequest(mockRequest);
      
      expect(encoded).toBeDefined();
      expect(typeof encoded).toBe('string');
      expect(encoded.startsWith('0x')).toBe(true);
    });

    it('should produce consistent results for the same request', () => {
      const encoded1 = encodeForwardRequest(mockRequest);
      const encoded2 = encodeForwardRequest(mockRequest);
      
      expect(encoded1).toBe(encoded2);
    });

    it('should produce different results for different nonces', () => {
      const encoded1 = encodeForwardRequest({ ...mockRequest, nonce: 0 });
      const encoded2 = encodeForwardRequest({ ...mockRequest, nonce: 1 });
      
      expect(encoded1).not.toBe(encoded2);
    });
  });

  describe('getTypedDataHash', () => {
    it('should create a valid typed data hash', () => {
      const digest = getTypedDataHash(mockDomain, mockRequest);
      
      expect(digest).toBeDefined();
      expect(typeof digest).toBe('string');
      expect(digest.startsWith('0x')).toBe(true);
    });

    it('should produce different hashes for different signers', () => {
      const request1 = { ...mockRequest, from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' };
      const request2 = { ...mockRequest, from: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' };
      
      const digest1 = getTypedDataHash(mockDomain, request1);
      const digest2 = getTypedDataHash(mockDomain, request2);
      
      expect(digest1).not.toBe(digest2);
    });
  });

  describe('signForwardRequest', () => {
    it('should produce a valid signature', async () => {
      // Use a known private key for testing (avoid createRandom in Jest)
      const privateKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const wallet = new ethers.Wallet(privateKey);
      const signature = await signForwardRequest(mockDomain, mockRequest, wallet);
      
      expect(signature).toBeDefined();
      expect(typeof signature).toBe('string');
      expect(signature.startsWith('0x')).toBe(true);
      // Ethereum signature is 65 bytes (r, s, v)
      expect(signature.length).toBe(132); // 0x + 130 hex chars
    });

    it('should produce different signatures for different signers', async () => {
      const privateKey1 = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const privateKey2 = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
      
      const wallet1 = new ethers.Wallet(privateKey1);
      const wallet2 = new ethers.Wallet(privateKey2);
      
      const sig1 = await signForwardRequest(mockDomain, mockRequest, wallet1);
      const sig2 = await signForwardRequest(mockDomain, mockRequest, wallet2);
      
      expect(sig1).not.toBe(sig2);
    });

    it('should produce different signatures for different nonces', async () => {
      const privateKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const wallet = new ethers.Wallet(privateKey);
      
      const sig1 = await signForwardRequest(mockDomain, { ...mockRequest, nonce: 0 }, wallet);
      const sig2 = await signForwardRequest(mockDomain, { ...mockRequest, nonce: 1 }, wallet);
      
      expect(sig1).not.toBe(sig2);
    });
  });

  describe('isValidForwardRequest', () => {
    it('should return true for a valid forward request', () => {
      expect(isValidForwardRequest(mockRequest)).toBe(true);
    });

    it('should return false for null', () => {
      // In JavaScript, typeof null === 'object', so we need explicit check
      const nullValue: unknown = null;
      expect(isValidForwardRequest(nullValue)).toBe(false);
    });

    it('should return false for undefined', () => {
      expect(isValidForwardRequest(undefined)).toBe(false);
    });

    it('should return false for an object missing required fields', () => {
      const invalidRequest = { from: mockRequest.from };
      expect(isValidForwardRequest(invalidRequest)).toBe(false);
    });

    // Note: Address format validation is not implemented in isValidForwardRequest
    // as that would require additional dependencies. The function validates structure only.
  });

  describe('FORWARD_REQUEST_TYPEHASH', () => {
    it('should be a valid keccak256 hash', () => {
      expect(FORWARD_REQUEST_TYPEHASH).toBeDefined();
      expect(FORWARD_REQUEST_TYPEHASH.startsWith('0x')).toBe(true);
      expect(FORWARD_REQUEST_TYPEHASH.length).toBe(66);
    });
  });
});
