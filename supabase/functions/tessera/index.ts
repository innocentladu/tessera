// Tessera score server. Rebuilds each board from its code, checks every word,
// scores it, enforces the time limit, and serves leaderboards.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://innocentladu.github.io/tessera/";
function serviceKey() {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (legacy) return legacy;
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS") || ""; try { const o = JSON.parse(raw); return (o.default || Object.values(o)[0]) as string; } catch { return raw; }
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// ---- same rules as the game page ----
let W: string[] = [];
async function words() {
  if (W.length) return W;
  const r = await fetch(SITE + "words.json"); const arr: string[] = await r.json(); const out: string[] = [];
  for (const ch of arr) { let prev = ""; const re = /([0-9A-Z])([a-z]+)/g; let m; while ((m = re.exec(ch))) { const w = prev.slice(0, parseInt(m[1], 36)) + m[2]; out.push(w); prev = w; } }
  W = out; return W;
}
const lb = (p: string) => { let lo = 0, hi = W.length; while (lo < hi) { const m = (lo + hi) >> 1; if (W[m] < p) lo = m + 1; else hi = m; } return lo; };
const pts = (L: number) => L < 3 ? 0 : L <= 4 ? 1 : L === 5 ? 2 : L === 6 ? 3 : L === 7 ? 5 : 11;
function rng(a: number) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const WT: Record<string, number> = { e: 12, a: 9, i: 8, o: 8, t: 8, n: 7, r: 7, s: 7, l: 5, u: 4, d: 4, c: 3, h: 3, m: 3, p: 3, g: 3, b: 2, f: 2, y: 2, w: 2, k: 1, v: 1, x: .5, z: .5, j: .5, q: .6 };
const LET = Object.keys(WT), TOT = LET.reduce((a, k) => a + WT[k], 0), VOW = "aeiou";
function pick(r: () => number) { let x = r() * TOT; for (const k of LET) { x -= WT[k]; if (x <= 0) return k; } return "e"; }
function neighbours(n: number) { const out: number[][] = []; for (let i = 0; i < n * n; i++) { const r = i / n | 0, c = i % n, a: number[] = []; for (let dr = -1; dr < 2; dr++) for (let dc = -1; dc < 2; dc++) { if (!dr && !dc) continue; const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < n && cc >= 0 && cc < n) a.push(rr * n + cc); } out.push(a); } return out; }
function solve(b: string[], n: number, min: number) {
  const res = new Map<string, number[]>(), used: number[] = [], nb = neighbours(n);
  const dfs = (i: number, s: string, path: number[]) => { const t = s + b[i], k = lb(t); if (k >= W.length || !W[k].startsWith(t)) return; used[i] = 1; path.push(i);
    if (W[k] === t && t.length >= min && !res.has(t)) res.set(t, path.slice());
    for (const j of nb[i]) if (!used[j]) dfs(j, t, path); used[i] = 0; path.pop(); };
  for (let i = 0; i < n * n; i++) dfs(i, "", []); return res;
}
function makeBoard(n: number, seed: number, min: number) {
  const r = rng(seed), N = n * n, target = min >= 5 ? 40 : n === 5 ? 90 : 45, minV = n === 5 ? 7 : 4, maxV = n === 5 ? 11 : 7; let best: string[] | null = null, bestAll: Map<string, number[]> | null = null;
  for (let t = 0; t < 40; t++) { let b: string[];
    for (;;) { b = []; const cnt: Record<string, number> = {}; let q = 0, ok = true; for (let i = 0; i < N; i++) { let L = pick(r); if (L === "q") { if (q) { i--; continue; } q = 1; L = "qu"; } cnt[L] = (cnt[L] || 0) + 1; if (cnt[L] > 3) ok = false; b.push(L); }
      const v = b.filter((x) => VOW.includes(x) || x === "qu").length; if (ok && v >= minV && v <= maxV) break; }
    const all = solve(b, n, min); if (!best || all.size > bestAll!.size) { best = b; bestAll = all; } if (all.size >= target) break; }
  return { b: best!, all: bestAll! };
}
function dailySeed(day: string) { const [y, m, d] = day.split("-").map(Number); const n = y * 10000 + m * 100 + d; return (Math.imul(n, 2654435761) >>> 0) % 90000 + 10000; }
const dayOk = (day: string) => { if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(day)) return false; const [y, m, d] = day.split("-").map(Number); const t = Date.UTC(y, m - 1, d); return Math.abs(t - Date.now()) < 40 * 3600e3; };

// ---- helpers ----
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((x) => x.toString(16).padStart(2, "0")).join("");
const rand = (n: number, a = "abcdefghjkmnpqrstuvwxyz23456789") => { const b = crypto.getRandomValues(new Uint8Array(n)); return Array.from(b, (x) => a[x % a.length]).join(""); };
const clean = (s: unknown) => String(s ?? "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿<>]/g, "").trim().slice(0, 16);
async function auth(pid: unknown, secret: unknown) {
  if (typeof pid !== "string" || typeof secret !== "string") return null;
  const { data } = await db.from("players").select("id,name,friend_code,secret_hash").eq("id", pid).maybeSingle();
  if (!data || data.secret_hash !== await sha(secret)) return null; return data;
}
const GRACE = 20;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let body: any; try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const a = body?.action;
  try {
    if (a === "register") {
      const name = clean(body.name); if (!name) return json({ error: "name required" }, 400);
      const secret = rand(32); let row = null;
      for (let i = 0; i < 5 && !row; i++) { const { data } = await db.from("players").insert({ name, secret_hash: await sha(secret), friend_code: rand(6).toUpperCase() }).select("id,friend_code").maybeSingle(); row = data; }
      if (!row) return json({ error: "could not register" }, 500);
      return json({ pid: row.id, secret, friendCode: row.friend_code });
    }
    const me = await auth(body.pid, body.secret); if (!me) return json({ error: "unknown player" }, 401);

    if (a === "rename") { const name = clean(body.name); if (!name) return json({ error: "name required" }, 400); await db.from("players").update({ name }).eq("id", me.id); return json({ ok: true }); }

    if (a === "start") {
      const mode = body.mode === "daily" ? "daily" : body.mode === "classic" ? "classic" : null; if (!mode) return json({ error: "mode not ranked" }, 400);
      let seed = Number(body.seed), day: string | null = null;
      if (mode === "daily") { day = String(body.day || ""); if (!dayOk(day)) return json({ error: "bad day" }, 400); seed = dailySeed(day); }
      if (!Number.isInteger(seed) || seed < 1 || seed > 999999999) return json({ error: "bad seed" }, 400);
      const { data, error } = await db.from("rounds").insert({ player_id: me.id, mode, seed, time_limit: 180, day }).select("id").maybeSingle();
      if (error) return json({ error: mode === "daily" ? "already played today" : "could not start" }, 409);
      return json({ roundId: data!.id, seed });
    }

    if (a === "submit") {
      const { data: r } = await db.from("rounds").select("*").eq("id", body.roundId).eq("player_id", me.id).maybeSingle();
      if (!r || r.status !== "started") return json({ error: "round not open" }, 409);
      await words(); const { all } = makeBoard(4, r.seed, 3);
      const sent: string[] = Array.isArray(body.words) ? body.words.map((w: unknown) => String(w).toLowerCase()).slice(0, 600) : [];
      const valid = [...new Set(sent)].filter((w) => all.has(w)); const rejected = sent.length - valid.length;
      const score = valid.reduce((s, w) => s + pts(w.length), 0);
      const late = Date.now() - new Date(r.started_at).getTime() > (r.time_limit + GRACE) * 1000;
      await db.from("rounds").update({ status: late ? "late" : "done", finished_at: new Date().toISOString(), score, words: valid.length, word_list: valid }).eq("id", r.id);
      if (late) return json({ error: "submitted after the time limit", score, words: valid.length }, 409);
      return json({ ok: true, score, words: valid.length, rejected });
    }

    if (a === "addFriend") {
      const code = String(body.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const { data: f } = await db.from("players").select("id,name").eq("friend_code", code).maybeSingle();
      if (!f) return json({ error: "no player with that code" }, 404); if (f.id === me.id) return json({ error: "that is your own code" }, 400);
      await db.from("friends").upsert([{ player_id: me.id, friend_id: f.id }, { player_id: f.id, friend_id: me.id }]);
      return json({ ok: true, name: f.name });
    }

    if (a === "board") {
      const kind = body.kind === "daily" ? "daily" : "classic", scope = body.scope === "friends" ? "friends" : "global";
      const day = String(body.day || ""); if (kind === "daily" && !dayOk(day)) return json({ error: "bad day" }, 400);
      let ids: string[] | null = null;
      if (scope === "friends") { const { data } = await db.from("friends").select("friend_id").eq("player_id", me.id); ids = [me.id, ...(data || []).map((x) => x.friend_id)]; }
      const { data, error } = await db.rpc("tessera_lb", { kind, day_key: day, ids });
      if (error) return json({ error: error.message }, 500);
      const { count } = await db.from("friends").select("*", { count: "exact", head: true }).eq("player_id", me.id);
      return json({ rows: (data || []).map((x: any) => ({ name: x.name, score: x.score, words: x.words, me: x.player_id === me.id })), friends: count || 0, friendCode: me.friend_code });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) { return json({ error: String(e) }, 500); }
});
