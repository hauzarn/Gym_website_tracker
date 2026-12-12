import { guard, body } from "./_lib.js";

export default async function handler(req, res) {
  const sql = await guard(req, res);
  if (!sql) return;
  try {
    if (req.method === "GET") {
      const rows = await sql.query("select data, updated_at from app_state where id = 'me'");
      return res.status(200).json(rows[0] ? { data: rows[0].data, updatedAt: rows[0].updated_at } : { data: null });
    }
    if (req.method === "PUT") {
      const b = body(req);
      if (!b || typeof b.data !== "object" || b.data === null) return res.status(400).json({ error: "Missing data." });
      const json = JSON.stringify(b.data);
      if (json.length > 200000) return res.status(413).json({ error: "State too large." });
      await sql.query(
        "insert into app_state (id, data, updated_at) values ('me', $1::jsonb, now()) on conflict (id) do update set data = excluded.data, updated_at = now()",
        [json]
      );
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, PUT");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Server error." });
  }
}
