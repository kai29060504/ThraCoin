This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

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
