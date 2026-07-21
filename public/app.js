let USERS = [];
let CURRENT_USER_ID = null;

const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(CURRENT_USER_ID ? { "x-user-id": CURRENT_USER_ID } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function currentUser() {
  return USERS.find((u) => u.id === CURRENT_USER_ID);
}

async function init() {
  USERS = await api("/api/users");
  CURRENT_USER_ID = USERS[0].id;

  populateUserSwitcher();
  populateRecipientDropdown();
  attachHandlers();
  refreshFeed();
  refreshAdminPanelVisibility();
}

function populateUserSwitcher() {
  const select = $("currentUser");
  select.innerHTML = USERS.map(
    (u) => `<option value="${u.id}">${u.name} (${u.role})</option>`
  ).join("");
  select.value = CURRENT_USER_ID;
  select.addEventListener("change", () => {
    CURRENT_USER_ID = select.value;
    populateRecipientDropdown();
    refreshAdminPanelVisibility();
    refreshFeed();
  });
}

function populateRecipientDropdown() {
  const select = $("recipient");
  const others = USERS.filter((u) => u.id !== CURRENT_USER_ID);
  select.innerHTML = others
    .map((u) => `<option value="${u.id}">${u.name}</option>`)
    .join("");
}

function attachHandlers() {
  $("message").addEventListener("input", (e) => {
    $("charCount").textContent = `${e.target.value.length}/500`;
  });

  $("kudosForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("formError").textContent = "";

    const recipient_id = $("recipient").value;
    const message = $("message").value.trim();

    try {
      await api("/api/kudos", {
        method: "POST",
        body: JSON.stringify({ recipient_id, message }),
      });
      $("message").value = "";
      $("charCount").textContent = "0/500";
      await refreshFeed();
      await refreshAdminFeed();
    } catch (err) {
      $("formError").textContent = err.message;
    }
  });
}

async function refreshFeed() {
  const feed = await api("/api/kudos?limit=20&offset=0");
  const container = $("feed");

  if (feed.length === 0) {
    container.innerHTML = `<p class="empty-state">No kudos yet — be the first!</p>`;
    return;
  }

  container.innerHTML = feed
    .map(
      (k) => `
      <div class="kudos-item">
        <div class="meta">${k.sender_name} → ${k.recipient_name} · ${formatTime(k.created_at)}</div>
        <div class="message">${escapeHtml(k.message)}</div>
      </div>
    `
    )
    .join("");
}

async function refreshAdminPanelVisibility() {
  const user = currentUser();
  $("adminPanel").hidden = !(user && user.role === "admin");
  if (user && user.role === "admin") {
    await refreshAdminFeed();
  }
}

async function refreshAdminFeed() {
  const user = currentUser();
  if (!user || user.role !== "admin") return;

  let all;
  try {
    all = await api("/api/admin/kudos");
  } catch (err) {
    return;
  }

  const container = $("adminFeed");
  if (all.length === 0) {
    container.innerHTML = `<p class="empty-state">No kudos submitted yet.</p>`;
    return;
  }

  container.innerHTML = all
    .map((k) => {
      const hiddenClass = k.is_visible ? "" : "hidden";
      const moderationNote = !k.is_visible
        ? `<div class="moderation-note">Hidden by ${k.moderated_by} — ${k.moderation_reason || "no reason given"}</div>`
        : "";
      const actionButton = k.is_visible
        ? `<button class="danger" data-id="${k.id}">Hide</button>`
        : "";
      return `
        <div class="kudos-item ${hiddenClass}">
          <div class="meta">${k.sender_name} → ${k.recipient_name} · ${formatTime(k.created_at)}</div>
          <div class="message">${escapeHtml(k.message)}</div>
          ${moderationNote}
          ${actionButton}
        </div>
      `;
    })
    .join("");

  container.querySelectorAll("button[data-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const reason = prompt("Reason for hiding this kudos (optional):") || "";
      try {
        await api(`/api/admin/kudos/${btn.dataset.id}/moderate`, {
          method: "PATCH",
          body: JSON.stringify({ reason }),
        });
        await refreshAdminFeed();
        await refreshFeed();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString();
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

init();
