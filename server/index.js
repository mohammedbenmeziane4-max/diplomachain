import { fileURLToPath } from "node:url";
import { createPublicClient, http, parseAbi } from "viem";
import { createApp } from "./app.js";

const address =
  process.env.CONTRACT_ADDRESS || "0x5fbdb2315678afecb367f032d93f642f64180aa3";
const client = createPublicClient({
  transport: http(process.env.RPC_URL || "http://127.0.0.1:8545")
});
const abi = parseAbi([
  "function authorizedIssuers(address) view returns (bool)"
]);

const app = createApp({
  file: fileURLToPath(new URL("./data/metadata.json", import.meta.url)),
  isIssuer: (issuer) =>
    client.readContract({
      address,
      abi,
      functionName: "authorizedIssuers",
      args: [issuer]
    })
});

const port = Number(process.env.PORT || 4001);
const host = process.env.HOST || "127.0.0.1";
app.listen(port, host, () =>
  console.log(`Serveur off-chain : http://${host}:${port}`)
);
