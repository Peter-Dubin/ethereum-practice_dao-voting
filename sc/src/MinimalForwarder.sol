// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/**
 * @title MinimalForwarder
 * @dev Minimal forwarder for meta-transactions (EIP-2771)
 * @notice This contract enables gasless transactions by verifying off-chain signatures
 *         and executing transactions on behalf of users
 */
contract MinimalForwarder is EIP712 {
    using ECDSA for bytes32;

    struct ForwardRequest {
        address from;
        address to;
        uint256 value;
        uint256 gas;
        uint256 nonce;
        bytes data;
    }

    bytes32 private constant _FORWARD_REQUEST_TYPEHASH =
        keccak256(
            "ForwardRequest(address from,address to,uint256 value,uint256 gas,uint256 nonce,bytes data)"
        );

    mapping(address => uint256) private _nonces;

    event ExecutedForwardRequest(address indexed from, address indexed to, bool success);
    event Received(uint256 value);

    /**
     * @dev Contract constructor initializes EIP712 with chain-specific domain separator
     */
    constructor() EIP712("MinimalForwarder", "0.0.1") {}

    /**
     * @notice Returns the current nonce for a given sender
     * @param from The address to query the nonce for
     * @return The current nonce
     */
    function getNonce(address from) external view returns (uint256) {
        return _nonces[from];
    }

    /**
     * @notice Verifies the signature of a forward request
     * @param req The forward request structure
     * @param signature The signature to verify
     * @return True if the signature is valid, false otherwise
     */
    function verify(ForwardRequest memory req, bytes calldata signature) public view returns (bool) {
        address signer = _hashTypedDataV4(
            keccak256(
                abi.encode(
                    _FORWARD_REQUEST_TYPEHASH,
                    req.from,
                    req.to,
                    req.value,
                    req.gas,
                    req.nonce,
                    keccak256(req.data)
                )
            )
        ).recover(signature);

        return signer == req.from && req.nonce == _nonces[req.from];
    }

    /**
     * @notice Executes a forward request if the signature is valid
     * @param req The forward request structure
     * @param signature The signature to verify
     * @return success True if the execution was successful
     * @return returnedData The return data from the execution
     */
    function execute(ForwardRequest memory req, bytes calldata signature)
        external
        payable
        returns (bool success, bytes memory returnedData)
    {
        require(verify(req, signature), "MinimalForwarder: signature verification failed");

        _nonces[req.from]++;

        uint256 gasAvailable = req.gas != 0 ? req.gas : gasleft();
        // Ensure we have enough gas (accounting for the final checks)
        require(gasAvailable >= 21000, "MinimalForwarder: insufficient gas");

        // Use assembly to forward all remaining gas and capture return data
        (success, returnedData) = req.to.call{gas: gasAvailable}(
            abi.encodePacked(req.data, req.from)
        );

        // If value was sent, emit event
        if (msg.value > 0) {
            emit Received(msg.value);
        }

        emit ExecutedForwardRequest(req.from, req.to, success);

        // Check if the call succeeded - if not, revert the transaction
        require(success, "MinimalForwarder: execution failed");
    }

    /**
     * @notice Allows the contract to receive ETH
     */
    receive() external payable {
        emit Received(msg.value);
    }
}
