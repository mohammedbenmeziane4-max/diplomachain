# DiplomaChain

Plateforme d'émission et de vérification de diplômes basée sur la blockchain Ethereum.
Projet de fin du module « Technologie Blockchain », ENSA de Fès.

Un employeur dépose le PDF reçu et sait en quelques secondes s'il est **authentique**,
**invalide** ou **révoqué**, sans compte ni portefeuille.

## Fonctionnalités

| Espace | Ce qu'on peut faire |
|---|---|
| Université | Émettre et révoquer des diplômes, autoriser ou retirer des émetteurs, effacer des données personnelles |
| Étudiant | Lister ses diplômes, obtenir un QR code et un lien de vérification |
| Vérification publique | Vérifier un PDF avec son identifiant, ouvrir un lien QR |
| Historique | Consulter les émissions et révocations à partir des événements |

## Architecture

```
PDF ──SHA-256 (navigateur)──► DiplomaRegistry (blockchain)
 │                             hash, émetteur, étudiant, date, statut
 │
 └─ clé d'accès ─────────────► Serveur off-chain (Node.js)
                               nom, intitulé, année, mention
```

| Donnée | Emplacement |
|---|---|
| Hash SHA-256 du PDF, adresses, date, statut, motif de révocation | On-chain |
| Empreinte salée des informations du diplômé (`metadataURI`) | On-chain |
| Nom, intitulé, année, mention | Off-chain |
| Fichier PDF | Jamais envoyé ni stocké |

Le motif de révocation est public et permanent : il ne doit contenir aucune donnée personnelle.

**Technologies :** Solidity 0.8.39, OpenZeppelin, Hardhat 3, viem, React, Vite, ethers.js.

## Installation

Prérequis : Node.js 22 ou plus récent, et l'extension MetaMask.

```bash
npm install
npm --prefix frontend install
```

## Lancer la démo en local

Exécuter les commandes depuis la racine du projet.

```bash
# Terminal 1 : blockchain locale
npx hardhat node

# Terminal 2 : déploiement, puis serveur off-chain
npx hardhat run scripts/deploy.ts --network localhost
node server/index.js

# Terminal 3 : interface (http://localhost:5173)
npm --prefix frontend run dev
```

Déployer juste après le démarrage de la chaîne : le contrat obtient alors l'adresse
attendue par défaut. Sinon, définir `VITE_CONTRACT_ADDRESS` et `CONTRACT_ADDRESS`.

### MetaMask

1. Ajouter un réseau : RPC `http://127.0.0.1:8545`, identifiant de chaîne `31337`.
2. Importer un compte de test affiché par `npx hardhat node`. Le premier compte est
   l'administrateur. Ces clés sont publiques : ne jamais les utiliser avec de vrais fonds.
3. Après un redémarrage de la chaîne, effacer les données d'activité du compte dans MetaMask.

## Scénario de démonstration

1. Avec le compte administrateur, émettre un diplôme pour l'adresse d'un deuxième compte.
2. Se connecter avec ce compte dans l'espace étudiant et afficher le QR code.
3. Vérifier le PDF : authentique. Vérifier un autre PDF avec le même identifiant : invalide.
4. Révoquer le diplôme, puis le vérifier à nouveau : révoqué.
5. Ouvrir l'historique.

## Tests

```bash
npx hardhat test              # contrat
npx hardhat test --coverage   # avec couverture
node --test server/app.test.js  # serveur off-chain
```

## Sécurité

| Risque | Mesure |
|---|---|
| Émission non autorisée | Seules les adresses autorisées peuvent émettre |
| Université retirée ou clé volée | Elle ne peut plus émettre ni révoquer |
| Rotation de la clé administrateur | Transfert en deux étapes (`Ownable2Step`), l'ancienne adresse perd ses droits |
| Contrat sans administrateur | `renounceOwnership` est désactivé |
| Réémission d'un diplôme | Un même hash n'est accepté qu'une fois |
| Fuite d'informations avec un faux document | `verify` ne retourne rien si le hash diffère |
| Réentrance | Le contrat ne fait aucun appel externe ni transfert d'Ether |
| Modification des données off-chain | Comparaison avec l'empreinte on-chain |

**Rotation d'une clé d'université :** l'administrateur retire l'ancienne adresse
(`removeIssuer`), autorise la nouvelle (`addIssuer`), puis révoque les diplômes frauduleux.

**RGPD :** les données off-chain sont effaçables. Le hash du PDF, les adresses et
l'empreinte restent sur la blockchain, qui est immuable.

## Variables d'environnement

| Variable | Utilisée par | Valeur par défaut |
|---|---|---|
| `VITE_CONTRACT_ADDRESS` | interface | première adresse locale |
| `VITE_RPC_URL` | interface | `http://127.0.0.1:8545` |
| `VITE_API_URL` | interface | `http://127.0.0.1:4001` |
| `VITE_PUBLIC_URL` | QR codes | adresse du site ouvert |
| `VITE_DEPLOY_BLOCK` | historique | `0` |
| `CONTRACT_ADDRESS`, `RPC_URL`, `PORT`, `HOST` | serveur | local, port `4001` |

## Déploiement sur Sepolia

```bash
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
npx hardhat run scripts/deploy.ts --network sepolia
```

L'interface n'accepte pour l'instant les transactions que sur la chaîne locale
(`31337`, dans `frontend/src/App.jsx`) : ce contrôle est à adapter pour Sepolia.

## Limites et perspectives

- Un diplôme révoqué pour erreur de saisie doit être réémis avec un nouveau PDF.
- La clé administrateur reste un point unique : utiliser un portefeuille multisignature.
- Toute université autorisée peut effacer les données d'un diplôme dont elle possède le PDF.
- Le serveur stocke un fichier JSON sans chiffrement ni HTTPS ; prévoir une base de données.
- Un QR code seul ne prouve pas que le document présenté est le bon : il faut vérifier le PDF.
- Bonus envisagés : signature EIP-712, Verifiable Credentials, IPFS.

## Structure

```
contracts/   DiplomaRegistry.sol
test/        tests du contrat
scripts/     déploiement
server/      stockage off-chain et ses tests
frontend/    interface React
```
