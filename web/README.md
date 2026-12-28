# ThraCoin website

[The main README](../README.md) explains how to set up and start the project.

## Put the website online

The website runs on [Vercel](https://vercel.com), and its private data is in a
[Neon](https://neon.com) Postgres database. On your own computer nothing changes: without
`DATABASE_URL`, the data stays in files there. The online database starts empty.

1. On Neon, create a project in the region **AWS Asia Pacific (Singapore)**, close to where Vercel runs
   this website. Copy its connection string with **Connection pooling** on.
2. On Vercel, import the GitHub repository. Set **Root Directory** to `web`.
3. Add the environment variables below, for **Production** only. Then deploy.
4. Copy the address of the website into `SITE_URL` and deploy again.
5. Open the website with the ministry's wallet and add the hospitals and stores.

| Variable | Value |
|---|---|
| `DATABASE_URL` | The connection string from Neon |
| `NEXT_PUBLIC_CHAIN_ID`, `NEXT_PUBLIC_THRACOIN_ADDRESS`, `RPC_URL` | The same as in `.env.local` |
| `RELAYER_PRIVATE_KEY`, `APPROVER_PRIVATE_KEY`, `DONOR_ID_KEY` | The same as in `.env.local`. Mark them as sensitive |
| `BREVO_API_KEY`, `EMAIL_FROM` | Only for email alerts |
| `SITE_URL` | The website's address, such as `https://your-project.vercel.app` |

Never put these values in the code, a message or a screenshot. The tables are created by themselves.
Every push to `main` puts the new version online.

## Email alerts to donors

Alerts always appear on the donor page. To also email donors who asked for it:

1. Create a [Brevo](https://www.brevo.com) account, add your address under Senders and confirm it.
2. Create an API key there.
3. Add these lines to `.env.local`, which must never be committed, and restart the app:

```
BREVO_API_KEY=your-key
EMAIL_FROM=the-address-you-confirmed
SITE_URL=https://your-public-site
```

`SITE_URL` adds a link to the donor page. Leave it out while the app runs only on your computer.

## Donor ID cards

Hospitals enter each donor's ID card number, so that one person cannot donate with two wallets.
Only a code made with `DONOR_ID_KEY` is stored. `npm run setup:sepolia` creates that key in
`.env.local` once. Keep a private backup: without it, no stored ID can be recognised again.

## Moving to a new contract on Sepolia

Donors confirm each donation before they get coins, and the app approves every donation and
payment with `APPROVER_PRIVATE_KEY`. The contract must know the public address of that key, so run
the setup before and after deploying:

1. In `web/`: `npm run setup:sepolia`. It makes the key and prepares the deployment.
2. In `contracts/`: `npm run deploy:sepolia`. The wallet that deploys becomes the ministry.
3. In `web/`: `npm run setup:sepolia` again. It connects the app to the new contract.
4. Restart the app. On the ministry page, register the hospitals and stores again and give the
   hospitals coins.

A new contract starts empty: coins and donations on the old one do not move. Keep
`APPROVER_PRIVATE_KEY` private. If it leaks, the ministry must replace it with `setApprover`.
