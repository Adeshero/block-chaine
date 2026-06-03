// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import { Test } from "forge-std/Test.sol";

contract SmokeTest is Test {
    function testTrue() public pure {
        assertTrue(true);
    }
}