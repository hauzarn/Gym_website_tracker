import { guard, body } from "./_lib.js";

export default async function handler(req, res) {
  const sql = await guard(req, res);
  if (!sql) return;
  try {
    if (req.method === "GET") {
      const rows = await sql.query(
        "select id, client_id, performed_at, day_key, day_name, deload, entries from sessions order by performed_at desc limit 1000"
      );
      return res.status(200).json({ sessions: rows });
    }
    if (req.method === "POST") {
      const s = body(req);
      if (!s || typeof s.clientId !== "string" || !s.clientId || !Array.isArray(s.entries) || !s.performedAt)
        return res.status(400).json({ error: "Bad session." });
      const sets = [];
      for (const e of s.entries) {
        if (!e || e.flat || !Array.isArray(e.reps)) continue;
        e.reps.forEach((r, i) => {
          const reps = parseInt(r, 10);
          if (reps > 0) sets.push({
            exercise_id: String(e.id).slice(0, 60),
            exercise_name: String(e.n).slice(0, 120),
            set_no: i + 1,
            weight_kg: Array.isArray(e.ws) && typeof e.ws[i] === "number" ? e.ws[i] : null,
            reps
          });
        });
      }
      const rows = await sql.query(
        `with s as (
           insert into sessions (client_id, performed_at, day_key, day_name, deload, entries)
           values ($1, $2::timestamptz, $3, $4, $5, $6::jsonb)
           on conflict (client_id) do nothing
           returning id
         ),
         ins as (
           insert into session_sets (session_id, exercise_id, exercise_name, set_no, weight_kg, reps)
           select s.id, x.exercise_id, x.exercise_name, x.set_no, x.weight_kg, x.reps
           from s, jsonb_to_recordset($7::jsonb) as x(exercise_id text, exercise_name text, set_no int, weight_kg numeric, reps int)
           returning 1
         )
         select id from s`,
        [s.clientId.slice(0, 80), s.performedAt, String(s.dayKey || "").slice(0, 40), String(s.dayName || "").slice(0, 80),
         !!s.deload, JSON.stringify(s.entries), JSON.stringify(sets)]
      );
      return res.status(200).json({ ok: true, id: rows[0] ? rows[0].id : null, duplicate: !rows[0] });
    }
    if (req.method === "DELETE") {
      const id = parseInt(req.query.id, 10);
      if (!id) return res.status(400).json({ error: "Missing id." });
      await sql.query("delete from sessions where id = $1", [id]);
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Server error." });
  }
}
