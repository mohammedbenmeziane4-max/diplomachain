import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createApp } from "./app.js";

describe("Serveur off-chain", () => {
  const university = privateKeyToAccount(generatePrivateKey());
  const stranger = privateKeyToAccount(generatePrivateKey());
  const dir = mkdtempSync(join(tmpdir(), "diploma-"));
  const file = join(dir, "metadata.json");
  const key = "a".repeat(64);
  const commitment = "b".repeat(64);
  const data = { nom: "Test", intitule: "Ingénieur", annee: "2026", mention: "Bien" };
  let app, base;

  before(async () => {
    app = createApp({ file, isIssuer: async (a) => a === university.address });
    await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${app.address().port}/metadata/${key}`;
  });
  after(() => {
    app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const post = async (account, body = data) =>
    fetch(`${base}/${commitment}`, {
      method: "POST",
      body: JSON.stringify({
        salt: "c".repeat(64),
        data: body,
        signature: await account.signMessage({
          message: `DiplomaChain enregistrement\n${key}\n${commitment}`
        })
      })
    });
  const remove = async (account) =>
    fetch(base, {
      method: "DELETE",
      body: JSON.stringify({
        signature: await account.signMessage({
          message: `DiplomaChain suppression\n${key}`
        })
      })
    });

  it("refuse une signature non autorisée", async () => {
    assert.equal((await post(stranger)).status, 403);
    assert.equal((await fetch(`${base}/${commitment}`)).status, 404);
  });

  it("refuse des données incomplètes", async () => {
    assert.equal((await post(university, { nom: "Test" })).status, 400);
  });

  it("enregistre puis relit les données", async () => {
    assert.equal((await post(university)).status, 201);
    const record = await (await fetch(`${base}/${commitment}`)).json();
    assert.deepEqual(record.data, data);
    assert.match(readFileSync(file, "utf8"), /Ingénieur/);
  });

  it("efface les données à la demande d'une université seulement", async () => {
    assert.equal((await remove(stranger)).status, 403);
    assert.equal((await remove(university)).status, 200);
    assert.equal((await fetch(`${base}/${commitment}`)).status, 404);
    assert.doesNotMatch(readFileSync(file, "utf8"), /Ingénieur/);
  });
});
