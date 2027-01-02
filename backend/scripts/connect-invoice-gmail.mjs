import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const [credentialsPath, projectRef, expectedEmail] = process.argv.slice(2);
if (!credentialsPath || !/^[a-z0-9]{20}$/.test(projectRef ?? "") ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(expectedEmail ?? "")) {
  console.error("Usage: node scripts/connect-invoice-gmail.mjs /path/to/desktop-client.json PROJECT_REF sender@gmail.com");
  process.exit(1);
}

async function authorize(client) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  let finish;
  const codePromise = new Promise((resolve, reject) => { finish = { resolve, reject }; });
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/" || url.searchParams.get("state") !== state) {
      response.writeHead(400).end("Invalid authorization response.");
      return;
    }
    const code = url.searchParams.get("code");
    response.writeHead(200, { "Content-Type": "text/plain" })
      .end(code ? "Authorization received. Return to the terminal." : "Authorization was declined. Return to the terminal.");
    if (code) finish.resolve(code);
    else finish.reject(new Error("Google authorization was declined."));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const redirect = `http://127.0.0.1:${server.address().port}/`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.search = new URLSearchParams({
    client_id: client.client_id, redirect_uri: redirect, response_type: "code",
    scope: "openid email https://www.googleapis.com/auth/gmail.send",
    access_type: "offline", prompt: "consent select_account",
    login_hint: expectedEmail, state, code_challenge: challenge, code_challenge_method: "S256",
  }).toString();
  console.log("Open this URL in your browser and authorize the invoice sender account.\n");
  console.log(authUrl.toString());
  const timer = setTimeout(() => finish.reject(new Error("Authorization timed out.")), 300_000);
  try {
    const code = await codePromise;
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        code, client_id: client.client_id, client_secret: client.client_secret,
        redirect_uri: redirect, grant_type: "authorization_code", code_verifier: verifier,
      }),
    });
    const token = await response.json();
    if (!response.ok || !token.access_token || !token.refresh_token) {
      throw new Error("Google did not return an offline token. Check the OAuth client and retry consent.");
    }
    if (!token.scope?.split(" ").includes("https://www.googleapis.com/auth/gmail.send")) {
      throw new Error("Gmail sending permission was not granted. Retry and grant that permission.");
    }
    const identityResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const identity = await identityResponse.json();
    if (!identityResponse.ok || !identity.email_verified ||
        identity.email?.toLowerCase() !== expectedEmail.toLowerCase()) {
      throw new Error("The authorized Google account does not match the requested sender.");
    }
    return token.refresh_token;
  } finally {
    clearTimeout(timer);
    server.close();
  }
}

let directory;
try {
  const client = JSON.parse(await readFile(credentialsPath, "utf8")).installed;
  if (!client?.client_id || !client?.client_secret) {
    throw new Error("Use a Google OAuth Desktop app client JSON file.");
  }
  const refreshToken = await authorize(client);
  directory = await mkdtemp(join(tmpdir(), "invoice-gmail-"));
  const secretFile = join(directory, "secrets.env");
  const values = {
    INVOICE_EMAIL_FROM: expectedEmail, GMAIL_CLIENT_ID: client.client_id,
    GMAIL_CLIENT_SECRET: client.client_secret, GMAIL_REFRESH_TOKEN: refreshToken,
  };
  await writeFile(secretFile, Object.entries(values).map(([key, value]) =>
    `${key}=${JSON.stringify(value)}`).join("\n") + "\n", { mode: 0o600 });
  const result = spawnSync("supabase", ["secrets", "set", "--env-file", secretFile, "--project-ref", projectRef], {
    encoding: "utf8", stdio: "pipe",
  });
  if (result.status !== 0) {
    throw new Error("Could not set Supabase secrets. Check your Supabase CLI login and project access, then retry.");
  }
  console.log("Gmail authorization saved to the target Supabase project.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Gmail setup failed.");
  process.exitCode = 1;
} finally {
  if (directory) await rm(directory, { recursive: true, force: true });
}
