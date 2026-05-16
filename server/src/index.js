import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import session from "express-session";
import cors from "cors";
import { fileURLToPath } from "node:url";
import { generateNoteInsights } from "./ai.js";
import { login, requireAuth, signup } from "./auth.js";
import { createNote, getInsights, getNote, getSharedNote, listNotes, updateNote } from "./notes.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistPath = path.resolve(__dirname, "..", "..", "client", "dist");

app.use(
  cors({
    origin: clientOrigin,
    credentials: true
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-session-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/auth/signup", (req, res, next) => {
  try {
    const user = signup(req.body);
    req.session.user = user;
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
});

app.post("/auth/login", (req, res, next) => {
  try {
    const user = login(req.body);
    req.session.user = user;
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

app.post("/auth/logout", requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.status(204).end();
  });
});

app.get("/auth/session", (req, res) => {
  res.json({ user: req.session.user || null });
});

app.get("/notes", requireAuth, (req, res) => {
  res.json({ notes: listNotes(req.session.user.id, req.query) });
});

app.post("/notes", requireAuth, (req, res) => {
  const note = createNote(req.session.user.id, req.body);
  res.status(201).json({ note });
});

app.get("/notes/:id", requireAuth, (req, res) => {
  const note = getNote(req.session.user.id, req.params.id);
  if (!note) {
    return res.status(404).json({ message: "Note not found" });
  }

  res.json({ note });
});

app.patch("/notes/:id", requireAuth, (req, res) => {
  const note = updateNote(req.session.user.id, req.params.id, req.body);
  if (!note) {
    return res.status(404).json({ message: "Note not found" });
  }

  res.json({ note });
});

app.post("/notes/:id/generate-summary", requireAuth, async (req, res, next) => {
  try {
    const note = getNote(req.session.user.id, req.params.id);
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }

    const aiResult = await generateNoteInsights(note.content, {
      mode: req.body?.mode
    });
    const updated = updateNote(req.session.user.id, req.params.id, {
      ai_summary: aiResult.summary,
      ai_action_items: aiResult.action_items,
      ai_suggested_title: aiResult.suggested_title,
      last_ai_generated_at: new Date().toISOString()
    });

    res.json({ note: updated, ai: aiResult });
  } catch (error) {
    next(error);
  }
});

app.get("/api/shared/:shareId", (req, res) => {
  const note = getSharedNote(req.params.shareId);
  if (!note) {
    return res.status(404).json({ message: "Shared note not found" });
  }

  res.json({ note });
});

app.get("/insights", requireAuth, (req, res) => {
  res.json({ insights: getInsights(req.session.user.id) });
});

if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));

  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/auth") || req.path.startsWith("/notes") || req.path.startsWith("/api/shared") || req.path.startsWith("/insights") || req.path === "/health") {
      return next();
    }

    res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  res.status(status).json({
    message: error.message || "Something went wrong"
  });
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
