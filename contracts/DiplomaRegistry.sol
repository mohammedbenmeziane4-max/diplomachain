// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

// Administrateur : owner(), transférable en deux étapes (Ownable2Step)
contract DiplomaRegistry is Ownable2Step {

    // Universités autorisées
    mapping(address => bool) public authorizedIssuers;

    // Structure d'un diplôme
    struct Diploma {
        address student;
        address issuer;
        bytes32 diplomaHash;
        string metadataURI;
        uint256 issuedAt;
        bool revoked;
    }

    // Stockage des diplômes
    mapping(uint256 => Diploma) public diplomas;

    // Nombre de diplômes
    uint256 public diplomaCount;

    // Identifiant associé à chaque hash déjà émis (0 = jamais émis)
    mapping(bytes32 => uint256) public diplomaIdByHash;

    // Événements
    event Issued(
        uint256 indexed diplomaId,
        address indexed student,
        address indexed issuer
    );

    event Revoked(
        uint256 indexed diplomaId,
        string reason
    );

    event IssuerAdded(address indexed issuer);
    event IssuerRemoved(address indexed issuer);

    // Constructeur : le déployeur est administrateur et émetteur
    constructor() Ownable(msg.sender) {}

    // Rotation de la clé administrateur : l'ancienne adresse perd
    // aussi son droit d'émettre, la nouvelle le reçoit
    function _transferOwnership(address newOwner) internal override {
        address previousOwner = owner();
        super._transferOwnership(newOwner);

        if (authorizedIssuers[previousOwner]) {
            authorizedIssuers[previousOwner] = false;
            emit IssuerRemoved(previousOwner);
        }

        if (!authorizedIssuers[newOwner]) {
            authorizedIssuers[newOwner] = true;
            emit IssuerAdded(newOwner);
        }
    }

    // Le registre ne doit jamais rester sans administrateur
    function renounceOwnership() public override onlyOwner {
        revert("Renonciation interdite");
    }

    // Vérifier l'université
    modifier onlyIssuer() {
        require(
            authorizedIssuers[msg.sender],
            "Universite non autorisee"
        );
        _;
    }

    // Ajouter une université
    function addIssuer(address issuer)
        public
        onlyOwner
    {
        require(issuer != address(0), "Adresse invalide");
        require(!authorizedIssuers[issuer], "Deja autorisee");

        authorizedIssuers[issuer] = true;

        emit IssuerAdded(issuer);
    }

    // Supprimer une université
    function removeIssuer(address issuer)
        public
        onlyOwner
    {
        require(authorizedIssuers[issuer], "Non autorisee");

        authorizedIssuers[issuer] = false;

        emit IssuerRemoved(issuer);
    }

    // Émettre un diplôme
    function issueDiploma(
        address student,
        bytes32 diplomaHash,
        string memory metadataURI
    )
        public
        onlyIssuer
    {
        require(student != address(0), "Etudiant invalide");
        require(diplomaHash != bytes32(0), "Hash invalide");
        require(diplomaIdByHash[diplomaHash] == 0, "Diplome deja emis");

        diplomaCount++;
        diplomaIdByHash[diplomaHash] = diplomaCount;

        diplomas[diplomaCount] = Diploma({
            student: student,
            issuer: msg.sender,
            diplomaHash: diplomaHash,
            metadataURI: metadataURI,
            issuedAt: block.timestamp,
            revoked: false
        });

        emit Issued(
            diplomaCount,
            student,
            msg.sender
        );
    }

    // Vérifier un diplôme
    function verify(
        uint256 diplomaId,
        bytes32 diplomaHash
    )
        public
        view
        returns (
            bool valid,
            address issuer,
            uint256 issuedAt,
            bool revoked
        )
    {
        Diploma storage diploma = diplomas[diplomaId];

        // Identifiant inexistant ou document différent : aucune
        // information sur le diplôme n'est retournée
        if (diploma.issuer == address(0) || diploma.diplomaHash != diplomaHash) {
            return (false, address(0), 0, false);
        }

        return (
            !diploma.revoked,
            diploma.issuer,
            diploma.issuedAt,
            diploma.revoked
        );
    }

    // Révoquer un diplôme
    function revokeDiploma(
        uint256 diplomaId,
        string memory reason
    )
        public
    {
        require(
            diplomaId > 0 && diplomaId <= diplomaCount,
            "Diplome inexistant"
        );

        Diploma storage diploma = diplomas[diplomaId];

        require(
            msg.sender == owner() ||
            (msg.sender == diploma.issuer && authorizedIssuers[msg.sender]),
            "Non autorise"
        );

        require(
            !diploma.revoked,
            "Diplome deja revoque"
        );

        require(
            bytes(reason).length > 0,
            "Motif obligatoire"
        );

        diploma.revoked = true;

        emit Revoked(diplomaId, reason);
    }
}
