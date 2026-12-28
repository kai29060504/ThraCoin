// Connects the app to the newest ThraCoin contract on Sepolia, and gives the app a fee wallet.
// Run it after `npm run deploy:sepolia` in contracts/. It is safe to run again.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { formatEther, JsonRpcProvider, Wallet } from "ethers";

const ENV = new URL("../.env.local", import.meta.url);
const DEPLOYED = new URL(
  "../../contracts/ignition/deployments/chain-11155111/deployed_addresses.json",
  import.meta.url,
);

const address =
  existsSync(DEPLOYED) &&
  JSON.parse(readFileSync(DEPLOYED, "utf8"))["ThraCoinModule#ThraCoinV2"];
if (!address) {
  console.error("The new contract is not on Sepolia yet. In the contracts folder, run:");
  console.error("  npm run deploy:sepolia");
  process.exit(1);
}

const lines = existsSync(ENV) ? readFileSync(ENV, "utf8").split(/\r?\n/) : [];
const read = (name) =>
  lines.find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1).trim();
function set(name, value) {
  const at = lines.findIndex((line) => line.startsWith(`${name}=`));
  if (at >= 0) lines[at] = `${name}=${value}`;
  else lines.push(`${name}=${value}`);
}

set("NEXT_PUBLIC_CHAIN_ID", "11155111");
set("NEXT_PUBLIC_THRACOIN_ADDRESS", address);
if (!read("RPC_URL")) set("RPC_URL", "https://ethereum-sepolia-rpc.publicnode.com");
if (!read("THRACOIN_DATA_DIR")) set("THRACOIN_DATA_DIR", ".data/sepolia");
// Made here and kept only in .env.local. It pays network fees and has no other rights.
if (!read("RELAYER_PRIVATE_KEY")) set("RELAYER_PRIVATE_KEY", Wallet.createRandom().privateKey);
// Protects donors' ID card numbers. If it is lost or changed, no stored ID can be recognised again.
if (!read("DONOR_ID_KEY")) set("DONOR_ID_KEY", randomBytes(32).toString("hex"));
writeFileSync(ENV, `${lines.filter((line) => line.trim()).join("\n")}\n`);

const fees = new Wallet(read("RELAYER_PRIVATE_KEY")).address;
console.log(`\nThe app now uses the contract ${address}`);
console.log(`\nFee wallet: ${fees}`);
const provider = new JsonRpcProvider(read("RPC_URL"), 11155111, { staticNetwork: true });
try {
  const balance = await provider.getBalance(fees);
  console.log(`Balance:    ${formatEther(balance)} SepoliaETH`);
  if (balance < 10n ** 16n) console.log("\nSend 0.2 SepoliaETH to the fee wallet from MetaMask.");
} catch {
  console.log("Could not check its balance. Send it 0.2 SepoliaETH from MetaMask if it is empty.");
}
console.log("\nThen restart the app with: npm run dev\n");
provider.destroy();
