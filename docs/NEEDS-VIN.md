# Needs Vin

1. Merge the draft PR on GitHub (mark it ready for review; automerge then merges it once CI passes).
2. Cloudflare Pages: Workers & Pages > Create > Pages > Connect to Git > `circuit-and-cpu-sim`, production branch `main`, build command `npm run build`, output directory `dist`, environment variable `NODE_VERSION` = `24`. Save and Deploy.
3. Send the live URL to the builder so it can record the demo GIF and tick Done when.
