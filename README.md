# SWE-Ark

Interactive development graphs, research overview and task suite audit.

Use Node.js 24 and run `npm ci`, then `npm run build:atlas` and `npm run check` to check the build locally. The application serves the browser bundle from `dist-atlas/`. The Worker reads versioned objects through the `ATLAS` binding to a dedicated R2 bucket. It provides read-only public access to atlas data under `/atlas/`, including PR text and dependency evidence. Keep unpublished data out of this bucket.

For Workers Builds, select the main branch and the repository root. Set the build command to `npm run build:atlas` and the deploy command to `npx wrangler deploy`. The Worker name must match `wrangler.jsonc`. The data URL defaults to the same origin. Upload verified snapshot objects to R2 before switching `latest.json`. No R2 keys are required in this repository or in the build environment.
