import { nanoid } from "nanoid";
import db from "./db.js";

function mapNote(row) {
  return {
    note_id: row.id,
    title: row.title,
    content: row.content,
    category: row.category,
    tags: JSON.parse(row.tags || "[]"),
    archived: Boolean(row.archived),
    is_public: Boolean(row.is_public),
    share_id: row.share_id,
    ai_summary: row.ai_summary,
    ai_action_items: JSON.parse(row.ai_action_items || "[]"),
    ai_suggested_title: row.ai_suggested_title,
    last_ai_generated_at: row.last_ai_generated_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export function listNotes(userId, query) {
  const filters = ["user_id = ?"];
  const params = [userId];

  if (query.search) {
    filters.push("(title LIKE ? OR content LIKE ? OR category LIKE ?)");
    const searchTerm = `%${query.search}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }

  if (query.tag) {
    filters.push("tags LIKE ?");
    params.push(`%${query.tag}%`);
  }

  if (query.archived === "true") {
    filters.push("archived = 1");
  } else {
    filters.push("archived = 0");
  }

  const orderBy = query.sort === "oldest" ? "updated_at ASC" : "updated_at DESC";
  const rows = db
    .prepare(`SELECT * FROM notes WHERE ${filters.join(" AND ")} ORDER BY ${orderBy}`)
    .all(...params);

  return rows.map(mapNote);
}

export function getNote(userId, noteId) {
  const row = db.prepare("SELECT * FROM notes WHERE id = ? AND user_id = ?").get(noteId, userId);
  return row ? mapNote(row) : null;
}

export function createNote(userId, payload = {}) {
  const note = {
    id: `NOTE_${nanoid(8)}`,
    user_id: userId,
    title: (payload.title || "Untitled note").trim(),
    content: payload.content || "",
    category: (payload.category || "").trim(),
    tags: JSON.stringify(payload.tags || []),
    share_id: `shr_${nanoid(10)}`
  };

  db.prepare(
    `INSERT INTO notes (id, user_id, title, content, category, tags, share_id)
     VALUES (@id, @user_id, @title, @content, @category, @tags, @share_id)`
  ).run(note);

  return getNote(userId, note.id);
}

export function updateNote(userId, noteId, payload) {
  const current = db.prepare("SELECT * FROM notes WHERE id = ? AND user_id = ?").get(noteId, userId);
  if (!current) return null;

  const updated = {
    id: noteId,
    user_id: userId,
    title: (payload.title ?? current.title).trim(),
    content: payload.content ?? current.content,
    category: (payload.category ?? current.category).trim(),
    tags: JSON.stringify(payload.tags ?? JSON.parse(current.tags || "[]")),
    archived: payload.archived ?? current.archived,
    is_public: payload.is_public ?? current.is_public,
    ai_summary: payload.ai_summary ?? current.ai_summary,
    ai_action_items: JSON.stringify(payload.ai_action_items ?? JSON.parse(current.ai_action_items || "[]")),
    ai_suggested_title: payload.ai_suggested_title ?? current.ai_suggested_title,
    last_ai_generated_at: payload.last_ai_generated_at ?? current.last_ai_generated_at
  };

  db.prepare(
    `UPDATE notes
     SET title = @title,
         content = @content,
         category = @category,
         tags = @tags,
         archived = @archived,
         is_public = @is_public,
         ai_summary = @ai_summary,
         ai_action_items = @ai_action_items,
         ai_suggested_title = @ai_suggested_title,
         last_ai_generated_at = @last_ai_generated_at,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = @id AND user_id = @user_id`
  ).run(updated);

  return getNote(userId, noteId);
}

export function getSharedNote(shareId) {
  const row = db
    .prepare("SELECT * FROM notes WHERE share_id = ? AND is_public = 1")
    .get(shareId);
  return row ? mapNote(row) : null;
}

export function getInsights(userId) {
  const totalNotes = db
    .prepare("SELECT COUNT(*) as count FROM notes WHERE user_id = ?")
    .get(userId).count;

  const recentNotes = db
    .prepare(
      "SELECT id, title, updated_at FROM notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT 5"
    )
    .all(userId);

  const noteRows = db.prepare("SELECT tags, updated_at, last_ai_generated_at FROM notes WHERE user_id = ?").all(userId);
  const tagCounts = new Map();
  let aiUsageCount = 0;
  let weeklyActivityCount = 0;
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  for (const row of noteRows) {
    for (const tag of JSON.parse(row.tags || "[]")) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }

    if (row.last_ai_generated_at) {
      aiUsageCount += 1;
    }

    if (new Date(row.updated_at) >= weekAgo) {
      weeklyActivityCount += 1;
    }
  }

  const mostUsedTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag, count]) => ({ tag, count }));

  return {
    total_notes: totalNotes,
    recent_notes: recentNotes,
    most_used_tags: mostUsedTags,
    ai_usage_statistics: {
      generated_notes_count: aiUsageCount
    },
    weekly_activity_summary: {
      notes_updated_last_7_days: weeklyActivityCount
    }
  };
}
