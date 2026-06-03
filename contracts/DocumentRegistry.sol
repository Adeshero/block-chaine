// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IRoleManagerDoc {
    function hasRole(bytes32 role, address account) external view returns (bool);
}

contract DocumentRegistry {
    IRoleManagerDoc public roleManager;

    struct Document {
        string fileName;
        string targetGroup;
        uint256 timestamp;
        address uploader;
        bool isRegistered;
    }

    mapping(bytes32 => Document) public registry;

    event DocumentRegistered(bytes32 indexed docHash, string fileName, string indexed targetGroup, address uploader);

    modifier onlyProfessor() {
        require(roleManager.hasRole(keccak256("PROFESSOR_ROLE"), msg.sender), "Caller is not a professor");
        _;
    }

    constructor(address _roleManager) {
        roleManager = IRoleManagerDoc(_roleManager);
    }

    function register(
        bytes32 _docHash,
        string calldata _fileName,
        string calldata _targetGroup
    ) external onlyProfessor {
        require(!registry[_docHash].isRegistered, "Document already registered");

        registry[_docHash] = Document({
            fileName: _fileName,
            targetGroup: _targetGroup,
            timestamp: block.timestamp,
            uploader: msg.sender,
            isRegistered: true
        });

        emit DocumentRegistered(_docHash, _fileName, _targetGroup, msg.sender);
    }

    function verifyDocument(bytes32 _docHash) external view returns (bool) {
        return registry[_docHash].isRegistered;
    }
}