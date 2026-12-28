// Makes the app's keys, and connects the app to the newest ThraCoin contract on Sepolia.
// Run it before and after `npm run deploy:sepolia` in contracts/. It is safe to run again.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Contract, formatEther, JsonRpcProvider, Wallet } from "ethers";

const ENV = new URL("../.env.local", import.meta.url);
const DEPLOYED = new URL(
  "../../contracts/ignition/deployments/chain-11155111/deployed_addresses.json",
  import.meta.url,
);

const PARAMETERS = new URL("../../contracts/ignition/parameters.json", import.meta.url);
const address =
  existsSync(DEPLOYED) &&
  JSON.parse(readFileSync(DEPLOYED, "utf8"))["ThraCoinModule#ThraCoinV4"];

const lines = existsSync(ENV) ? readFileSync(ENV, "utf8").split(/\r?\n/) : [];
const read = (name) =>
  lines.find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1).trim();
function set(name, value) {
  const at = lines.findIndex((line) => line.startsWith(`${name}=`));
  if (at >= 0) lines[at] = `${name}=${value}`;
  else lines.push(`${name}=${value}`);
}

const save = () => writeFileSync(ENV, `${lines.filter((line) => line.trim()).join("\n")}\n`);

// Approves donations and payments after the app's checks. The contract stores its address.
if (!read("APPROVER_PRIVATE_KEY")) set("APPROVER_PRIVATE_KEY", Wallet.createRandom().privateKey);
const approver = new Wallet(read("APPROVER_PRIVATE_KEY")).address;
if (!address) {
  save();
  const parameters = { ThraCoinModule: { approver } };
  writeFileSync(PARAMETERS, `${JSON.stringify(parameters, null, 2)}\n`);
  console.log(`\nThe app's approver address: ${approver}`);
  console.log("\nThe new contract is not on Sepolia yet. In the contracts folder, run:");
  console.log("  npm run deploy:sepolia");
  console.log("Then run this again.\n");
  process.exit(0);
}

set("NEXT_PUBLIC_CHAIN_ID", "11155111");
set("NEXT_PUBLIC_THRACOIN_ADDRESS", address);
if (!read("RPC_URL")) set("RPC_URL", "https://ethereum-sepolia-rpc.publicnode.com");
if (!read("THRACOIN_DATA_DIR")) set("THRACOIN_DATA_DIR", ".data/sepolia");
// Made here and kept only in .env.local. It pays network fees and has no other rights.
if (!read("RELAYER_PRIVATE_KEY")) set("RELAYER_PRIVATE_KEY", Wallet.createRandom().privateKey);
// Protects donors' ID card numbers. If it is lost or changed, no stored ID can be recognised again.
if (!read("DONOR_ID_KEY")) set("DONOR_ID_KEY", randomBytes(32).toString("hex"));
save();

const fees = new Wallet(read("RELAYER_PRIVATE_KEY")).address;
console.log(`\nThe app now uses the contract ${address}`);
console.log(`\nFee wallet: ${fees}`);
const provider = new JsonRpcProvider(read("RPC_URL"), 11155111, { staticNetwork: true });
try {
  const coin = new Contract(address, ["function approver() view returns (address)"], provider);
  if ((await coin.approver()) !== approver) {
    console.log("\nWARNING: the contract expects another approver, so donations and payments will fail.");
    console.log(`The ministry must call setApprover(${approver}) on the contract.`);
  }
} catch {
  console.log("Could not check the approver.");
}
try {
  const balance = await provider.getBalance(fees);
  console.log(`Balance:    ${formatEther(balance)} SepoliaETH`);
  if (balance < 10n ** 16n) console.log("\nSend 0.2 SepoliaETH to the fee wallet from MetaMask.");
} catch {
  console.log("Could not check its balance. Send it 0.2 SepoliaETH from MetaMask if it is empty.");
}
console.log("\nThen restart the app with: npm run dev\n");
provider.destroy();
