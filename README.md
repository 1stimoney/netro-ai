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

## Seed the development investment catalogue

The administrator investment workspace includes an idempotent sample seeder for the six development-only technology themes: NVIDIA GPU compute, Anthropic, OpenAI, Google Gemini, Intel and AMD Ryzen/EPYC.

1. Start the app and its connected Convex development deployment.
2. Sign in with an authorized administrator account.
3. Open `/admin/investments` and select **Seed sample investments**.
4. Edit each seeded draft to set its minimum and maximum, simulated return percentage, and return frequency (daily, weekly or monthly). Set the status to **Active** only when that test offering is ready to appear in the investor catalogue.

The seeder creates drafts with a zero return rate and does not overwrite existing records. Running it again skips products that already exist, preserving any administrator changes. Investor positions and returns use the `USD_TEST` sandbox ledger; no real assets are purchased. Investors still need approved KYC and sufficient available sandbox balance to open a position.

The scheduled return worker checks for due periods every 15 minutes. A return is not credited immediately on purchase: the selected daily, weekly or monthly period must first elapse.

## Production preparation

Production work is isolated on the `production-readiness` branch. Review [the production readiness guide](docs/production-readiness.md) and the sanitized [production environment reference](.env.production.example) before configuring hosting secrets.

**The template is not a go-live switch.** The current code still contains development-only authentication and sandbox-only financial ledgers. Do not enable live payments or accept customer funds until the release gates in the guide have passed.
