async function renderCompare(params = new URLSearchParams()) {
  const app = $("#app");
  const [peopleData, stats] = await Promise.all([
    api("/api/people?limit=500"),
    api("/api/analytics/people?limit=200"),
  ]);
  const people = (peopleData.items || []).filter((item) => !item.is_system);
  const rows = stats.items || [];
  if (!people.length) {
    app.innerHTML = emptyState("还没有人物", "先导入聊天记录。");
    return;
  }
  const me = meIdentity();
  const left = params.get("left") || (me && me.wxid) || people[0].wxid;
  const right = params.get("right") || (people.find((item) => item.wxid !== left) || {}).wxid || left;
  const byWxid = new Map(rows.map((item) => [item.wxid, item]));
  const options = people
    .map((item) => `<option value="${escapeHtml(item.wxid)}">${escapeHtml(cleanSenderName(item.sender_name, item.wxid))}</option>`)
    .join("");
  const leftData = byWxid.get(left) || {};
  const rightData = byWxid.get(right) || {};
  const metrics = [
    ["消息", "message_count", (v) => fmtNumber(v)],
    ["字数", "chars", (v) => fmtNumber(v)],
    ["平均每条", "avg_chars", (v) => v],
    ["总活跃天数", "active_days", (v) => `${fmtNumber(v)} 天`],
    ["连续活跃天数", "longest_day_streak", (v) => `${fmtNumber(v)} 天`],
    ["活跃率", "active_rate", (v) => `${Math.round((v || 0) * 100)}%`],
    ["日均消息", "messages_per_active_day", (v) => v],
    ["被引用", "quoted_count", (v) => fmtNumber(v)],
    ["引用别人", "quote_given", (v) => fmtNumber(v)],
    ["连续发言条数", "longest_streak", (v) => fmtNumber(v)],
    ["深夜发言", "night_count", (v) => fmtNumber(v)],
  ];
  app.innerHTML = `
    <div class="page-head"><div><h2>人物对比</h2><p>同一时间范围、同一口径并排看。发言多不等于观点质量高。</p></div><div class="page-actions"><a class="btn" href="#/people">回到人物</a></div></div>
    <form class="toolbar card" id="compare-form">
      <div class="field"><label for="compare-left">左边</label><select class="select" id="compare-left" name="left">${options}</select></div>
      <div class="field"><label for="compare-right">右边</label><select class="select" id="compare-right" name="right">${options}</select></div>
      <button class="btn primary" type="submit">对比</button>
    </form>
    <div class="table-wrap card"><table><thead><tr><th>指标</th><th>${escapeHtml(cleanSenderName(leftData.sender_name, left))}</th><th>${escapeHtml(cleanSenderName(rightData.sender_name, right))}</th></tr></thead><tbody>
      ${metrics.map(([label, key, format]) => `<tr><td>${label}</td><td>${format(leftData[key])}</td><td>${format(rightData[key])}</td></tr>`).join("")}
    </tbody></table></div>`;
  const leftSelect = $("#compare-left");
  const rightSelect = $("#compare-right");
  if (leftSelect) leftSelect.value = left;
  if (rightSelect) rightSelect.value = right;
  $("#compare-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = new URLSearchParams({ left: String(data.get("left") || ""), right: String(data.get("right") || "") });
    location.hash = `#/compare?${next.toString()}`;
  });
}
