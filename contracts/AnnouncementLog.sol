// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IRoleManager {
    function hasRole(bytes32 role, address account) external view returns (bool);
}

contract AnnouncementLog {
    IRoleManager public roleManager;
    uint256 public announcementCount;

    struct Announcement {
        uint256 id;
        bytes32 contentHash;
        string category;
        string targetGroup;
        uint256 timestamp;
        address publisher;
    }

    mapping(uint256 => Announcement) public announcements;

    event AnnouncementPublished(
        uint256 indexed id,
        bytes32 indexed contentHash,
        string category,
        string indexed targetGroup,
        uint256 timestamp,
        address publisher
    );

    modifier onlyProfessor() {
        require(roleManager.hasRole(keccak256("PROFESSOR_ROLE"), msg.sender), "Caller is not a professor");
        _;
    }

    constructor(address _roleManager) {
        roleManager = IRoleManager(_roleManager);
    }

    function publish(
        bytes32 _contentHash,
        string calldata _category,
        string calldata _targetGroup
    ) external onlyProfessor returns (uint256) {
        announcementCount++;
        
        announcements[announcementCount] = Announcement({
            id: announcementCount,
            contentHash: _contentHash,
            category: _category,
            targetGroup: _targetGroup,
            timestamp: block.timestamp,
            publisher: msg.sender
        });

        emit AnnouncementPublished(
            announcementCount,
            _contentHash,
            _category,
            _targetGroup,
            block.timestamp,
            msg.sender
        );

        return announcementCount;
    }

    function verify(uint256 _id, bytes32 _hashToVerify) external view returns (bool) {
        return announcements[_id].contentHash == _hashToVerify;
    }
}