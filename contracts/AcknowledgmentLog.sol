// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IRoleManagerAck {
    function getGroup(address account) external view returns (string memory);
    function compareStrings(string memory a, string memory b) external pure returns (bool);
}

interface IAnnouncementLog {
    function announcements(uint256 id) external view returns (uint256, bytes32, string memory, string memory, uint256, address);
}

contract AcknowledgmentLog {
    IRoleManagerAck public roleManager;
    IAnnouncementLog public announcementLog;

    mapping(uint256 => mapping(address => bool)) public acknowledgments;

    event Acknowledged(uint256 indexed announcementId, address indexed student, uint256 timestamp);

    constructor(address _roleManager, address _announcementLog) {
        roleManager = IRoleManagerAck(_roleManager);
        announcementLog = IAnnouncementLog(_announcementLog);
    }

    function acknowledge(uint256 _announcementId) external {
        require(!acknowledgments[_announcementId][msg.sender], "Already acknowledged");

        (, , , string memory targetGroup, , ) = announcementLog.announcements(_announcementId);
        require(bytes(targetGroup).length > 0, "Announcement does not exist");

        string memory studentGroup = roleManager.getGroup(msg.sender);
        require(roleManager.compareStrings(studentGroup, targetGroup), "Student group mismatch");

        acknowledgments[_announcementId][msg.sender] = true;

        emit Acknowledged(_announcementId, msg.sender, block.timestamp);
    }
}