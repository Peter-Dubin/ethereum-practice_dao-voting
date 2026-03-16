// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {Script, console} from "forge-std/Script.sol";
import {MinimalForwarder} from "../src/MinimalForwarder.sol";
import {DAOVoting} from "../src/DAOVoting.sol";

contract DeployScript is Script {
    // Minimum balance to vote (0.1 ETH in wei)
    uint256 public constant MINIMUM_BALANCE = 100000000000000000;

    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        string memory rpcUrl = vm.envString("RPC_URL");

        vm.startBroadcast(deployerPrivateKey);

        // Deploy MinimalForwarder first
        MinimalForwarder forwarder = new MinimalForwarder();
        console.log("MinimalForwarder deployed at:", address(forwarder));

        // Deploy DAOVoting with the forwarder address
        DAOVoting daoVoting = new DAOVoting(
            address(forwarder),
            MINIMUM_BALANCE
        );
        console.log("DAOVoting deployed at:", address(daoVoting));

        vm.stopBroadcast();

        // Print deployment addresses for reference
        console.log("");
        console.log("==========================================");
        console.log("Deployment Complete!");
        console.log("==========================================");
        console.log("MinimalForwarder deployed at:", address(forwarder));
        console.log("DAOVoting deployed at:", address(daoVoting));
        console.log("==========================================");
        console.log("");
        console.log("NEXT_PUBLIC_DAO_CONTRACT_ADDRESS=", address(daoVoting));
        console.log("NEXT_PUBLIC_FORWARDER_CONTRACT_ADDRESS=", address(forwarder));
    }
}
