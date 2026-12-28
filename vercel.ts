// Only the API project has a database. Never schedule recovery on the public site.
const database = Boolean(process.env.HPOS_DATABASE_URL?.trim());
const secret = Boolean(process.env.CRON_SECRET?.trim());
if (process.env.VERCEL_ENV === "production" && database !== secret) {
  throw new Error("Configure both HPOS_DATABASE_URL and CRON_SECRET for the HP-OS API.");
}

export const config = {
  framework: "nextjs",
  crons: database && secret ? [{ path: "/api/cron/process", schedule: "* * * * *" }] : [],
};
