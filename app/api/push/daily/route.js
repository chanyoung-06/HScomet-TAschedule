import { db, sendToSubjects } from "@/lib/push";
import { settleAdminSummary } from "@/lib/settle";

// 매일 밤(vercel.json의 cron) 실행: 내일 출근 알림 + 오늘 출근 체크 안 한 수업 알림 + 정산 미제출 명단을 관리자에게만 재알림(8일. 말일 18시 알림은 /api/push/settle)
const NO_PERSON = "인원 없음";
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const kst = (offsetDays = 0) => {
  const d = new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return d.toISOString().slice(0, 10);
};
const md = (k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}(${DAYS[new Date(`${k}T00:00:00Z`).getUTCDay()]})`;
const name = (l) => `${l.title}${l.type === "extra" && l.kind ? " " + l.kind : ""}`;

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data, error } = await db.from("app_state").select("data").eq("id", "main").maybeSingle();
  if (error || !data?.data) return Response.json({ error: error?.message || "데이터 없음" }, { status: 500 });
  const st = data.data;
  const inactive = new Set(st.inactiveAssistants || []);
  const lessons = (st.lessons || []).slice().sort((a, b) => String(a.start).localeCompare(String(b.start)));
  const today = kst(0);
  const tomorrow = kst(1);
  const per = new Map();
  const push = (n, key, line) => {
    if (!per.has(n)) per.set(n, { tomorrow: [], unchecked: [] });
    per.get(n)[key].push(line);
  };
  lessons.forEach((l) => {
    (l.assistants || [])
      .filter((n) => n && n !== NO_PERSON && !inactive.has(n))
      .forEach((n) => {
        if (l.date === tomorrow) push(n, "tomorrow", `${l.start}–${l.end} ${name(l)}`);
        if (l.date === today && !(l.attendance || {})[n]) push(n, "unchecked", name(l));
      });
  });
  const items = [];
  per.forEach((v, n) => {
    if (v.tomorrow.length) items.push({ role: "assistant", name: n, title: `내일 출근 · ${md(tomorrow)}`, body: v.tomorrow.join("\n") });
    if (v.unchecked.length)
      items.push({ role: "assistant", name: n, title: "출근 체크를 안 한 수업이 있어요", body: `${md(today)} ${v.unchecked.join(", ")}` });
  });
  // 정산: 8일에 지난달 미제출자에게 한 번 더
  if (today.endsWith("-08")) items.push(...settleAdminSummary(st, kst(-10).slice(0, 7), today));
  const r = items.length ? await sendToSubjects(items) : { sent: 0 };
  return Response.json({ today, tomorrow, notifications: items.length, ...r });
}
