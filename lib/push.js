// 서버 전용: 푸시 구독 저장소(Supabase push_subs 테이블)와 발송
import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://msdikmalqkhmkwqzbpkm.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_TmBNhYVTTgcsaeGavMkgeQ_QbIAmlTM";
export const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "BLDouxc42lR7yfS1s4KV2TJaDUrAMcEuIFmfMs3lu7Hcu7N_5Lsz97Y5GZoMPIAcNIsH6gtBj-IVPHMNYJoLLbU";

export const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

let vapidReady = false;
export function pushConfigured() {
  if (vapidReady) return true;
  if (!process.env.VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails("mailto:hscomet-ta@example.com", VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  vapidReady = true;
  return true;
}

// items: [{ role: "admin" | "assistant", name, title, body }]
export async function sendToSubjects(items) {
  if (!pushConfigured()) return { sent: 0, error: "VAPID_PRIVATE_KEY 환경변수가 없어요" };
  const { data: subs, error } = await db.from("push_subs").select("endpoint, role, name, subscription");
  if (error) return { sent: 0, error: error.message };
  let sent = 0;
  const dead = new Set();
  const seen = new Set(); // 같은 기기에 같은 알림이 두 번 가지 않게 (관리자+관리자 조교로 둘 다 켠 경우)
  await Promise.all(
    items.flatMap((it) =>
      (subs || [])
        .filter((s) => s.role === it.role && (it.role === "admin" || s.name === it.name))
        .filter((s) => {
          const k = `${s.endpoint}|${it.title}|${it.body}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        })
        .map(async (s) => {
          try {
            await webpush.sendNotification(s.subscription, JSON.stringify({ title: it.title, body: it.body, url: "/" }), { TTL: 60 * 60 * 24 });
            sent += 1;
          } catch (e) {
            if (e && (e.statusCode === 404 || e.statusCode === 410)) dead.add(s.endpoint);
            else console.error("push 실패", e?.statusCode, e?.body || e?.message);
          }
        })
    )
  );
  if (dead.size) await db.from("push_subs").delete().in("endpoint", [...dead]);
  return { sent };
}
