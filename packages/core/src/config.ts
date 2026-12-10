import "dotenv/config";

// PEM keys pasted into env UIs (Railway etc.) commonly arrive wrapped in
// quotes, with \n as literal backslash-n, or with \r from Windows clipboards.
// OpenSSL 3 then fails with "DECODER routines::unsupported" at JWT-sign time.
// Normalize all of those instead of trusting the paste to be perfect.
function normalizePrivateKey(raw: string | undefined): string {
  let key = (raw || "").trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, "\n").replace(/\r/g, "").trim();
}

// Test deployments are deliberately fail-closed and never receive live credentials.
export const isTestEnvironment = process.env.GREENHAND_TEST === "1";
if (isTestEnvironment) {
  if (process.env.RAILWAY_PROJECT_ID !== "3810f4a6-731e-4691-bb7f-81c18b56c517" ||
      process.env.RAILWAY_ENVIRONMENT_NAME !== "test" ||
      new URL(process.env.DATABASE_URL || "invalid:").hostname !== "postgres.railway.internal" ||
      !process.env.TEST_ACCESS_PASSWORD || process.env.TEST_ACCESS_PASSWORD.length < 32 ||
      ["BOT_TOKEN", "GOOGLE_SHEET_ID", "GOOGLE_FOLDER_ID", "GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY"].some(key => !!process.env[key])) {
    throw new Error("Test isolation guard failed");
  }
}

export const config = {
  isTestEnvironment,
  sheetId: process.env.GOOGLE_SHEET_ID!,
  driveFolderId: process.env.GOOGLE_FOLDER_ID || "",
  google: {
    clientEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!,
    privateKey: normalizePrivateKey(process.env.GOOGLE_PRIVATE_KEY),
  },
  botToken: process.env.BOT_TOKEN!, // used to validate Telegram WebApp initData
  syncIntervalMs: Number(process.env.SYNC_INTERVAL_MS || 45_000),
  // The mini-app's own public HTTPS URL (miniapp-server serves the built
  // frontend itself, so this is that service's address) -- used to build the
  // "open this report" button on admin approval notifications. Notifications
  // still send without a button if this isn't set.
  publicUrl: (process.env.PUBLIC_APP_URL || "").replace(/\/+$/, ""),
};

["sheetId"].forEach((k) => {
  // @ts-ignore
  if (!isTestEnvironment && !config[k]) throw new Error(`Missing env: ${k}`);
});
