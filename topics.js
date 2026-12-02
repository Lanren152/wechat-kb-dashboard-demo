async function renderTopics(params = new URLSearchParams()) {
  const app = $("#app");
  const month = params.get("month") || "";
  const data = await api(`/api/topics${qs({ month: month || undefined, days: month ? undefined : 7, limit: 12 })}`);
  const items = data.items || [];
  const months = data.months || [];
  const options = [`<option value="">最近 7 天</option>`]
    .concat(months.map((item) => `<option value="${escapeHtml(item.month)}" ${item.month === month ? "selected" : ""}>${escapeHtml(item.month)} · ${fmtNumber(item.messages)} 条</option>`))
    .join("");
  const cards = items.length
    ? items.map((item) => `
      <article class="topic-card card card-pad">
        <div class="topic-head"><h3>${escapeHtml(item.label)}</h3><span class="tag">${fmtNumber(item.messages)} 条</span></div>
        <p class="topic-meta">${fmtNumber(item.discussions)} 个讨论 · ${fmtNumber(item.people)} 人参与 · ${escapeHtml((item.start || "").slice(0, 10))} 至 ${escapeHtml((item.end || "").slice(0, 10))}</p>
        <div class="topic-related">${(item.related || []).map((term) => `<span class="tag">${escapeHtml(term.term)}</span>`).join("")}</div>
        <div class="topic-links">${(item.top_discussions || []).map((disc) => `<a class="link-btn" href="${escapeHtml(disc.web_url)}">${escapeHtml(disc.title || `讨论 #${disc.discussion_id}`)} · ${fmtNumber(disc.messages)} 条</a>`).join("")}</div>
      </article>`).join("")
    : emptyState("这个范围没有话题", "换一个月，或先导入聊天记录。");
  app.innerHTML = `
    <div class="page-head"><div><h2>专题知识</h2><p>按高频词聚合的话题索引，标签不是人工命名；点进讨论核对原文。</p></div><div class="page-actions"><span class="tag">本地计算 · 0 Token</span></div></div>
    <form class="toolbar card" id="topic-filter"><div class="field"><label for="topic-month">时间范围</label><select class="select" id="topic-month" name="month">${options}</select></div><button class="btn primary" type="submit">查看话题</button></form>
    <div class="topic-grid">${cards}</div>`;
  $("#topic-filter")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("month") || "");
    location.hash = value ? `#/topics?month=${encodeURIComponent(value)}` : "#/topics";
  });
}
