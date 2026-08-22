// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {IdentityRegistry} from "../src/IdentityRegistry.sol";
import {ReputationRegistry} from "../src/ReputationRegistry.sol";
import {StakedReputation} from "../src/StakedReputation.sol";

contract Deploy is Script {
    function run() external {
        vm.startBroadcast();

        IdentityRegistry identity = new IdentityRegistry();
        ReputationRegistry reputation = new ReputationRegistry(address(identity));
        StakedReputation staked = new StakedReputation(address(identity));

        vm.stopBroadcast();

        console.log("IdentityRegistry:", address(identity));
        console.log("ReputationRegistry:", address(reputation));
        console.log("StakedReputation:", address(staked));
    }
}
