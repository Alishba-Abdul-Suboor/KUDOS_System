# Kudos System

An internal "give kudos to a colleague" feature with a public feed and admin content moderation, built following a spec-driven development process. See [`SPECIFICATION.md`](./SPECIFICATION.md) for the full requirements and technical design that this was built from.

## Running it

No dependencies to install — this uses only Node's built-in modules.

```bash
node server.js
```

Then open `http://localhost:3000` in your browser.

## Trying it out

- Use the **"Viewing as"** dropdown top-right to switch between users (this stands in for a real login — see the Security Considerations note in `SPECIFICATION.md`).
- Switch to **Sam Rivera (admin)** to see the moderation panel appear at the bottom of the page, showing every kudos (including hidden ones) with a "Hide" button.
- Try submitting the exact same kudos twice in a row — the second one will be blocked as a likely duplicate.

## Project structure

```
server.js       # HTTP server + all API endpoints
db.js           # In-memory data store (Users, Kudos) matching SPECIFICATION.md schema
public/
  index.html    # Page structure
  app.js        # Frontend logic (form, feed, admin panel)
  styles.css    # Styling
SPECIFICATION.md # Approved requirements + technical design
```
