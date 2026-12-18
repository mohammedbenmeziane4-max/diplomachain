// Informations du diplôme stockées off-chain (voir server/app.js)
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:4001";

async function sha256(data) {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

// Empreinte salée des informations : publiée on-chain, elle permet de
// détecter une modification des données sur le serveur
function commit(salt, { nom, intitule, annee, mention }) {
  const text = JSON.stringify([salt, nom, intitule, annee, mention]);
  return sha256(new TextEncoder().encode(text));
}

export async function accessKey(file) {
  return sha256(await new Blob(["DiplomaChain:", file]).arrayBuffer());
}

export async function newMetadata(data) {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const commitment = await commit(salt, data);
  return { salt, data, commitment, uri: `sha256:${commitment}` };
}

async function call(path, method, body) {
  const response = await fetch(`${API_URL}/metadata/${path}`, {
    method,
    body: JSON.stringify(body)
  }).catch(() => {
    throw new Error("Serveur off-chain injoignable.");
  });

  if (!response.ok) {
    const { error } = await response.json();
    throw new Error(error);
  }
}

export async function saveMetadata(signer, key, metadata) {
  const { salt, data, commitment } = metadata;
  const signature = await signer.signMessage(
    `DiplomaChain enregistrement\n${key}\n${commitment}`
  );
  await call(`${key}/${commitment}`, "POST", { salt, data, signature });
}

export async function deleteMetadata(signer, key) {
  const signature = await signer.signMessage(
    `DiplomaChain suppression\n${key}`
  );
  await call(key, "DELETE", { signature });
}

// Ne fait jamais échouer la vérification blockchain
export async function fetchMetadata(key, uri) {
  const commitment = uri.replace(/^sha256:/, "");
  try {
    const response = await fetch(`${API_URL}/metadata/${key}/${commitment}`);
    if (!response.ok) return { error: "Informations du diplômé non disponibles." };

    const { salt, data } = await response.json();
    if ((await commit(salt, data)) !== commitment) {
      return { error: "⚠️ Les informations du serveur ont été modifiées." };
    }
    return { data };
  } catch {
    return { error: "Serveur off-chain injoignable." };
  }
}
