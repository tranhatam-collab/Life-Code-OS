import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import worker from "../src/index.js";
import { createStrictD1Database } from "../src/test-harness.mjs";

const CLIENT_ID = "life-code-staging-test";
const CLIENT_SECRET = "oidc secret:+%";
const AUTH_CODE = "code-123456";

function base64Url(input) {
  if (input instanceof ArrayBuffer) return Buffer.from(input).toString("base64url");
  if (input instanceof Uint8Array) return Buffer.from(input).toString("base64url");
  return Buffer.from(String(input), "utf8").toString("base64url");
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Base64Url(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return base64Url(digest);
}

async function generateOidcKeyPair(alg) {
  if (alg === "RS256") {
    return crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"]
    );
  }
  if (alg === "ES256") {
    return crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  }
  throw new Error(`unsupported test alg ${alg}`);
}

async function signJwt({ privateKey, claims, alg, kid }) {
  const header = { alg, typ: "JWT", kid };
  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign(
    alg === "RS256" ? { name: "RSASSA-PKCS1-v1_5" } : { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${base64Url(signature)}`;
}

async function readRequestBody(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body;
}

async function startOidcProvider(t, { alg = "RS256" } = {}) {
  const keyPair = await generateOidcKeyPair(alg);
  const keyId = `test-key-${crypto.randomUUID()}`;
  const publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  publicJwk.kid = keyId;
  publicJwk.use = "sig";
  publicJwk.alg = alg;

  const provider = {
    alg,
    keyId,
    issuer: null,
    authUrl: null,
    tokenUrl: null,
    jwksUrl: null,
    nonce: "missing-test-nonce",
    claimOverrides: {},
    signingPrivateKey: keyPair.privateKey,
    tokenRequests: [],
    jwksRequests: [],
  };

  const server = http.createServer((request, response) => {
    void (async () => {
      const requestUrl = new URL(request.url || "/", "http://127.0.0.1");
      if (request.method === "GET" && requestUrl.pathname === "/jwks") {
        provider.jwksRequests.push({ url: request.url });
        response.writeHead(200, { "content-type": "application/jwk-set+json" });
        response.end(JSON.stringify({ keys: [publicJwk] }));
        return;
      }
      if (request.method === "GET" && requestUrl.pathname === "/authorize") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ ok: true }));
        return;
      }
      if (request.method === "POST" && requestUrl.pathname === "/token") {
        const rawBody = await readRequestBody(request);
        const params = new URLSearchParams(rawBody);
        provider.tokenRequests.push({
          params,
          authorization: request.headers.authorization || null,
          contentType: request.headers["content-type"] || null,
        });
        const now = Math.floor(Date.now() / 1000);
        const claims = {
          iss: provider.issuer,
          aud: CLIENT_ID,
          sub: "iai-user-12345",
          nonce: provider.nonce,
          exp: now + 600,
          iat: now,
          name: "OIDC Test User",
          ...provider.claimOverrides,
        };
        const idToken = await signJwt({
          privateKey: provider.signingPrivateKey,
          claims,
          alg,
          kid: keyId,
        });
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            access_token: "oidc-test-access-token",
            token_type: "Bearer",
            expires_in: 300,
            id_token: idToken,
          })
        );
        return;
      }
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "not_found" }));
    })().catch(() => {
      if (!response.headersSent) response.writeHead(500, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "test_provider_error" }));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  provider.issuer = origin;
  provider.authUrl = `${origin}/authorize`;
  provider.tokenUrl = `${origin}/token`;
  provider.jwksUrl = `${origin}/jwks`;
  provider.close = async () => {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections?.();
    });
  };
  t.after(provider.close);
  return provider;
}

function createOidcFixture(provider) {
  const fixture = createStrictD1Database();
  Object.assign(fixture.env, {
    IDP_MODE: "oidc",
    ALLOW_MOCK_IDP: "0",
    OIDC_ISSUER: provider.issuer,
    OIDC_AUTH_URL: provider.authUrl,
    OIDC_TOKEN_URL: provider.tokenUrl,
    OIDC_JWKS_URL: provider.jwksUrl,
    OIDC_CLIENT_ID: CLIENT_ID,
    OIDC_CLIENT_SECRET: CLIENT_SECRET,
  });
  return fixture;
}

function countRows(sqlite, table) {
  return sqlite.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
}

async function beginOidcLogin(env, sqlite, provider) {
  const loginRes = await worker.fetch(
    new Request("https://api.local/api/v2/auth/login?redirect_uri=/app/home"),
    env
  );
  assert.equal(loginRes.status, 200);
  const login = await loginRes.json();
  assert.ok(login.state);
  assert.ok(login.nonce);

  const authorizationUrl = new URL(login.authorization_url);
  const expectedAuthorizationUrl = new URL(provider.authUrl);
  assert.equal(authorizationUrl.origin, expectedAuthorizationUrl.origin);
  assert.equal(authorizationUrl.pathname, expectedAuthorizationUrl.pathname);
  assert.equal(authorizationUrl.searchParams.get("response_type"), "code");
  assert.equal(authorizationUrl.searchParams.get("client_id"), CLIENT_ID);
  assert.equal(
    authorizationUrl.searchParams.get("redirect_uri"),
    "https://api.local/api/v2/auth/callback"
  );
  assert.equal(authorizationUrl.searchParams.get("state"), login.state);
  assert.equal(authorizationUrl.searchParams.get("nonce"), login.nonce);
  assert.equal(authorizationUrl.searchParams.get("code_challenge_method"), "S256");
  assert.ok(authorizationUrl.searchParams.get("code_challenge"));

  const loginState = sqlite
    .prepare("SELECT * FROM auth_login_states WHERE state = ?")
    .get(login.state);
  assert.ok(loginState.code_verifier);
  assert.equal(loginState.code_challenge, authorizationUrl.searchParams.get("code_challenge"));
  assert.equal(loginState.code_challenge, await sha256Base64Url(loginState.code_verifier));
  assert.equal(loginState.oidc_redirect_uri, "https://api.local/api/v2/auth/callback");
  assert.equal(loginState.redirect_uri, "/app/home");
  assert.ok(!JSON.stringify(login).includes(loginState.code_verifier), "PKCE verifier must never be exposed");

  provider.nonce = login.nonce;
  return { login, loginState };
}

async function callback(env, login) {
  return worker.fetch(
    new Request(`https://api.local/api/v2/auth/callback?state=${login.state}&code=${AUTH_CODE}`),
    env
  );
}

async function setupOidcLogin(t, options = {}) {
  const provider = await startOidcProvider(t, options);
  const fixture = createOidcFixture(provider);
  const { login, loginState } = await beginOidcLogin(fixture.env, fixture.sqlite, provider);
  return { provider, login, loginState, ...fixture };
}

async function assertCallbackRejectedWithoutSession(env, sqlite, login) {
  const sessionsBefore = countRows(sqlite, "user_sessions");
  const response = await callback(env, login);
  assert.equal(response.status, 401);
  assert.match(response.headers.get("content-type") || "", /application\/problem\+json/);
  assert.equal(countRows(sqlite, "user_sessions"), sessionsBefore);
  assert.equal(countRows(sqlite, "iai_federated_identities"), 0);
  return response;
}

test("OIDC incomplete endpoint configuration fails closed without creating login state", async () => {
  const { env, sqlite } = createStrictD1Database();
  Object.assign(env, {
    IDP_MODE: "oidc",
    ALLOW_MOCK_IDP: "0",
    OIDC_ISSUER: "https://issuer.example",
    OIDC_CLIENT_ID: CLIENT_ID,
    OIDC_CLIENT_SECRET: CLIENT_SECRET,
  });

  const response = await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env);
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.error, "idp_unavailable");
  assert.equal(countRows(sqlite, "auth_login_states"), 0);
});

test("OIDC RS256 valid full login flow issues digest-only session, consumes state, and links identity", async (t) => {
  const { provider, env, sqlite, login, loginState } = await setupOidcLogin(t);

  const response = await callback(env, login);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.verified, true);
  assert.equal(body.adapter, "oidc");
  assert.match(body.session_token, /^lc_s2_[a-f0-9]{64}$/);
  assert.ok(body.user_id);
  assert.ok(body.session_id);
  assert.ok(body.expires_at);

  assert.equal(countRows(sqlite, "user_sessions"), 1);
  const sessionRow = sqlite.prepare("SELECT * FROM user_sessions WHERE id = ?").get(body.session_id);
  assert.equal(sessionRow.user_id, body.user_id);
  assert.match(sessionRow.session_token, /^[a-f0-9]{64}$/);
  assert.notEqual(sessionRow.session_token, body.session_token);
  assert.equal(sessionRow.session_token, await sha256Hex(body.session_token));

  const consumedState = sqlite
    .prepare("SELECT consumed_at, code_verifier FROM auth_login_states WHERE state = ?")
    .get(login.state);
  assert.ok(consumedState.consumed_at);
  assert.equal(consumedState.code_verifier, null, "single-use PKCE verifier must be cleared after consumption");

  const identity = sqlite.prepare("SELECT * FROM iai_federated_identities LIMIT 1").get();
  assert.equal(identity.iai_account_id, "iai-user-12345");
  assert.equal(identity.local_user_id, body.user_id);
  assert.equal(identity.issuer, provider.issuer);
  assert.equal(identity.revoked_at, null);
  const profile = sqlite.prepare("SELECT * FROM user_profiles WHERE id = ?").get(body.user_id);
  assert.equal(profile.full_name, "OIDC Test User");

  assert.equal(provider.tokenRequests.length, 1);
  const tokenRequest = provider.tokenRequests[0];
  assert.equal(tokenRequest.params.get("grant_type"), "authorization_code");
  assert.equal(tokenRequest.params.get("code"), AUTH_CODE);
  assert.equal(tokenRequest.params.get("redirect_uri"), loginState.oidc_redirect_uri);
  assert.equal(tokenRequest.params.get("client_id"), CLIENT_ID);
  assert.equal(tokenRequest.params.get("code_verifier"), loginState.code_verifier);
  assert.match(tokenRequest.contentType || "", /application\/x-www-form-urlencoded/);
  // RFC 6749 Appendix B: form-encode username/password before Basic base64.
  const encodedClientSecret = "oidc+secret%3A%2B%25";
  const expectedBasic = Buffer.from(`${CLIENT_ID}:${encodedClientSecret}`, "utf8").toString("base64");
  assert.equal(tokenRequest.authorization, `Basic ${expectedBasic}`);
  assert.notEqual(tokenRequest.authorization, `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`, "utf8").toString("base64")}`);
  assert.equal(provider.jwksRequests.length, 1);

  const sessionsResponse = await worker.fetch(
    new Request("https://api.local/api/v2/auth/sessions", {
      headers: { Authorization: `Bearer ${body.session_token}` },
    }),
    env
  );
  assert.equal(sessionsResponse.status, 200);
});

test("OIDC repeat login reuses the federation mapping and cached JWKS", async (t) => {
  const { provider, env, sqlite, login } = await setupOidcLogin(t);

  const first = await callback(env, login);
  assert.equal(first.status, 200);
  const firstBody = await first.json();

  const secondLogin = await beginOidcLogin(env, sqlite, provider);
  const second = await callback(env, secondLogin.login);
  assert.equal(second.status, 200);
  const secondBody = await second.json();

  assert.equal(secondBody.user_id, firstBody.user_id);
  assert.notEqual(secondBody.session_id, firstBody.session_id);
  assert.equal(countRows(sqlite, "user_sessions"), 2);
  assert.equal(countRows(sqlite, "iai_federated_identities"), 1);
  assert.equal(provider.tokenRequests.length, 2);
  assert.equal(provider.jwksRequests.length, 1, "second verification must use the isolate JWKS cache");
});

test("OIDC wrong signature returns 401 and writes zero session rows", async (t) => {
  const { provider, env, sqlite, login } = await setupOidcLogin(t);
  const wrongKeyPair = await generateOidcKeyPair("RS256");
  provider.signingPrivateKey = wrongKeyPair.privateKey;

  await assertCallbackRejectedWithoutSession(env, sqlite, login);
});

test("OIDC expired token returns 401 and writes zero session rows", async (t) => {
  const { provider, env, sqlite, login } = await setupOidcLogin(t);
  const now = Math.floor(Date.now() / 1000);
  provider.claimOverrides = { iat: now - 7200, exp: now - 3600 };

  await assertCallbackRejectedWithoutSession(env, sqlite, login);
});

test("OIDC wrong audience returns 401 and writes zero session rows", async (t) => {
  const { provider, env, sqlite, login } = await setupOidcLogin(t);
  provider.claimOverrides = { aud: "not-the-life-code-client" };

  await assertCallbackRejectedWithoutSession(env, sqlite, login);
});

test("OIDC wrong issuer returns 401 and writes zero session rows", async (t) => {
  const { provider, env, sqlite, login } = await setupOidcLogin(t);
  provider.claimOverrides = { iss: `${provider.issuer}/forged` };

  await assertCallbackRejectedWithoutSession(env, sqlite, login);
});

test("OIDC replayed state fails the second time and leaves exactly one session", async (t) => {
  const { env, sqlite, login } = await setupOidcLogin(t);

  const first = await callback(env, login);
  assert.equal(first.status, 200);
  assert.equal(countRows(sqlite, "user_sessions"), 1);

  const replay = await callback(env, login);
  assert.equal(replay.status, 401);
  assert.equal(countRows(sqlite, "user_sessions"), 1);
  assert.equal(countRows(sqlite, "iai_federated_identities"), 1);
});

test("OIDC concurrent replay of one state has exactly one winner and one session", async (t) => {
  const { env, sqlite, login } = await setupOidcLogin(t);

  const [first, second] = await Promise.all([callback(env, login), callback(env, login)]);
  assert.deepEqual([first.status, second.status].sort(), [200, 401]);
  assert.equal(countRows(sqlite, "user_sessions"), 1);
  assert.equal(countRows(sqlite, "iai_federated_identities"), 1);
});

test("OIDC wrong nonce returns 401 and writes zero session rows", async (t) => {
  const { provider, env, sqlite, login } = await setupOidcLogin(t);
  provider.claimOverrides = { nonce: `wrong-${crypto.randomUUID()}` };

  await assertCallbackRejectedWithoutSession(env, sqlite, login);
});

test("OIDC future iat beyond clock skew returns 401 and writes zero session rows", async (t) => {
  const { provider, env, sqlite, login } = await setupOidcLogin(t);
  const now = Math.floor(Date.now() / 1000);
  provider.claimOverrides = { iat: now + 300, exp: now + 900 };

  await assertCallbackRejectedWithoutSession(env, sqlite, login);
});

test("OIDC ES256 valid login flow is verified with Web Crypto and issues a session", async (t) => {
  const { env, sqlite, login } = await setupOidcLogin(t, { alg: "ES256" });

  const response = await callback(env, login);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.session_token, /^lc_s2_[a-f0-9]{64}$/);
  assert.equal(countRows(sqlite, "user_sessions"), 1);
  assert.equal(countRows(sqlite, "iai_federated_identities"), 1);
});
