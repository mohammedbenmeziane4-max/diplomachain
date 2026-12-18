import { network } from "hardhat";

async function main() {
  const { viem } = await network.create();

  console.log("Déploiement de DiplomaRegistry...");

  const contract = await viem.deployContract("DiplomaRegistry");

  console.log("Contrat déployé !");
  console.log("Adresse :", contract.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});