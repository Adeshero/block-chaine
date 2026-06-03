// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";

contract RoleManager is AccessControl {
    // Définition des identifiants uniques pour les rôles (générés sous forme de bytes32)
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");
    bytes32 public constant STUDENT_ROLE = keccak256("STUDENT_ROLE");

    // Mapping pour associer une adresse de wallet à son groupe de classe (ex: "MF1")
    mapping(address => string) private _userGroups;

    // Événements pour suivre les changements depuis l'application (off-chain)
    event RoleAssigned(address indexed account, bytes32 indexed role);
    event GroupAssigned(address indexed account, string group);

    // Le constructeur définit l'adresse du créateur (ou de l'admin choisi) comme Admin suprême
    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    /**
     * @dev Assigne un rôle (PROFESSOR_ROLE ou STUDENT_ROLE) à un compte.
     * Seul l'admin (DEFAULT_ADMIN_ROLE) peut appeler cette fonction.
     */
    function assignRole(bytes32 role, address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _grantRole(role, account);
        emit RoleAssigned(account, role);
    }

    /**
     * @dev Assigne un groupe de classe à un étudiant.
     * Seul l'admin peut appeler cette fonction.
     */
    function assignGroup(address account, string calldata group) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _userGroups[account] = group;
        emit GroupAssigned(account, group);
    }

    /**
     * @dev Permet au backend ou aux autres contrats de lire le groupe d'un étudiant.
     */
    function getGroup(address account) external view returns (string memory) {
        return _userGroups[account];
    }
    
    /**
     * @dev Fonction utilitaire pour comparer deux chaînes de caractères en Solidity.
     */
    function compareStrings(string memory a, string memory b) public pure returns (bool) {
        return keccak256(abi.encodePacked(a)) == keccak256(abi.encodePacked(b));
    }
}