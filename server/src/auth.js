import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import db from "./db.js";

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email
  };
}

export function signup({ name, email, password }) {
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    const error = new Error("Email already in use");
    error.status = 409;
    throw error;
  }

  const user = {
    id: `USR_${nanoid(8)}`,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password_hash: bcrypt.hashSync(password, 10)
  };

  db.prepare(
    "INSERT INTO users (id, name, email, password_hash) VALUES (@id, @name, @email, @password_hash)"
  ).run(user);

  return mapUser(user);
}

export function login({ email, password }) {
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase());
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    const error = new Error("Invalid email or password");
    error.status = 401;
    throw error;
  }

  return mapUser(row);
}

export function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ message: "Authentication required" });
  }

  next();
}
