import { db, sendToSubjects } from "@/lib/push";

// 이 기기 구독 저장: { role: "admin"|"assistant", name, subscription, test? }
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const sub = body?.subscription;
  const role = body?.role === "admin" ? "admin" : "assistant";
  const name = role === "admin" ? "" : String(body?.name || "").trim();
  if (!sub?.endpoint || !sub?.keys) return Response.json({ error: "구독 정보가 없어요" }, { status: 400 });
  if (role === "assistant" && !name) return Response.json({ error: "이름이 없어요" }, { status: 400 });
  const { error } = await db
    .from("push_subs")
    .upsert({ endpoint: sub.endpoint, role, name, subscription: sub, updated_at: new Date().toISOString() }, { onConflict: "endpoint,role" });
  if (error) return Response.json({ error: `DB 저장 실패: ${error.message}` }, { status: 500 });
  if (body?.test) {
    const r = await sendToSubjects([{ role, name, title: "알림이 켜졌어요", body: role === "admin" ? "대타 요청이 오면 알려 드릴게요" : `${name}님 일정 소식을 알려 드릴게요` }]);
    if (r.error) return Response.json({ error: r.error }, { status: 500 });
  }
  return Response.json({ ok: true });
}

export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  if (!body?.endpoint) return Response.json({ error: "endpoint가 없어요" }, { status: 400 });
  await db.from("push_subs").delete().eq("endpoint", body.endpoint);
  return Response.json({ ok: true });
}
