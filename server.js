// New Year wishes server. No packages needed, Node 18 or newer.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

// read .env (works on any Node 18+); settings from the host take priority
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}
const { ADMIN_USERNAME, ADMIN_PASSWORD, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
const PORT = process.env.PORT || 3000;
const FILE = path.join(__dirname, "wishes.json");

if (!ADMIN_USERNAME || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
  console.error("Set ADMIN_USERNAME and ADMIN_PASSWORD (at least 8 characters) in .env first.");
  process.exit(1);
}

// ---------- storage: Supabase if set, otherwise a local file ----------
async function supabase(query, options = {}) {
  const headers = { apikey: SUPABASE_SECRET_KEY, "Content-Type": "application/json", ...options.headers };
  if (SUPABASE_SECRET_KEY.startsWith("eyJ")) headers.Authorization = "Bearer " + SUPABASE_SECRET_KEY;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/wishes${query}`, { ...options, headers });
  if (!res.ok) throw new Error("Supabase " + res.status + " " + (await res.text()));
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const readFile = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : []);
const writeFile = list => fs.writeFileSync(FILE, JSON.stringify(list, null, 2));

const db = SUPABASE_URL && SUPABASE_SECRET_KEY
  ? {
      list: () => supabase("?select=id,message,visible&order=id.desc&limit=1000"),
      visible: () => supabase("?select=id,message&visible=is.true&order=id.desc&limit=100"),
      add: async message => (await supabase("?select=id", {
        method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ message }),
      }))[0].id,
      setVisible: (id, visible) => supabase("?id=eq." + id, { method: "PATCH", body: JSON.stringify({ visible }) }),
      remove: id => supabase("?id=eq." + id, { method: "DELETE" }),
    }
  : {
      list: async () => readFile().reverse(),
      visible: async () => readFile().reverse().filter(w => w.visible).slice(0, 100).map(({ id, message }) => ({ id, message })),
      add: async message => {
        const list = readFile();
        const id = (list.at(-1)?.id || 0) + 1;
        list.push({ id, message, visible: false }); // hidden until the admin shows it
        writeFile(list);
        return id;
      },
      setVisible: async (id, visible) => writeFile(readFile().map(w => (w.id === id ? { ...w, visible } : w))),
      remove: async id => writeFile(readFile().filter(w => w.id !== id)),
    };

// ---------- helpers ----------
const hash = text => crypto.createHash("sha256").update(text).digest();

const same = (x, y) => crypto.timingSafeEqual(hash(x), hash(y));

// logged-in sessions live on the server, so a visitor cannot fake one
const sessions = new Map(); // token -> expiry time
const SESSION_HOURS = 8;
const token = req => (req.headers.cookie || "").match(/(?:^|; )session=([a-f0-9]{64})/)?.[1];
const isAdmin = req => (sessions.get(token(req)) || 0) > Date.now();

function setSession(req, res, value, seconds) {
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seconds}${secure}`);
}

// spam and password-guessing limit, kept in memory
const hits = new Map();
function tooMany(key, max) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}
const ip = req => (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

const failures = key => (hits.get(key) || []).filter(t => Date.now() - t < 10 * 60 * 1000).length;

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", c => {
      size += c.length;
      if (size > 5000) return reject(new Error("too big"));
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const files = {
  "/": ["public/index.html", "text/html; charset=utf-8"],
  "/style.css": ["public/style.css", "text/css; charset=utf-8"],
  "/background.js": ["public/background.js", "text/javascript; charset=utf-8"],
  "/logo.jpg": ["public/logo.jpg", "image/jpeg"],
};

// ---------- routes ----------
http.createServer(async (req, res) => {
  try {
    const url = req.url.split("?")[0];

    if (req.method === "GET" && files[url]) {
      const [file, type] = files[url];
      return send(res, 200, fs.readFileSync(path.join(__dirname, file)), type);
    }

    if (req.method === "POST" && url === "/api/wishes") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) return send(res, 415, { error: "JSON only" });
      // generous, because many students can share one campus Wi-Fi address
      if (tooMany("post " + ip(req), 60)) return send(res, 429, { error: "Please wait a few minutes" });
      let message;
      try { message = JSON.parse(await readBody(req)).message; } catch { return send(res, 400, { error: "Bad request" }); }
      if (typeof message !== "string" || !message.trim() || [...message.trim()].length > 300)
        return send(res, 400, { error: "Write 1 to 300 characters" });
      return send(res, 201, { id: await db.add(message.trim()) });
    }

    // students only ever get the wishes the admin has made visible
    if (req.method === "GET" && url === "/api/public") return send(res, 200, await db.visible());

    const page = name => send(res, 200, fs.readFileSync(path.join(__dirname, name)), "text/html; charset=utf-8");
    const redirect = to => { res.writeHead(302, { Location: to }); res.end(); };

    if (req.method === "GET" && url === "/login") return isAdmin(req) ? redirect("/admin") : page("login.html");

    if (req.method === "POST" && url === "/api/login") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) return send(res, 415, { error: "JSON only" });
      const who = "login " + ip(req);
      if (failures(who) >= 10 || failures("login all") >= 100) return send(res, 429, { error: "Too many tries. Wait 10 minutes." });
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "Bad request" }); }
      const userOk = same(String(body?.username), ADMIN_USERNAME);
      const passwordOk = same(String(body?.password), ADMIN_PASSWORD);
      if (!userOk || !passwordOk) {
        tooMany(who, 10);
        tooMany("login all", 100);
        return send(res, 401, { error: "Wrong username or password" });
      }
      const value = crypto.randomBytes(32).toString("hex");
      sessions.set(value, Date.now() + SESSION_HOURS * 3600 * 1000);
      setSession(req, res, value, SESSION_HOURS * 3600);
      return send(res, 200, { ok: true });
    }

    if (req.method === "POST" && url === "/api/logout") {
      sessions.delete(token(req));
      setSession(req, res, "", 0);
      return send(res, 200, { ok: true });
    }

    // everything below is for the admin only
    const id = url.match(/^\/api\/wishes\/(\d+)$/)?.[1];
    const adminRoute = (req.method === "GET" && (url === "/admin" || url === "/api/wishes")) || ((req.method === "DELETE" || req.method === "PATCH") && id);
    if (!adminRoute) return send(res, 404, { error: "Not found" });

    if (!isAdmin(req)) return url === "/admin" ? redirect("/login") : send(res, 401, { error: "Admin only" });
    if (url === "/admin") return page("admin.html");
    if (req.method === "GET") return send(res, 200, await db.list());
    if (req.method === "PATCH") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) return send(res, 415, { error: "JSON only" });
      let visible;
      try { visible = JSON.parse(await readBody(req)).visible; } catch { return send(res, 400, { error: "Bad request" }); }
      if (typeof visible !== "boolean") return send(res, 400, { error: "Bad request" });
      await db.setVisible(Number(id), visible);
      return send(res, 200, { ok: true });
    }
    await db.remove(Number(id));
    return send(res, 200, { ok: true });
  } catch (err) {
    console.error(err.message);
    if (!res.headersSent) send(res, 500, { error: "Server error" });
  }
}).listen(PORT, () => console.log(`Open http://localhost:${PORT}  (admin: /admin)`));
