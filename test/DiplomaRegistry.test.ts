import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { zeroAddress, zeroHash } from "viem";

describe("DiplomaRegistry", function () {

  const originalHash = `0x${"a".repeat(64)}` as const;
  const fakeHash = `0x${"b".repeat(64)}` as const;

  // 1. Enregistrer un diplôme
  it("Doit enregistrer un diplome", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, student] = await viem.getWalletClients();

    await contract.write.issueDiploma([
      student.account.address,
      originalHash,
      "diplome-test.json"
    ]);

    const count = await contract.read.diplomaCount();

    assert.equal(count, 1n);
  });

  // 2. Vérifier un diplôme valide
  it("Doit verifier un diplome valide", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, student] = await viem.getWalletClients();

    await contract.write.issueDiploma([
      student.account.address,
      originalHash,
      "diplome-test.json"
    ]);

    const result = await contract.read.verify([
      1n,
      originalHash
    ]);

    assert.equal(result[0], true);
  });

  // 3. Détecter un diplôme falsifié
  it("Doit detecter un diplome falsifie", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, student] = await viem.getWalletClients();

    await contract.write.issueDiploma([
      student.account.address,
      originalHash,
      "diplome-test.json"
    ]);

    const result = await contract.read.verify([
      1n,
      fakeHash
    ]);

    assert.equal(result[0], false);
  });

  // 4. Révoquer un diplôme
  it("Doit revoquer un diplome", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, student] = await viem.getWalletClients();

    await contract.write.issueDiploma([
      student.account.address,
      originalHash,
      "diplome-test.json"
    ]);

    await contract.write.revokeDiploma([
      1n,
      "Erreur administrative"
    ]);

    const result = await contract.read.verify([
      1n,
      originalHash
    ]);

    assert.equal(result[0], false);
    assert.equal(result[3], true);
  });

  // 5. Ajouter une université
  it("Doit autoriser une universite", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, university] = await viem.getWalletClients();

    await contract.write.addIssuer([
      university.account.address
    ]);

    const authorized = await contract.read.authorizedIssuers([
      university.account.address
    ]);

    assert.equal(authorized, true);
  });

  // 6. Retirer une université
  it("Doit retirer une universite", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, university] = await viem.getWalletClients();

    await contract.write.addIssuer([
      university.account.address
    ]);

    await contract.write.removeIssuer([
      university.account.address
    ]);

    const authorized = await contract.read.authorizedIssuers([
      university.account.address
    ]);

    assert.equal(authorized, false);
  });

  // 7. Refuser une université non autorisée
  it("Doit refuser une emission non autorisee", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, unauthorized, student] =
      await viem.getWalletClients();

    await assert.rejects(
      contract.write.issueDiploma(
        [
          student.account.address,
          originalHash,
          "diplome-test.json"
        ],
        {
          account: unauthorized.account
        }
      )
    );
  });

  // 8. Identifiant inexistant : réponse "invalide", sans erreur
  it("Doit declarer invalide un diplome inexistant", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    for (const id of [0n, 999n]) {
      const result = await contract.read.verify([id, originalHash]);

      assert.deepEqual(result, [false, zeroAddress, 0n, false]);
    }
  });

  // 9. Refuser une deuxième révocation
  it("Doit refuser une double revocation", async function () {

    const { viem } = await network.create();

    const contract = await viem.deployContract("DiplomaRegistry");

    const [, student] = await viem.getWalletClients();

    await contract.write.issueDiploma([
      student.account.address,
      originalHash,
      "diplome-test.json"
    ]);

    await contract.write.revokeDiploma([
      1n,
      "Erreur"
    ]);

    await assert.rejects(
      contract.write.revokeDiploma([
        1n,
        "Deuxieme revocation"
      ])
    );
  });

  // Contrat avec une université (émettrice du diplôme 1)
  async function setup() {
    const { viem } = await network.create();
    const contract = await viem.deployContract("DiplomaRegistry");
    const [admin, university, student, other] = await viem.getWalletClients();

    await contract.write.addIssuer([university.account.address]);
    await contract.write.issueDiploma(
      [student.account.address, originalHash, ""],
      { account: university.account }
    );

    return { viem, contract, admin, university, student, other };
  }

  it("Une universite retiree ne peut plus revoquer", async function () {
    const { viem, contract, university } = await setup();
    await contract.write.removeIssuer([university.account.address]);

    await viem.assertions.revertWith(
      contract.write.revokeDiploma([1n, "Fraude"], { account: university.account }),
      "Non autorise"
    );

    // L'administrateur le peut toujours
    await contract.write.revokeDiploma([1n, "Fraude"]);
  });

  it("Une universite autorisee revoque son propre diplome", async function () {
    const { contract, university } = await setup();

    await contract.write.revokeDiploma([1n, "Erreur"], { account: university.account });

    const result = await contract.read.verify([1n, originalHash]);
    assert.equal(result[3], true);
  });

  it("Un tiers ne peut ni revoquer ni gerer les emetteurs", async function () {
    const { viem, contract, other } = await setup();
    const account = other.account;

    await viem.assertions.revertWith(
      contract.write.revokeDiploma([1n, "Fraude"], { account }),
      "Non autorise"
    );
    await viem.assertions.revertWithCustomError(
      contract.write.addIssuer([account.address], { account }),
      contract,
      "OwnableUnauthorizedAccount"
    );
    await viem.assertions.revertWithCustomError(
      contract.write.removeIssuer([account.address], { account }),
      contract,
      "OwnableUnauthorizedAccount"
    );
  });

  it("Un faux document ne revele pas le statut d'un diplome revoque", async function () {
    const { contract } = await setup();
    await contract.write.revokeDiploma([1n, "Fraude"]);

    const result = await contract.read.verify([1n, fakeHash]);

    assert.deepEqual(result, [false, zeroAddress, 0n, false]);
  });

  it("Un meme hash ne peut pas etre emis deux fois, meme apres revocation", async function () {
    const { viem, contract, student } = await setup();
    const emit = () =>
      contract.write.issueDiploma([student.account.address, originalHash, ""]);

    await viem.assertions.revertWith(emit(), "Diplome deja emis");
    await contract.write.revokeDiploma([1n, "Fraude"]);
    await viem.assertions.revertWith(emit(), "Diplome deja emis");
    assert.equal(await contract.read.diplomaIdByHash([originalHash]), 1n);
  });

  it("La rotation de la cle administrateur retire les droits de l'ancienne", async function () {
    const { viem, contract, admin, other } = await setup();

    await contract.write.transferOwnership([other.account.address]);
    // Rien ne change avant l'acceptation
    assert.equal(await contract.read.authorizedIssuers([admin.account.address]), true);

    await contract.write.acceptOwnership({ account: other.account });

    assert.equal(await contract.read.authorizedIssuers([admin.account.address]), false);
    assert.equal(await contract.read.authorizedIssuers([other.account.address]), true);
    await viem.assertions.revertWithCustomError(
      contract.write.addIssuer([admin.account.address]),
      contract,
      "OwnableUnauthorizedAccount"
    );
  });

  it("Doit interdire la renonciation a l'administration", async function () {
    const { viem, contract } = await setup();

    await viem.assertions.revertWith(
      contract.write.renounceOwnership(),
      "Renonciation interdite"
    );
  });

  it("Doit valider les entrees", async function () {
    const { viem, contract, student, university } = await setup();
    const to = student.account.address;

    await viem.assertions.revertWith(
      contract.write.issueDiploma([zeroAddress, fakeHash, ""]),
      "Etudiant invalide"
    );
    await viem.assertions.revertWith(
      contract.write.issueDiploma([to, zeroHash, ""]),
      "Hash invalide"
    );
    await viem.assertions.revertWith(
      contract.write.revokeDiploma([1n, ""]),
      "Motif obligatoire"
    );
    await viem.assertions.revertWith(
      contract.write.revokeDiploma([99n, "Erreur"]),
      "Diplome inexistant"
    );
    await viem.assertions.revertWith(
      contract.write.addIssuer([zeroAddress]),
      "Adresse invalide"
    );
    await viem.assertions.revertWith(
      contract.write.addIssuer([university.account.address]),
      "Deja autorisee"
    );
    await viem.assertions.revertWith(
      contract.write.removeIssuer([to]),
      "Non autorisee"
    );
  });

});