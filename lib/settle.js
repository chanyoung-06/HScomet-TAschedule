// 정산 미제출자에게 보낼 알림 목록 (month: "YYYY-MM", today: "YYYY-MM-DD")
const NO_PERSON = "인원 없음";

export function settleReminders(st, month, today) {
  const inactive = new Set(st.inactiveAssistants || []);
  const done = st.settleSubs?.[month] || {};
  const lessons = (st.lessons || []).filter((l) => String(l.date).startsWith(month));
  const names = new Set(lessons.flatMap((l) => l.assistants || []));
  Object.entries(st.allowances || {}).forEach(([n, arr]) => {
    if ((arr || []).some((a) => a.month === month)) names.add(n);
  });
  const m = Number(month.slice(5));
  const due = `${m === 12 ? 1 : m + 1}/9`;
  return [...names]
    .filter((n) => n && n !== NO_PERSON && !inactive.has(n) && !done[n])
    .map((n) => {
      const un = lessons.filter((l) => l.date <= today && (l.assistants || []).includes(n) && !(l.attendance || {})[n]).length;
      return {
        role: "assistant",
        name: n,
        title: `${m}월 정산 제출 요청`,
        body: `${due}까지 채팅방 전송 후 제출${un ? ` · 출근 미체크 ${un}건` : ""}`,
      };
    });
}

// 자동 알림용: 미제출 조교에게 바로 보내지 않고, 관리자(와 관리자로 지정된 조교)에게만 미제출 명단을 보냄
export function settleAdminSummary(st, month, today) {
  const missing = settleReminders(st, month, today).map((it) => it.name);
  if (!missing.length) return [];
  const m = Number(month.slice(5));
  const title = `${m}월 정산 미제출 ${missing.length}명`;
  const body = missing.join(", ");
  return [
    { role: "admin", name: "", title, body },
    ...(st.adminAssistants || []).map((name) => ({ role: "assistant", name, title, body })),
  ];
}
