// Stockage off-chain des informations du diplôme (nom, intitulé, année, mention).
// Rien ici n'est écrit sur la blockchain, et les données restent effaçables (RGPD).
//
// Clé d'accès = SHA-256("DiplomaChain:" + PDF) : calculable seulement par qui
// possède le document, et jamais publiée on-chain.
import { createServer } from "node:http";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { recoverMessageAddress } from "viem";

const HEX = /^[0-9a-f]{64}$/;
const FIELDS = ["nom", "intitule", "annee", "mention"];

export function createApp({ file, isIssuer }) {
  let records = {};
  try {
    records = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  function save() {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file + ".tmp", JSON.stringify(records, null, 2));
    renameSync(file + ".tmp", file);
  }

  // Seule une université autorisée par le contrat peut écrire ou effacer
  async function signedByIssuer(message, signature) {
    try {
      const address = await recoverMessageAddress({ message, signature });
      return await isIssuer(address);
    } catch (error) {
      console.error(error.shortMessage || error.message);
      return false;
    }
  }

  async function readBody(request) {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 10_000) throw new Error("Requête trop grande");
    }
    return JSON.parse(body);
  }

  return createServer(async (request, response) => {
    const send = (status, data) => {
      response.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, DELETE",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      response.end(JSON.stringify(data));
    };

    try {
      if (request.method === "OPTIONS") return send(200, {});

      const [root, key, commitment] = request.url.split("/").filter(Boolean);
      if (root !== "metadata" || !HEX.test(key ?? "")) {
        return send(404, { error: "Introuvable" });
      }

      if (request.method === "GET") {
        const record = records[key]?.[commitment];
        return record ? send(200, record) : send(404, { error: "Introuvable" });
      }

      if (request.method === "POST") {
        const { salt, data, signature } = await readBody(request);
        const valid =
          HEX.test(commitment ?? "") &&
          HEX.test(salt ?? "") &&
          FIELDS.every(
            (f) => typeof data?.[f] === "string" && data[f].length <= 200
          );
        if (!valid) return send(400, { error: "Données invalides" });

        const message = `DiplomaChain enregistrement\n${key}\n${commitment}`;
        if (!(await signedByIssuer(message, signature))) {
          return send(403, { error: "Université non autorisée" });
        }

        records[key] ??= {};
        records[key][commitment] = {
          salt,
          data: Object.fromEntries(FIELDS.map((f) => [f, data[f]]))
        };
        save();
        return send(201, {});
      }

      if (request.method === "DELETE") {
        const { signature } = await readBody(request);
        const message = `DiplomaChain suppression\n${key}`;
        if (!(await signedByIssuer(message, signature))) {
          return send(403, { error: "Université non autorisée" });
        }
        if (!records[key]) return send(404, { error: "Introuvable" });

        delete records[key];
        save();
        return send(200, {});
      }

      return send(405, { error: "Méthode non autorisée" });
    } catch (error) {
      console.error(error.message);
      return send(400, { error: "Requête invalide" });
    }
  });
}
