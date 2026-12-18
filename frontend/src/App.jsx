import { useEffect, useState } from "react";
import {
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  isAddress
} from "ethers";
import QRCode from "qrcode";
import "./App.css";
import {
  accessKey,
  deleteMetadata,
  fetchMetadata,
  newMetadata,
  saveMetadata
} from "./metadata.js";
import {
  Address,
  Details,
  FileDrop,
  Icon,
  PanelTitle,
  Status,
  Verdict
} from "./ui.jsx";

const CONTRACT_ADDRESS =
  import.meta.env.VITE_CONTRACT_ADDRESS ||
  "0x5fbdb2315678afecb367f032d93f642f64180aa3";

const RPC_URL =
  import.meta.env.VITE_RPC_URL || "http://127.0.0.1:8545";

// Bloc de déploiement du contrat (utile sur Sepolia)
const DEPLOY_BLOCK = Number(import.meta.env.VITE_DEPLOY_BLOCK || 0);

// Adresse publique du site, encodée dans les QR codes
const PUBLIC_URL =
  import.meta.env.VITE_PUBLIC_URL ||
  window.location.origin + window.location.pathname;

// Identifiant reçu par un lien ou un QR code : ?verify=3
const LINKED_ID = (() => {
  const id = new URLSearchParams(window.location.search).get("verify");
  return /^[1-9]\d*$/.test(id ?? "") ? id : "";
})();

const ABI = [
  "function owner() view returns (address)",
  "function diplomaCount() view returns (uint256)",
  "function diplomaIdByHash(bytes32) view returns (uint256)",
  "function diplomas(uint256) view returns (address student,address issuer,bytes32 diplomaHash,string metadataURI,uint256 issuedAt,bool revoked)",
  "function authorizedIssuers(address) view returns (bool)",
  "function issueDiploma(address student,bytes32 diplomaHash,string metadataURI)",
  "function revokeDiploma(uint256 diplomaId,string reason)",
  "function verify(uint256 diplomaId,bytes32 diplomaHash) view returns (bool valid,address issuer,uint256 issuedAt,bool revoked)",
  "function addIssuer(address issuer)",
  "function removeIssuer(address issuer)",
  "event Issued(uint256 indexed diplomaId,address indexed student,address indexed issuer)",
  "event Revoked(uint256 indexed diplomaId,string reason)"
];

const localProvider = new JsonRpcProvider(RPC_URL);

async function hashFile(file) {
  if (!file) throw new Error("Sélectionne un fichier PDF.");

  if (!file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Le fichier doit être un PDF.");
  }

  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);

  return (
    "0x" +
    Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("")
  );
}

const PAGES = [
  ["accueil", "Accueil", "home"],
  ["universite", "Université", "school"],
  ["etudiant", "Étudiant", "cap"],
  ["verification", "Vérification", "search"],
  ["historique", "Historique", "history"]
];

function formatDate(timestamp) {
  return new Date(Number(timestamp) * 1000).toLocaleDateString("fr-FR");
}

function VerificationQR({ id }) {
  const [image, setImage] = useState("");
  const link = `${PUBLIC_URL}?verify=${id}`;

  useEffect(() => {
    QRCode.toDataURL(link, { width: 180, margin: 1 }).then(setImage);
  }, [link]);

  return (
    <div className="qr">
      {image && (
        <img src={image} alt={`QR code de vérification du diplôme ${id}`} />
      )}
      <a href={link} target="_blank" rel="noreferrer">
        Lien de vérification
      </a>
      {image && (
        <a href={image} download={`diplome-${id}-qr.png`}>
          Télécharger le QR
        </a>
      )}
    </div>
  );
}

function App() {
  const [page, setPage] = useState(LINKED_ID ? "verification" : "accueil");
  const [account, setAccount] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [student, setStudent] = useState("");
  const [pdf, setPdf] = useState(null);
  const emptyInfo = { nom: "", intitule: "", annee: "", mention: "" };
  const [info, setInfo] = useState(emptyInfo);
  const [erasePdf, setErasePdf] = useState(null);

  const [verifyId, setVerifyId] = useState(LINKED_ID);
  const [linked, setLinked] = useState(null);
  const [history, setHistory] = useState(null);
  const [verifyPdf, setVerifyPdf] = useState(null);
  const [result, setResult] = useState(null);

  const [revokeId, setRevokeId] = useState("");
  const [reason, setReason] = useState("");

  const [issuerAddress, setIssuerAddress] = useState("");
  const [diplomas, setDiplomas] = useState([]);

  function readContract() {
    return new Contract(CONTRACT_ADDRESS, ABI, localProvider);
  }

  async function writeContract() {
    if (!window.ethereum) {
      throw new Error("Installe MetaMask pour continuer.");
    }

    const provider = new BrowserProvider(window.ethereum);
    const network = await provider.getNetwork();

    if (network.chainId !== 31337n) {
      throw new Error("Sélectionne le réseau Hardhat local dans MetaMask.");
    }

    const signer = await provider.getSigner();

    return new Contract(CONTRACT_ADDRESS, ABI, signer);
  }

  async function connectWallet() {
    try {
      if (!window.ethereum) {
        throw new Error("MetaMask n'est pas installé.");
      }

      const provider = new BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);

      setAccount(accounts[0]);
      setMessage("Portefeuille connecté.");
    } catch (error) {
      setMessage(error.shortMessage || error.message);
    }
  }

  async function execute(action) {
    setLoading(true);
    setMessage("");

    try {
      await action();
    } catch (error) {
      setMessage(error.shortMessage || error.message);
    } finally {
      setLoading(false);
    }
  }

  async function issueDiploma(event) {
    event.preventDefault();

    await execute(async () => {
      if (!isAddress(student)) {
        throw new Error("Adresse étudiant invalide.");
      }

      const hash = await hashFile(pdf);
      const contract = await writeContract();

      // Évite d'enregistrer des données pour une transaction refusée
      if ((await contract.diplomaIdByHash(hash)) !== 0n) {
        throw new Error("Ce diplôme a déjà été émis.");
      }

      const metadata = await newMetadata(info);
      await saveMetadata(contract.runner, await accessKey(pdf), metadata);

      const tx = await contract.issueDiploma(
        student,
        hash,
        metadata.uri
      );

      await tx.wait();

      const count = await contract.diplomaCount();

      setMessage(`Diplôme enregistré ! Identifiant : ${count}`);
      setStudent("");
      setPdf(null);
      setInfo(emptyInfo);
      event.target.reset();
    });
  }

  async function eraseData(event) {
    event.preventDefault();

    await execute(async () => {
      if (!erasePdf) throw new Error("Sélectionne un fichier PDF.");

      const contract = await writeContract();
      await deleteMetadata(contract.runner, await accessKey(erasePdf));

      setMessage("Données personnelles effacées du serveur.");
      event.target.reset();
      setErasePdf(null);
    });
  }

  async function verifyDiploma(event) {
    event.preventDefault();

    await execute(async () => {
      setResult(null);

      if (!/^[1-9]\d*$/.test(verifyId)) {
        throw new Error("Identifiant invalide.");
      }

      const hash = await hashFile(verifyPdf);
      const contract = readContract();

      const response = await contract.verify(
        BigInt(verifyId),
        hash
      );

      // Informations off-chain, seulement si le document correspond
      let details = null;
      if (response[0] || response[3]) {
        const diploma = await contract.diplomas(BigInt(verifyId));
        details = await fetchMetadata(
          await accessKey(verifyPdf),
          diploma.metadataURI
        );
      }

      setResult({
        details,
        valid: response[0],
        issuer: response[1],
        date: formatDate(response[2]),
        revoked: response[3]
      });
    });
  }

  async function revokeDiploma(event) {
    event.preventDefault();

    await execute(async () => {
      if (!/^[1-9]\d*$/.test(revokeId)) {
        throw new Error("Identifiant invalide.");
      }

      if (!reason.trim()) {
        throw new Error("Indique un motif.");
      }

      const contract = await writeContract();

      const tx = await contract.revokeDiploma(
        BigInt(revokeId),
        reason
      );

      await tx.wait();

      setMessage("Diplôme révoqué avec succès.");
      setRevokeId("");
      setReason("");
    });
  }

  async function manageIssuer(action) {
    await execute(async () => {
      if (!isAddress(issuerAddress)) {
        throw new Error("Adresse invalide.");
      }

      const contract = await writeContract();

      const tx =
        action === "add"
          ? await contract.addIssuer(issuerAddress)
          : await contract.removeIssuer(issuerAddress);

      await tx.wait();

      setMessage(
        action === "add"
          ? "Université autorisée."
          : "Autorisation retirée."
      );

      setIssuerAddress("");
    });
  }

  async function loadDiplomas() {
    await execute(async () => {
      if (!account) {
        throw new Error("Connecte ton portefeuille.");
      }

      const contract = readContract();
      const count = await contract.diplomaCount();
      const items = [];

      for (let i = 1n; i <= count; i++) {
        const diploma = await contract.diplomas(i);

        if (
          diploma.student.toLowerCase() ===
          account.toLowerCase()
        ) {
          items.push({
            id: i.toString(),
            issuer: diploma.issuer,
            hash: diploma.diplomaHash,
            date: formatDate(diploma.issuedAt),
            revoked: diploma.revoked
          });
        }
      }

      setDiplomas(items);
      setMessage(`${items.length} diplôme(s) trouvé(s).`);
    });
  }

  async function loadHistory() {
    await execute(async () => {
      const contract = readContract();

      const [issued, revoked] = await Promise.all([
        contract.queryFilter("Issued", DEPLOY_BLOCK),
        contract.queryFilter("Revoked", DEPLOY_BLOCK)
      ]);

      const reasons = new Map(
        revoked.map((event) => [event.args.diplomaId, event.args.reason])
      );

      const items = await Promise.all(
        issued.map(async (event) => {
          const { diplomaId, student, issuer } = event.args;
          const diploma = await contract.diplomas(diplomaId);

          return {
            id: diplomaId.toString(),
            student,
            issuer,
            date: formatDate(diploma.issuedAt),
            revoked: diploma.revoked,
            reason: reasons.get(diplomaId),
            transaction: event.transactionHash
          };
        })
      );

      setHistory(items.reverse());
    });
  }

  // Arrivée par QR code : affiche l'état de l'enregistrement
  useEffect(() => {
    if (!LINKED_ID) return;

    (async () => {
      try {
        const diploma = await new Contract(
          CONTRACT_ADDRESS,
          ABI,
          localProvider
        ).diplomas(BigInt(LINKED_ID));

        setLinked({
          found: diploma.issuedAt > 0n,
          issuer: diploma.issuer,
          date: formatDate(diploma.issuedAt),
          revoked: diploma.revoked
        });
      } catch (error) {
        setMessage(error.shortMessage || error.message);
      }
    })();
  }, []);

  useEffect(() => {
    if (!window.ethereum?.on) return;

    const refresh = () => window.location.reload();

    window.ethereum.on("accountsChanged", refresh);
    window.ethereum.on("chainChanged", refresh);

    return () => {
      window.ethereum.removeListener("accountsChanged", refresh);
      window.ethereum.removeListener("chainChanged", refresh);
    };
  }, []);

  function goTo(key) {
    setPage(key);
    setMessage("");
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <button className="brand" onClick={() => goTo("accueil")}>
            <span className="brand-icon">
              <Icon name="cap" size={24} />
            </span>
            <span>
              <strong>DiplomaChain</strong>
              <small>Certification blockchain</small>
            </span>
          </button>

          <nav className="navigation" aria-label="Navigation principale">
            {PAGES.map(([key, label, icon]) => (
              <button
                key={key}
                className={page === key ? "active" : ""}
                aria-current={page === key ? "page" : undefined}
                onClick={() => goTo(key)}
              >
                <Icon name={icon} size={18} />
                {label}
              </button>
            ))}
          </nav>

          <button className="btn wallet" onClick={connectWallet}>
            <Icon name="wallet" size={18} />
            {account ? (
              `${account.slice(0, 6)}…${account.slice(-4)}`
            ) : (
              <span>
                Connecter<span className="wide-only"> MetaMask</span>
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="container" key={page}>
        {page === "accueil" && (
          <>
            <section className="hero">
              <span className="badge">
                <Icon name="shield" size={16} /> Sécurisé par Ethereum
              </span>
              <h1>
                Des diplômes <em>infalsifiables</em>, vérifiables en quelques
                secondes
              </h1>
              <p>
                Émettez, consultez et vérifiez des diplômes académiques sans
                publier de données personnelles en clair sur la blockchain.
              </p>
              <div className="hero-actions">
                <button className="btn light" onClick={() => goTo("verification")}>
                  <Icon name="search" size={18} /> Vérifier un diplôme
                </button>
                <button className="btn ghost" onClick={() => goTo("universite")}>
                  Espace université
                </button>
              </div>
            </section>

            <h2 className="section-title">Comment ça marche</h2>
            <ol className="steps">
              <li>
                <h3>Émission</h3>
                <p>
                  L'université importe le PDF. Son empreinte SHA-256 est
                  calculée dans le navigateur puis ancrée sur la blockchain.
                </p>
              </li>
              <li>
                <h3>Partage</h3>
                <p>
                  L'étudiant transmet son diplôme avec un QR code ou un lien de
                  vérification.
                </p>
              </li>
              <li>
                <h3>Vérification</h3>
                <p>
                  L'employeur dépose le PDF reçu : valide, invalide ou révoqué,
                  sans compte ni portefeuille.
                </p>
              </li>
            </ol>

            <h2 className="section-title">Choisissez votre espace</h2>
            <div className="cards">
              {[
                ["universite", "school", "Université", "Émettre, révoquer et gérer les émetteurs."],
                ["etudiant", "cap", "Étudiant", "Retrouver ses diplômes et leurs QR codes."],
                ["verification", "search", "Employeur", "Contrôler l'authenticité d'un document."]
              ].map(([key, icon, title, text]) => (
                <button className="card" key={key} onClick={() => goTo(key)}>
                  <span className="tile">
                    <Icon name={icon} size={24} />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <span className="card-link">Accéder →</span>
                </button>
              ))}
            </div>
          </>
        )}

        {page === "universite" && (
          <>
            <div className="page-head">
              <h1>Espace université</h1>
              <p>Réservé aux adresses autorisées par le contrat.</p>
            </div>

            <div className="workspace">
              <section className="panel">
                <PanelTitle
                  icon="file"
                  title="Émettre un diplôme"
                  text="Le PDF ne quitte pas votre navigateur."
                />

                <form onSubmit={issueDiploma}>
                  <label className="field">
                    <span>Adresse Ethereum de l'étudiant</span>
                    <input
                      value={student}
                      onChange={(e) => setStudent(e.target.value)}
                      placeholder="0x…"
                      required
                    />
                  </label>

                  <FileDrop label="Diplôme (PDF)" file={pdf} onFile={setPdf} />

                  <div className="field-row">
                    {[
                      ["nom", "Nom du diplômé"],
                      ["intitule", "Intitulé du diplôme"],
                      ["annee", "Année"],
                      ["mention", "Mention"]
                    ].map(([field, label]) => (
                      <label className="field" key={field}>
                        <span>{label}</span>
                        <input
                          value={info[field]}
                          onChange={(e) =>
                            setInfo({ ...info, [field]: e.target.value })
                          }
                          maxLength={200}
                          required
                        />
                      </label>
                    ))}
                  </div>

                  <button className="btn primary" disabled={loading}>
                    {loading ? "Traitement…" : "Émettre le diplôme"}
                  </button>
                </form>
              </section>

              <div className="stack">
                <section className="panel">
                  <PanelTitle
                    icon="ban"
                    tone="red"
                    title="Révoquer"
                    text="Action définitive."
                  />

                  <form onSubmit={revokeDiploma}>
                    <label className="field">
                      <span>Identifiant du diplôme</span>
                      <input
                        type="number"
                        min="1"
                        value={revokeId}
                        onChange={(e) => setRevokeId(e.target.value)}
                        required
                      />
                    </label>
                    <label className="field">
                      <span>Motif</span>
                      <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Erreur, fraude, plagiat…"
                        required
                      />
                    </label>
                    <button className="btn danger" disabled={loading}>
                      Révoquer le diplôme
                    </button>
                  </form>
                </section>

                <section className="panel">
                  <PanelTitle
                    icon="users"
                    title="Universités"
                    text="Réservé à l'administrateur."
                  />
                  <label className="field">
                    <span>Adresse de l'université</span>
                    <input
                      value={issuerAddress}
                      onChange={(e) => setIssuerAddress(e.target.value)}
                      placeholder="0x…"
                    />
                  </label>
                  <div className="actions">
                    <button
                      className="btn primary"
                      disabled={loading}
                      onClick={() => manageIssuer("add")}
                    >
                      Autoriser
                    </button>
                    <button
                      className="btn outline"
                      disabled={loading}
                      onClick={() => manageIssuer("remove")}
                    >
                      Retirer
                    </button>
                  </div>
                </section>

                <section className="panel">
                  <PanelTitle
                    icon="trash"
                    tone="red"
                    title="Données personnelles"
                    text="Droit à l'effacement (RGPD)."
                  />
                  <form onSubmit={eraseData}>
                    <FileDrop
                      label="PDF du diplôme concerné"
                      file={erasePdf}
                      onFile={setErasePdf}
                    />
                    <button className="btn outline" disabled={loading}>
                      Effacer les données
                    </button>
                  </form>
                </section>
              </div>
            </div>
          </>
        )}

        {page === "etudiant" && (
          <>
            <div className="page-head">
              <h1>Espace étudiant</h1>
              <p>Les diplômes associés à votre portefeuille.</p>
            </div>

            <div className="toolbar">
              <button className="btn primary" disabled={loading} onClick={loadDiplomas}>
                {loading ? "Chargement…" : "Charger mes diplômes"}
              </button>
            </div>

            {diplomas.length === 0 && (
              <div className="empty">
                <Icon name="cap" size={40} />
                <p>Connectez votre portefeuille puis chargez vos diplômes.</p>
              </div>
            )}

            <div className="diploma-list">
              {diplomas.map((diploma) => (
                <article className="diploma" key={diploma.id}>
                  <div className="diploma-head">
                    <h3>Diplôme #{diploma.id}</h3>
                    <Status revoked={diploma.revoked} />
                  </div>
                  <Details
                    items={[
                      ["Émetteur", <Address value={diploma.issuer} />],
                      ["Date", diploma.date]
                    ]}
                  />
                  <p className="hash">{diploma.hash}</p>
                  <VerificationQR id={diploma.id} />
                </article>
              ))}
            </div>
          </>
        )}

        {page === "verification" && (
          <div className="narrow">
            <div className="page-head center">
              <h1>Vérifier un diplôme</h1>
              <p>Gratuit, sans compte et sans portefeuille.</p>
            </div>

            <section className="panel">
              <form onSubmit={verifyDiploma}>
                <label className="field">
                  <span>Identifiant du diplôme</span>
                  <input
                    type="number"
                    min="1"
                    value={verifyId}
                    onChange={(e) => {
                      setVerifyId(e.target.value);
                      setResult(null);
                    }}
                    placeholder="Exemple : 1"
                    required
                  />
                </label>

                <FileDrop
                  label="Diplôme reçu (PDF)"
                  file={verifyPdf}
                  onFile={(file) => {
                    setVerifyPdf(file);
                    setResult(null);
                  }}
                />

                <button className="btn primary" disabled={loading}>
                  <Icon name="shield" size={18} />
                  {loading ? "Vérification…" : "Vérifier l'authenticité"}
                </button>
              </form>
            </section>

            {linked && !result && verifyId === LINKED_ID && (
              <Verdict
                tone={!linked.found ? "invalid" : linked.revoked ? "warning" : "success"}
                title={
                  !linked.found
                    ? "Diplôme inexistant"
                    : linked.revoked
                    ? "Diplôme révoqué"
                    : "Diplôme enregistré et non révoqué"
                }
              >
                {linked.found && (
                  <>
                    <Details
                      items={[
                        ["Émetteur", <Address value={linked.issuer} />],
                        ["Date d'émission", linked.date]
                      ]}
                    />
                    <p>
                      Importez le PDF reçu pour confirmer qu'il s'agit bien de
                      ce diplôme.
                    </p>
                  </>
                )}
              </Verdict>
            )}

            {result && (
              <Verdict
                tone={result.revoked ? "warning" : result.valid ? "success" : "invalid"}
                title={
                  result.revoked
                    ? "Diplôme révoqué"
                    : result.valid
                    ? "Diplôme authentique"
                    : "Diplôme invalide"
                }
              >
                {result.valid || result.revoked ? (
                  <>
                    <Details
                      items={[
                        ...(result.details?.data
                          ? [
                              ["Diplômé", result.details.data.nom],
                              ["Intitulé", result.details.data.intitule],
                              ["Année", result.details.data.annee],
                              ["Mention", result.details.data.mention]
                            ]
                          : []),
                        ["Émetteur", <Address value={result.issuer} />],
                        ["Date d'émission", result.date]
                      ]}
                    />
                    {result.details?.error && <p>{result.details.error}</p>}
                  </>
                ) : (
                  <p>Ce document ne correspond pas à cet identifiant.</p>
                )}
              </Verdict>
            )}
          </div>
        )}

        {page === "historique" && (
          <>
            <div className="page-head">
              <h1>Historique des émissions</h1>
              <p>Reconstitué à partir des événements de la blockchain.</p>
            </div>

            <div className="toolbar">
              <button className="btn primary" disabled={loading} onClick={loadHistory}>
                {loading ? "Chargement…" : "Charger l'historique"}
              </button>
            </div>

            {history && (
              <div className="stats">
                <div>
                  <strong>{history.length}</strong> émis
                </div>
                <div>
                  <strong>{history.filter((d) => !d.revoked).length}</strong> actifs
                </div>
                <div>
                  <strong>{history.filter((d) => d.revoked).length}</strong> révoqués
                </div>
              </div>
            )}

            {history?.length === 0 && (
              <div className="empty">
                <Icon name="history" size={40} />
                <p>Aucun diplôme émis.</p>
              </div>
            )}

            <div className="diploma-list">
              {history?.map((item) => (
                <article className="diploma" key={item.id}>
                  <div className="diploma-head">
                    <h3>Diplôme #{item.id}</h3>
                    <Status revoked={item.revoked} />
                  </div>
                  <Details
                    items={[
                      ["Émetteur", <Address value={item.issuer} />],
                      ["Étudiant", <Address value={item.student} />],
                      ["Date", item.date],
                      ...(item.revoked ? [["Motif", item.reason]] : [])
                    ]}
                  />
                  <p className="hash">Transaction : {item.transaction}</p>
                </article>
              ))}
            </div>
          </>
        )}
      </main>

      {message && (
        <div className="toast" role="status">
          <span>{message}</span>
          <button aria-label="Fermer" onClick={() => setMessage("")}>
            <Icon name="cross" size={16} />
          </button>
        </div>
      )}

      <footer>DiplomaChain · Projet académique Blockchain · ENSA Fès</footer>
    </div>
  );
}

export default App;
