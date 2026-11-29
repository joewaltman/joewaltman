import { defineRailway, github, preserve, project, service } from "railway/iac";

// This repository manages only its own resources in the environment. Postgres was created
// separately and is not managed here, so this file never touches it.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "joewaltman";

// There is one environment, production. Apply with `railway config plan` then
// `railway config apply`. Nothing here runs on push.
export default defineRailway(() => {
  const source = github("joewaltman/joewaltman", { branch: "main" });
  const databaseUrl = "${{Postgres-XFjk.DATABASE_URL}}";

  // The website: homepage, tools and admin. Migrations run before the server starts, so a
  // failed migration never takes traffic.
  // Every variable a service uses must be listed: one left out is deleted on the next apply.
  // preserve() keeps whatever value is set in Railway, so secrets never live in this file.
  const joewaltman = service("joewaltman", {
    source,
    build: "pnpm --filter web build",
    start: "pnpm --filter @jw/db migrate && pnpm --filter web start",
    healthcheck: "/",
    // Sleeps when nobody visits (November 29, 2026: the tools get little traffic). The first
    // visit after that waits a few seconds while the site, and Postgres behind it, wake up.
    deploy: { sleepApplication: true },
    env: {
      DATABASE_URL: databaseUrl,
      PORT: "8080",
      // Outbound telemetry would keep the service from sleeping.
      NEXT_TELEMETRY_DISABLED: "1",
      SITE_URL: preserve(),
      ADMIN_EMAIL: preserve(),
      SESSION_SECRET: preserve(),
      EMAIL_MODE: preserve(),
      EMAIL_FROM: preserve(),
      EMAIL_REPLY_TO: preserve(),
      RESEND_API_KEY: preserve(),
      MAIL_POSTAL_ADDRESS: preserve(),
      BOOKING_URL: preserve(),
      // Read by the pipeline service when it runs; kept so the value survives.
      ANTHROPIC_API_KEY: preserve(),
      TARIFF_BROKER_SLUG: preserve(),
      COURTLISTENER_API_TOKEN: preserve(),
    },
  });

  // The pipeline cron service and its archive bucket were removed on November 29, 2026, to cut
  // cost while nobody used the tools. To bring them back, restore them from commit b7061ab,
  // then set the ARCHIVE_S3_* variables again in Railway.

  return project("proactive-respect", {
    resources: [joewaltman],
  });
});
