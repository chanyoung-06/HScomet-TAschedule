import { db, sendToSubjects } from "@/lib/push";
import { settleAdminSummary } from "@/lib/settle";

// 매일 18시(vercel.json의 cron)에 실행되고, 말일에만 정산 미제출 명단을 관리자에게만 발송
const kst = (offsetDays = 0) => new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000).toISOString().slice(0, 10);

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const dry = new URL(request.url).searchParams.has("dry"); // 발송 없이 대상 수만 확인
  const today = kst(0);
  if (!kst(1).endsWith("-01")) return Response.json({ today, skipped: "말일 아님" });
  const { data, error } = await db.from("app_state").select("data").eq("id", "main").maybeSingle();
  if (error || !data?.data) return Response.json({ error: error?.message || "데이터 없음" }, { status: 500 });
  const items = settleAdminSummary(data.data, today.slice(0, 7), today);
  if (dry) return Response.json({ today, dry: true, notifications: items.length });
  const r = items.length ? await sendToSubjects(items) : { sent: 0 };
  return Response.json({ today, notifications: items.length, ...r });
}
