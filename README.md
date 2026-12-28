<img src="web/src/app/icon.png" alt="ThraCoin logo" width="88">

# ThraCoin

ThraCoin is a website that connects blood donors, hospitals, medical stores and a health ministry.
Hospitals keep track of their blood and ask matching donors for help. Donors earn ThraCoin (THRA)
for each confirmed donation and spend it on medical items. The coins run on a blockchain.

This is a prototype for testing. Do not enter real donor or patient details.

## What you need

- [Node.js](https://nodejs.org) 22.18 or newer (tested with 22.20)
- [Git](https://git-scm.com)
- A computer browser with the [MetaMask](https://metamask.io/download) extension

## Run it on your computer

This uses a test blockchain on your own computer. It is free and needs no keys or accounts.
You need two terminals, and both must stay open.

**1. Get the code**

```
git clone https://github.com/kai29060504/ThraCoin.git
cd ThraCoin
```

**2. Terminal 1: start the blockchain**

```
cd contracts
npm ci
npm run local
```

Wait for "Press Ctrl+C to stop". It prints a test wallet, with its private key, for each role.
Warnings about the word "error" are harmless.

**3. Terminal 2: start the website**

Open a second terminal in the `ThraCoin` folder.

```
cd web
npm ci
npm run dev
```

Open <http://localhost:3100>. The first page takes a few seconds. Demo hospitals, blood bags and a
store are added for you.

**4. Sign in**

1. In MetaMask, choose to import an account with a private key, and paste a key from terminal 1.
2. On the website, press **Connect wallet**. MetaMask asks to add or switch to the local network,
   then to sign once. The website opens the page for that role.

| Wallet from terminal 1 | What you can try |
| --- | --- |
| Ministry (admin) | Blood stock, shortage warnings, monthly charts, coins, store claims |
| Demo City, Lakeside or Hill hospital | Donations, visit times, lab results, finding blood, donor alerts |
| Demo Medical Store | Items, sales, refunds, claims with a PDF |
| New donor 1 or 2 | Press **Donate now** to register first |

> These private keys are public. Never send real money to these wallets.

## Try the whole journey

1. As **New donor 1**, register and choose Demo City Hospital. Book a visit under **Donate**.
2. As **Demo City Hospital**, record the donation. Use a made-up ID card number.
3. As the donor, press **Yes, I donated** to get 10 THRA.
4. As **Demo Medical Store**, add an item that costs 10 THRA or less. Sell it with the donor's
   six-digit shop code.
5. As the donor, press **Pay now**. As the store, press **Hand over**, then claim the money under
   **Get paid**.
6. As the ministry, open the claim's PDF under **Coins** and mark it as paid. You can also
   refuse it with a reason, and the store can then claim again.

To change role, press **Sign out**, choose another account in MetaMask and connect again.

## Start again with clean data

The local blockchain forgets everything when you stop it, but the website's database does not.
After restarting the blockchain, reset the database too, or old records will not match:

1. Stop the website with Ctrl+C.
2. Delete the folder `web/.data/db`.
3. Run `npm run dev` again.

Delete only `db`. If you also use Sepolia, its data is in `web/.data/sepolia`.

## Run the checks

GitHub runs these checks for every push and pull request. A red cross on the **Actions** tab or next to
a commit means that something broke; open it to see what. To find problems earlier, run them yourself
before you push:

```
cd contracts
npm test
npm run typecheck

cd ../web
npm test
npm run lint
npm run build
```

## Optional settings

Create a file called `web/.env.local` for these, and restart the website after changing it.

| Name | What it is for |
| --- | --- |
| `ANTHROPIC_API_KEY` | "Fill in with AI" for hospital alerts. Without it, staff fill in the form. |
| `BREVO_API_KEY`, `EMAIL_FROM` | Emailing alerts to donors. Without them, alerts show only on the donor page. |
| `SITE_URL` | The public address of the website. Used for the link in those emails, and for the picture when someone shares the website. |

Never commit `.env.local` or share it in a chat. Git already ignores it.

## Use the Sepolia test network

You do not need this to work on the website. The project already has a contract on Sepolia:
`0xD98A9e7D1FebE5B8e0642769d6C48Af0cbBC5c31`. It accepts donations and payments only from a website
that has the project owner's approval key, and each computer has its own database. So use the local
setup above, unless you want to deploy a contract of your own.

<details>
<summary>Deploy your own contract</summary>

You need a wallet with some free Sepolia ETH, and the address (RPC URL) of a Sepolia node, for
example `https://ethereum-sepolia-rpc.publicnode.com`.

1. Delete the folder `contracts/ignition/deployments/chain-11155111` on your computer. It records the
   existing contract. Do not commit this change.
2. In `web`, run `npm run setup:sepolia`. It makes your approval key.
3. In `contracts`, save your settings, then deploy. The wallet that deploys becomes the ministry.

   ```
   npx hardhat keystore set SEPOLIA_RPC_URL
   npx hardhat keystore set SEPOLIA_PRIVATE_KEY
   npm run deploy:sepolia
   ```

4. In `web`, run `npm run setup:sepolia` again. It connects the website and prints a fee wallet.
5. Send 0.2 Sepolia ETH to the fee wallet, then run `npm run dev`.
6. As the ministry, add your hospitals and stores, and give the hospitals coins.

The setup writes to `web/.env.local`. To go back to the local blockchain, rename that file and
restart the website. Keep it safe, because it holds your keys.

</details>

## Folders

| Folder | Contents |
| --- | --- |
| `contracts/contracts` | The smart contract. `ThraCoinV4.sol` is the one in use. |
| `.github/workflows` | The checks that GitHub runs |
| `contracts/test` | Contract tests |
| `contracts/scripts` | The local test blockchain |
| `web/src/app` | The pages and the actions people can take |
| `web/src/components` | Reusable parts of the pages |
| `web/src/lib` | The rules for blood, donors, stores, claims and sign-in, with their tests |

## Dzongkha

The button **རྫོང་ཁ** at the top changes everything on the public pages and the donor page to Dzongkha,
also buttons, messages and errors. Names, cities, items and messages that people typed stay as they
wrote them. Numbers show as ༠ to ༩. Hospital, store and ministry pages are only in English.

All the words are in one file, `web/src/lib/dz.ts`, with the English beside them. **A fluent speaker has
not checked them yet.** Until then, the website says so, and consent, health and emergency texts show
the English below the Dzongkha, except in the questions on the home page. If you add or change a text on these pages, change it in that file too:
a text that is not there shows in English.

## More

[web/README.md](web/README.md) has more about putting the website online, email alerts, ID cards and
moving to a new contract.

## Work together

1. Get the newest code: `git switch main`, then `git pull`.
2. Make a branch: `git switch -c my-change`.
3. Make your change and run the checks.
4. Commit it, then push: `git push -u origin my-change`.
5. Open a pull request on GitHub.

You must be a collaborator on the repository to push. Otherwise, fork it first.

## If something goes wrong

| Problem | What to do |
| --- | --- |
| "This page could not load" or "Could not reach the server" | Check that both terminals are still running. |
| Port 8545 or 3100 is already in use | Close the older terminal that runs the blockchain or website. |
| MetaMask does not open | Unlock it, then reload the page. |
| Your wallet opens the wrong page | Press **Sign out**, choose the right account in MetaMask and connect again. |
| A reward or payment fails after a restart | Follow "Start again with clean data" above. |
| Tests fail with an unknown file extension `.ts` | Update Node.js to 22.18 or newer. |
