// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

import { Test } from "forge-std/Test.sol";

import { AcknowledgmentLog } from "../contracts/AcknowledgmentLog.sol";
import { AnnouncementLog } from "../contracts/AnnouncementLog.sol";
import { DocumentRegistry } from "../contracts/DocumentRegistry.sol";
import { RoleManager } from "../contracts/RoleManager.sol";

contract AcademicSystemTest is Test {
    RoleManager private roleManager;
    AnnouncementLog private announcementLog;
    DocumentRegistry private documentRegistry;
    AcknowledgmentLog private acknowledgmentLog;

    address private admin;
    address private professor;
    address private student;
    address private intruder;

    bytes32 private constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");
    bytes32 private constant STUDENT_ROLE = keccak256("STUDENT_ROLE");

    function setUp() public {
        admin = makeAddr("admin");
        professor = makeAddr("professor");
        student = makeAddr("student");
        intruder = makeAddr("intruder");

        roleManager = new RoleManager(admin);
        announcementLog = new AnnouncementLog(address(roleManager));
        documentRegistry = new DocumentRegistry(address(roleManager));
        acknowledgmentLog = new AcknowledgmentLog(address(roleManager), address(announcementLog));

        vm.startPrank(admin);
        roleManager.assignRole(PROFESSOR_ROLE, professor);
        roleManager.assignRole(STUDENT_ROLE, student);
        roleManager.assignGroup(student, "MF1");
        vm.stopPrank();
    }

    function testProfessorCanPublishAnnouncement() public {
        bytes32 hashContenu = keccak256(bytes("Examen final le 20 Juin"));

        vm.prank(professor);
        uint256 announcementId = announcementLog.publish(hashContenu, "Examen", "MF1");

        assertEq(announcementId, 1);
        assertEq(announcementLog.announcementCount(), 1);

        (uint256 storedId, bytes32 storedHash, string memory category, string memory targetGroup,, address publisher) =
            announcementLog.announcements(1);

        assertEq(storedId, 1);
        assertEq(storedHash, hashContenu);
        assertEq(category, "Examen");
        assertEq(targetGroup, "MF1");
        assertEq(publisher, professor);
    }

    function testStudentCannotPublishAnnouncement() public {
        bytes32 hashContenu = keccak256(bytes("Annonce frauduleuse"));

        vm.prank(student);
        vm.expectRevert(bytes("Caller is not a professor"));
        announcementLog.publish(hashContenu, "Hack", "MF1");
    }

    function testDocumentRegistryVerification() public {
        bytes32 validDocHash = keccak256(bytes("PDF-Cours-Cryptographie"));
        bytes32 fakeDocHash = keccak256(bytes("PDF-Cours-Modifie"));

        vm.prank(professor);
        documentRegistry.register(validDocHash, "Crypto101.pdf", "MF1");

        assertTrue(documentRegistry.verifyDocument(validDocHash));
        assertTrue(!documentRegistry.verifyDocument(fakeDocHash));
    }

    function testStudentCanAcknowledgeInCorrectGroup() public {
        bytes32 hashContenu = keccak256(bytes("Rendu de projet"));

        vm.prank(professor);
        announcementLog.publish(hashContenu, "Projet", "MF1");

        vm.prank(student);
        acknowledgmentLog.acknowledge(1);

        assertTrue(acknowledgmentLog.acknowledgments(1, student));
    }

    function testStudentCannotAcknowledgeWrongGroup() public {
        bytes32 hashContenu = keccak256(bytes("Rendu secret"));

        vm.prank(professor);
        announcementLog.publish(hashContenu, "Projet", "MF1");

        vm.prank(admin);
        roleManager.assignGroup(intruder, "MF2");

        vm.prank(intruder);
        vm.expectRevert(bytes("Student group mismatch"));
        acknowledgmentLog.acknowledge(1);
    }
}