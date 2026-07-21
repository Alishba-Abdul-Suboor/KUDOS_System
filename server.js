/**
 * server.js
 *
 * Kudos System backend.
 *
 * Built with Node's built-in http module only (no Express, no external
 * dependencies) so the project runs with `node server.js` and nothing
 * else needs to be installed.
 *
 * Auth note: for this exercise, "authentication" is simplified to an
 * `x-user-id` request header identifying the current user (their role
 * is looked up server-side from the Users table). This is intentionally
 * simple to keep the project dependency-free -- see SPECIFICATION.md
 * "Security considerations" for what a production version would need
 * (real sessions/JWT, password hashing, etc.).
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const db = require("./db");

const PORT = process.env.PORT || 3000;
const MAX_MESSAGE_LENGTH = 500;

function sendJSON(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function getCurrentUser(req) {
  const userId = req.headers["x-user-id"];
  if (!userId) return null;
  return db.getUserById(userId);
}

function serveStatic(req, res) {
  let filePath = req.url === "/" ? "/index.html" : req.url;
  filePath = path.join(__dirname, "public", filePath);

  const ext = path.extname(filePath);
  const contentTypes = {
    ".html": "text/html",
    ".js": "application/javascript",
    ".css": "text/css",
  };

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": contentTypes[ext] || "text/plain" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  try {
    // ---- GET /api/users ----
    if (pathname === "/api/users" && req.method === "GET") {
      return sendJSON(res, 200, db.getUsers());
    }

    // ---- POST /api/kudos ----
    if (pathname === "/api/kudos" && req.method === "POST") {
      const currentUser = getCurrentUser(req);
      if (!currentUser) {
        return sendJSON(res, 401, { error: "Missing or invalid x-user-id header" });
      }

      const body = await readBody(req);
      const { recipient_id, message } = body;

      if (!recipient_id) {
        return sendJSON(res, 400, { error: "recipient_id is required" });
      }
      if (!message || !message.trim()) {
        return sendJSON(res, 400, { error: "message is required" });
      }
      if (message.length > MAX_MESSAGE_LENGTH) {
        return sendJSON(res, 400, {
          error: `message must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
        });
      }
      if (recipient_id === currentUser.id) {
        return sendJSON(res, 400, { error: "You cannot give kudos to yourself" });
      }
      const recipient = db.getUserById(recipient_id);
      if (!recipient) {
        return sendJSON(res, 400, { error: "recipient_id does not match a known user" });
      }
      if (
        db.isLikelyDuplicate({
          sender_id: currentUser.id,
          recipient_id,
          message,
        })
      ) {
        return sendJSON(res, 429, {
          error: "Duplicate submission detected. Please wait before resending the same kudos.",
        });
      }

      const entry = db.createKudos({
        sender_id: currentUser.id,
        recipient_id,
        message: message.trim(),
      });
      return sendJSON(res, 201, entry);
    }

    // ---- GET /api/kudos (public feed) ----
    if (pathname === "/api/kudos" && req.method === "GET") {
      const limit = parseInt(url.searchParams.get("limit") || "20", 10);
      const offset = parseInt(url.searchParams.get("offset") || "0", 10);
      const feed = db.getVisibleKudos({ limit, offset }).map(enrichKudos);
      return sendJSON(res, 200, feed);
    }

    // ---- GET /api/admin/kudos (admin only, includes hidden) ----
    if (pathname === "/api/admin/kudos" && req.method === "GET") {
      const currentUser = getCurrentUser(req);
      if (!currentUser || currentUser.role !== "admin") {
        return sendJSON(res, 403, { error: "Admin access required" });
      }
      const all = db.getAllKudos({ limit: 100, offset: 0 }).map(enrichKudos);
      return sendJSON(res, 200, all);
    }

    // ---- PATCH /api/admin/kudos/:id/moderate ----
    const moderateMatch = pathname.match(/^\/api\/admin\/kudos\/([^/]+)\/moderate$/);
    if (moderateMatch && req.method === "PATCH") {
      const currentUser = getCurrentUser(req);
      if (!currentUser || currentUser.role !== "admin") {
        return sendJSON(res, 403, { error: "Admin access required" });
      }
      const kudosId = moderateMatch[1];
      const body = await readBody(req);
      const updated = db.moderateKudos(kudosId, {
        moderated_by: currentUser.id,
        reason: body.reason,
      });
      if (!updated) {
        return sendJSON(res, 404, { error: "Kudos not found" });
      }
      return sendJSON(res, 200, enrichKudos(updated));
    }

    // ---- Static frontend files ----
    if (req.method === "GET") {
      return serveStatic(req, res);
    }

    sendJSON(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    sendJSON(res, 500, { error: "Internal server error" });
  }
});

/** Attach human-readable sender/recipient names for frontend convenience. */
function enrichKudos(entry) {
  const sender = db.getUserById(entry.sender_id);
  const recipient = db.getUserById(entry.recipient_id);
  return {
    ...entry,
    sender_name: sender ? sender.name : "Unknown",
    recipient_name: recipient ? recipient.name : "Unknown",
  };
}

server.listen(PORT, () => {
  console.log(`Kudos system running at http://localhost:${PORT}`);
});
