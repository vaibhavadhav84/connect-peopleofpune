import { generateKeyPairSync, randomInt, randomUUID, sign } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";

// Supabase Auth protocol fixture for local testing. All codes stay in memory.
export async function startLocalAuth(browserOrigin) {
  function signingKey() {
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const jwk = { ...publicKey.export({ format: "jwk" }), kid: randomUUID(), alg: "ES256", use: "sig" };
    return { jwk, privateKey };
  }
  let key = signingKey();
  const publishableKey = `sb_publishable_${randomUUID()}`;
  const accounts = new Map();
  const codes = new Map();
  const tokens = new Map();
  const refreshTokens = new Map();
  const factors=new Map();
  let refreshed = 0;
  let origin;

  function user(email) {
    if (!accounts.has(email)) {
      accounts.set(email, {
        id: randomUUID(), email, email_confirmed_at: new Date().toISOString(),
        aud: "authenticated", role: "authenticated", is_anonymous: false,
        app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {},
      });
    }
    return accounts.get(email);
  }

  function issue(account, overrides = {}, ttl = 3600) {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: "ES256", kid: key.jwk.kid, typ: "JWT" };
    const claims = {
      iss: `${origin}/auth/v1`, sub: account.id, aud: account.aud, role: account.role,
      iat: now, exp: now + ttl, email: account.email, jti: randomUUID(), ...overrides,
    };
    const payload = [header, claims].map((v) => Buffer.from(JSON.stringify(v)).toString("base64url")).join(".");
    const signature = sign("sha256", Buffer.from(payload), { key: key.privateKey, dsaEncoding: "ieee-p1363" });
    const token = `${payload}.${signature.toString("base64url")}`;
    tokens.set(token, account);
    return token;
  }

  function session(account, ttl, claims={}) {
    const refreshToken = randomUUID();
    refreshTokens.set(refreshToken, account);
    return {
      access_token: issue(account, claims, ttl), refresh_token: refreshToken, token_type: "bearer",
      expires_in: ttl, expires_at: Math.floor(Date.now() / 1000) + ttl, user: account,
    };
  }

  const server = createServer(async (req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    res.setHeader("Access-Control-Allow-Origin", browserOrigin);
    res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] ?? "authorization,apikey,content-type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    const send = (code, value) => {
      res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(value === undefined ? undefined : JSON.stringify(value));
    };
    if (req.method === "OPTIONS") return send(204);
    if (path === "/auth/v1/.well-known/jwks.json") return send(200, { keys: [key.jwk] });
    if (req.headers.apikey !== publishableKey) return send(401, { message: "Unknown publishable key" });
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const bearer = req.headers.authorization?.replace(/^Bearer /i, "");
    const factorRequest=/^\/auth\/v1\/factors\/([^/]+)\/(challenge|verify)$/.exec(path);
    if(factorRequest){
      const account=tokens.get(bearer),factor=factors.get(account?.id);
      if(!factor || factor.id!==factorRequest[1])return send(403,{message:"Unknown fixture factor"});
      if(factorRequest[2]==="challenge"){
        factor.challenge=randomUUID();
        return send(200,{id:factor.challenge,type:"totp",expires_at:Math.floor(Date.now()/1000)+60});
      }
      if(!factor.challenge || factor.challenge!==body.challenge_id || body.code!==factor.code)return send(403,{message:"Invalid fixture challenge"});
      factor.challenge=null;
      return send(200,session(account,3600,{aal:"aal2"}));
    }
    switch (path) {
      case "/auth/v1/otp":
        if (!body.email?.endsWith("@example.test")) return send(400, { message: "Synthetic email required" });
        codes.set(body.email, String(randomInt(100000, 1000000)));
        return send(200, {});
      case "/auth/v1/verify":
        if (body.type !== "email" || !codes.has(body.email) || body.token !== codes.get(body.email)) {
          return send(403, { code: "otp_expired", message: "Invalid or expired verification code" });
        }
        codes.delete(body.email);
        // A short-lived first session makes the SDK exercise its actual refresh flow.
        return send(200, session(user(body.email), 45));
      case "/auth/v1/token": {
        const account = refreshTokens.get(body.refresh_token);
        if (!account) return send(400, { message: "Unknown refresh token" });
        refreshTokens.delete(body.refresh_token);
        refreshed++;
        return send(200, session(account, 3600));
      }
      case "/auth/v1/user":
        return tokens.has(bearer) ? send(200, tokens.get(bearer)) : send(401, { message: "Unknown session" });
      case "/auth/v1/logout": {
        const account = tokens.get(bearer);
        if (!account) return send(401, { message: "Unknown session" });
        for (const [key, owner] of refreshTokens) if (owner === account) refreshTokens.delete(key);
        return send(204);
      }
      default:
        return send(404, { message: "Unknown fixture operation" });
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin, publishableKey, user, issue,
    rotateKey: () => { key = signingKey(); },
    enrollFixtureFactor(email){
      const account=user(email),id=randomUUID(),code=String(randomInt(100000,1000000));
      account.factors=[{id,factor_type:"totp",status:"verified"}];
      factors.set(account.id,{id,code});return code;
    },
    codeFor: (email) => codes.get(email),
    refreshCount: () => refreshed,
    close: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }),
  };
}
