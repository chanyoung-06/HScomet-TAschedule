import { sendToSubjects } from "@/lib/push";

// 사이트에서 일정이 바뀌었을 때 호출: { items: [{ role, name, title, body }] }
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const items = (Array.isArray(body?.items) ? body.items : [])
    .slice(0, 50)
    .map((it) => ({
      role: it?.role === "admin" ? "admin" : "assistant",
      name: String(it?.name || "").slice(0, 40),
      title: String(it?.title || "").slice(0, 80),
      body: String(it?.body || "").slice(0, 600),
    }))
    .filter((it) => it.title && (it.role === "admin" || it.name));
  if (!items.length) return Response.json({ sent: 0 });
  const r = await sendToSubjects(items);
  return Response.json(r, { status: r.error ? 500 : 200 });
}
