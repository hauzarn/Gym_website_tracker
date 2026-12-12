import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";

let sqlClient = null;
let schemaReady = null;

export function db() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) return null;
  if (!sqlClient) sqlClient = neon(url);
  return sqlClient;
}

export async function ensureSchema(sql) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql.query(`create table if not exists app_state (
        id text primary key,
        data jsonb not null,
        updated_at timestamptz not null default now()
      )`);
      await sql.query(`create table if not exists sessions (
        id bigserial primary key,
        client_id text unique not null,
        performed_at timestamptz not null,
        day_key text not null,
        day_name text not null,
        deload boolean not null default false,
        entries jsonb not null,
        created_at timestamptz not null default now()
      )`);
      await sql.query(`create table if not exists session_sets (
        id bigserial primary key,
        session_id bigint not null references sessions(id) on delete cascade,
        exercise_id text not null,
        exercise_name text not null,
        set_no int not null,
        weight_kg numeric(6,2),
        reps int not null
      )`);
      await sql.query(`create index if not exists session_sets_exercise_idx on session_sets (exercise_id, session_id)`);
      await sql.query(`create index if not exists sessions_performed_idx on sessions (performed_at desc)`);
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

export async function guard(req, res) {
  const want = process.env.APP_PIN || "";
  const got = String(req.headers["x-pin"] || "");
  if (!want) { res.status(500).json({ error: "APP_PIN is not set on the server." }); return null; }
  const a = Buffer.from(got), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await new Promise((r) => setTimeout(r, 800));
    res.status(401).json({ error: "Wrong PIN." });
    return null;
  }
  const sql = db();
  if (!sql) { res.status(503).json({ error: "Database not connected yet." }); return null; }
  try { await ensureSchema(sql); }
  catch (e) { res.status(503).json({ error: "Database unavailable." }); return null; }
  return sql;
}

export function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch { return {}; }
}
