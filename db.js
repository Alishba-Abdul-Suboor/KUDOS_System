/**
 * db.js
 *
 * Simple in-memory data store matching the schema in SPECIFICATION.md.
 *
 * NOTE: This uses plain in-memory JS arrays rather than a real database
 * so the project can run with zero external dependencies (no npm install
 * required). The table shapes (Users, Kudos) mirror exactly what's
 * described in SPECIFICATION.md, so swapping this out for a real
 * database (Postgres, SQLite, etc.) later is a drop-in replacement of
 * this file only -- nothing in server.js or the frontend needs to change
 * beyond how these functions are implemented.
 */

const { randomUUID } = require("crypto");

// ---- Users table ----
// id, name, email, role ('user' | 'admin')
const users = [
  { id: "u1", name: "Alice Chen", email: "alice@datacom.example", role: "user" },
  { id: "u2", name: "Ben Okafor", email: "ben@datacom.example", role: "user" },
  { id: "u3", name: "Priya Nair", email: "priya@datacom.example", role: "user" },
  { id: "u4", name: "Sam Rivera", email: "sam@datacom.example", role: "admin" },
];

// ---- Kudos table ----
// id, sender_id, recipient_id, message, created_at,
// is_visible, moderated_by, moderated_at, moderation_reason
const kudos = [];

function getUsers() {
  return users;
}

function getUserById(id) {
  return users.find((u) => u.id === id) || null;
}

function createKudos({ sender_id, recipient_id, message }) {
  const entry = {
    id: randomUUID(),
    sender_id,
    recipient_id,
    message,
    created_at: new Date().toISOString(),
    is_visible: true,
    moderated_by: null,
    moderated_at: null,
    moderation_reason: null,
  };
  kudos.push(entry);
  return entry;
}

/** Public feed: only visible kudos, newest first, paginated. */
function getVisibleKudos({ limit = 20, offset = 0 } = {}) {
  const visible = kudos
    .filter((k) => k.is_visible)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return visible.slice(offset, offset + limit);
}

/** Admin view: ALL kudos, including hidden ones. */
function getAllKudos({ limit = 50, offset = 0 } = {}) {
  const all = [...kudos].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  );
  return all.slice(offset, offset + limit);
}

function getKudosById(id) {
  return kudos.find((k) => k.id === id) || null;
}

function moderateKudos(id, { moderated_by, reason }) {
  const entry = getKudosById(id);
  if (!entry) return null;
  entry.is_visible = false;
  entry.moderated_by = moderated_by;
  entry.moderated_at = new Date().toISOString();
  entry.moderation_reason = reason || null;
  return entry;
}

/** Duplicate-submission check: same sender+recipient+message within 60s. */
function isLikelyDuplicate({ sender_id, recipient_id, message }) {
  const windowMs = 60 * 1000;
  const now = Date.now();
  return kudos.some(
    (k) =>
      k.sender_id === sender_id &&
      k.recipient_id === recipient_id &&
      k.message === message &&
      now - new Date(k.created_at).getTime() < windowMs
  );
}

module.exports = {
  getUsers,
  getUserById,
  createKudos,
  getVisibleKudos,
  getAllKudos,
  getKudosById,
  moderateKudos,
  isLikelyDuplicate,
};
