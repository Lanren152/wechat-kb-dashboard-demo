async function renderMe(params = new URLSearchParams()) {
  const app = $("#app");
  const me = meIdentity();
  if (!me) {
    app.innerHTML = `
      <div class="page-head"><div><h2>我的档案</h2><p>选择自己在群里的身份，查看自己的发言、节奏、关系和观点。</p></div></div>
      <div class="card card-pad">${emptyState("还没有选择身份", "身份只保存在本浏览器，用于生成个人档案。", '<button class="btn primary" id="me-pick">选择我是谁</button>')}</div>`;
    $("#me-pick")?.addEventListener("click", openIdentityPicker);
    return;
  }
  let data;
  try {
    data = await api(`/api/profile?wxid=${encodeURIComponent(me.wxid)}`);
  } catch (error) {
    app.innerHTML = errorState(error);
    return;
  }
  if (data.error) {
    app.innerHTML = emptyState("没有找到这个成员", data.error, '<button class="btn primary" id="me-pick">重新选择</button>');
    $("#me-pick")?.addEventListener("click", openIdentityPicker);
    return;
  }
  const maxMonth = Math.max(1, ...data.monthly.map((item) => item.count));
  const monthly = data.monthly.map((item) => `<span class="bar" style="height:${Math.max(3, (item.count / maxMonth) * 100)}%" title="${escapeHtml(item.label)}：${fmtNumber(item.count)} 条"></span>`).join("");
  const maxHour = Math.max(1, ...data.hourly.map((item) => item.count));
  const hourly = data.hourly.map((item) => `<span class="bar" style="height:${Math.max(2, (item.count / maxHour) * 100)}%" title="${item.hour} 点：${fmtNumber(item.count)} 条"></span>`).join("");
  const maxWeekday = Math.max(1, ...data.weekdays.map((item) => item.count));
  const weekdays = data.weekdays.map((item) => `<span class="bar" style="height:${Math.max(2, (item.count / maxWeekday) * 100)}%" title="${escapeHtml(item.label)}：${fmtNumber(item.count)} 条"></span>`).join("");
  const dailyMap = new Map(data.daily.map((item) => [item.date, item.count]));
  const calendarDays = [];
  const lastDate = (data.last_time || "").slice(0, 10);
  if (lastDate) {
    const end = new Date(`${lastDate}T00:00:00`);
    for (let offset = 181; offset >= 0; offset -= 1) {
      const day = new Date(end);
      day.setDate(end.getDate() - offset);
      const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      calendarDays.push({ date: key, count: dailyMap.get(key) || 0 });
    }
  }
  const calendar = calendarDays.map((item) => `<span class="${item.count ? "on" : ""}" title="${escapeHtml(item.date)}：${fmtNumber(item.count)} 条"></span>`).join("");
  const words = data.top_words.length
    ? data.top_words.map((item) => `<span class="tag">${escapeHtml(item.term)} ${fmtNumber(item.count)}</span>`).join("")
    : '<span class="hint">发言还不够多</span>';
  const discussions = data.discussions.length
    ? data.discussions.map((item) => `<a href="#/discussions/${item.discussion_id}">${escapeHtml(item.title || `讨论 #${item.discussion_id}`)} · ${fmtNumber(item.message_count)} 条</a>`).join("")
    : '<span class="hint">还没有参与讨论</span>';
  const co = data.co_participants.length
    ? data.co_participants.map((item) => `<span>${escapeHtml(cleanSenderName(item.name, item.wxid))} · 同框 ${fmtNumber(item.discussions)} 个讨论</span>`).join("")
    : '<span class="hint">暂无共同讨论</span>';
  const quoteIn = data.quote_in.length
    ? data.quote_in.map((item) => `<span>${escapeHtml(cleanSenderName(item.name, item.wxid))} · ${fmtNumber(item.count)} 次</span>`).join("")
    : '<span class="hint">还没有人引用我</span>';
  const quoteOut = data.quote_out.length
    ? data.quote_out.map((item) => `<span>${escapeHtml(cleanSenderName(item.name, item.wxid))} · ${fmtNumber(item.count)} 次</span>`).join("")
    : '<span class="hint">我还没有引用别人</span>';
  const views = data.views.length
    ? data.views.map((item) => `<span class="tag">${escapeHtml(item.entity)} ${escapeHtml(item.direction)} ${fmtNumber(item.count)}</span>`).join("")
    : "";
  const claims = data.claims.length
    ? data.claims.map((item) => `<span class="tag">${escapeHtml(item.entity)} ${escapeHtml(item.stance)} ${fmtNumber(item.count)}</span>`).join("")
    : "";
  app.innerHTML = `
    <div class="page-head"><div><h2>${escapeHtml(data.name)} · 我的档案</h2><p>${escapeHtml(data.first_time || "")} 至 ${escapeHtml(data.last_time || "")}；身份只保存在本浏览器。</p></div><div class="page-actions"><button class="btn" id="me-change">换身份</button><a class="btn" href="#/chat?sender=${encodeURIComponent(data.wxid)}">只看我的聊天</a></div></div>
    <div class="profile-kpis">
      <div class="profile-kpi"><span>群内发言排名</span><strong>#${fmtNumber(data.rank)}</strong></div>
      <div class="profile-kpi"><span>消息</span><strong>${fmtNumber(data.messages)}</strong></div>
      <div class="profile-kpi"><span>字数</span><strong>${fmtNumber(data.chars)}</strong></div>
      <div class="profile-kpi"><span>总活跃天数</span><strong>${fmtNumber(data.active_days)} 天</strong></div>
      <div class="profile-kpi"><span>连续活跃天数</span><strong>${fmtNumber(data.day_streak)} 天</strong></div>
      <div class="profile-kpi"><span>被引用</span><strong>${fmtNumber(data.quoted)} 次</strong></div>
    </div>
    <div class="profile-grid">
      <section class="card profile-card"><div class="card-head"><div><h3>月度发言</h3><p>每根柱子是一个自然月</p></div></div><div class="profile-bars">${monthly}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>活跃日历</h3><p>最近 182 天，有发言的日子点亮</p></div></div><div class="profile-calendar">${calendar}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>时段分布</h3><p>0 点到 23 点</p></div></div><div class="profile-bars">${hourly}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>星期分布</h3><p>周日到周六</p></div></div><div class="profile-bars">${weekdays}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>高频词</h3><p>只统计我的正文</p></div></div><div class="topic-related">${words}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>常聊讨论</h3><p>按我在讨论里的发言数</p></div></div><div class="profile-list">${discussions}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>谁引用我</h3><p>明确引用关系</p></div></div><div class="profile-list">${quoteIn}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>我引用谁</h3><p>明确引用关系</p></div></div><div class="profile-list">${quoteOut}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>常一起出现</h3><p>同一讨论里的共同参与，不是直接对话</p></div></div><div class="profile-list">${co}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>我的观点</h3><p>规则候选，未确认</p></div></div><div class="topic-related">${views || claims || '<span class="hint">暂无实体观点</span>'}</div></section>
      <section class="card profile-card"><div class="card-head"><div><h3>最长发言</h3></div></div>${data.longest ? `<p class="answer-text">${fmtNumber(data.longest.chars)} 字 · ${escapeHtml(data.longest.time_str)}</p><p class="hint">${escapeHtml((data.longest.text || "").slice(0, 180))}</p><a class="link-btn" href="#/message/${escapeHtml(data.longest.server_id)}">查看原文</a>` : '<p class="hint">暂无</p>'}</section>
      <section class="card profile-card"><div class="card-head"><div><h3>最受关注的消息</h3><p>被我这条消息被别人引用最多</p></div></div>${data.most_quoted ? `<p class="answer-text">被引用 ${fmtNumber(data.most_quoted.count)} 次 · ${escapeHtml(data.most_quoted.time_str)}</p><p class="hint">${escapeHtml((data.most_quoted.text || "").slice(0, 180))}</p><a class="link-btn" href="#/message/${escapeHtml(data.most_quoted.server_id)}">查看原文</a>` : '<p class="hint">暂无</p>'}</section>
    </div>`;
  $("#me-change")?.addEventListener("click", openIdentityPicker);
}
