// Starts a temporary blockchain on this computer, deploys ThraCoin and registers the
// demo hospitals and store. Everything on it is lost when this script stops.
import { network } from "hardhat";

const port = Number(process.env.CHAIN_PORT ?? 8545);
const url = `http://127.0.0.1:${port}`;
const server = await network.createServer(undefined, "127.0.0.1", port);
await server.listen();

const { ethers } = await network.create({ network: "localhost", override: { url } });
const signers = await ethers.getSigners();
const [ministry, city, lakeside, hill, store] = signers;

// The website's local approver. See web/src/lib/approver.ts.
const coin = await ethers.deployContract("ThraCoinV4", [
  ministry.address,
  signers[18].address,
  10n,
  90n * 24n * 60n * 60n,
]);
for (const hospital of [city, lakeside, hill]) {
  await (await coin.addHospital(hospital.address)).wait();
  await (await coin.mintToHospital(hospital.address, 1000n)).wait();
}
await (await coin.addStore(store.address)).wait();

// Hardhat's well-known test phrase. Anyone can use these accounts.
const PHRASE = "test test test test test test test test test test test junk";
const roles = [
  "Ministry (admin)",
  "Demo City Hospital",
  "Demo Lakeside Hospital",
  "Demo Hill Clinic",
  "Demo Medical Store",
  "New donor 1",
  "New donor 2",
];

console.log(`\nThraCoin is at ${await coin.getAddress()}`);
console.log(`Blockchain is running at ${url} (chain ID 31337)\n`);
console.log("Test wallets. These keys are PUBLIC: never send real money to them.\n");
for (const [i, role] of roles.entries()) {
  const wallet = ethers.HDNodeWallet.fromPhrase(PHRASE, undefined, `m/44'/60'/0'/0/${i}`);
  if (wallet.address !== signers[i].address) throw new Error("Unexpected test accounts");
  console.log(`${role}\n  Address: ${wallet.address}\n  Key:     ${wallet.privateKey}`);
}
console.log("\nPress Ctrl+C to stop.");

await server.afterClosed();
