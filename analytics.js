const ANALYTICS_TABS = [
  ["overview", "总览"],
  ["messages", "消息"],
  ["value", "价值候选"],
  ["people", "人物"],
  ["time", "时间"],
  ["keywords", "关键词"],
  ["interactions", "互动"],
  ["quality", "质量"],
  ["cold", "冷知识"],
];

function analyticsFilters(params) {
  const g = globalFilters();
  return {
    start: params.get("start") || g.start || "",
    end: params.get("end") || g.end || "",
    sender: params.get("sender") || g.sender || "",
    kinds: params.get("kinds") || g.kind || "",
  };
}

function analyticsHash(tab, filters = {}, extra = {}) {
  const params = new URLSearchParams();
  params.set("tab", tab);
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (value) params.set(key, value);
  }
  return `#/analytics?${params.toString()}`;
}

function ringGauge(label, pct, tone, note) {
  const value = Math.max(0, Math.min(100, Number(pct) || 0));
  const display = value === 100 ? "100" : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `<div class="ring-card card"><div class="ring" style="--p:${value.toFixed(2)};--ring-color:var(--${tone})"><span>${display}%</span></div><div><b>${escapeHtml(label)}</b><small>${escapeHtml(note)}</small></div></div>`;
}

function analyticsKpi(label, value, sub = "") {
  const icon = label.includes("人") ? "users" : label.includes("天") || label.includes("日期") ? "calendar" : label.includes("字") || label.includes("长度") ? "chart" : label.includes("引用") || label.includes("缺失") ? "layers" : "chat";
  const tone = icon === "users" ? "cyan" : icon === "calendar" ? "green" : icon === "layers" ? "ink" : "";
  return `<div class="stat card"><div class="stat-icon ${tone}" aria-hidden="true"><svg><use href="#i-${icon}"/></svg></div><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div><div class="stat-sub">${escapeHtml(sub)}</div></div>`;
}

function epochDate(epoch) {
  if (!epoch) return "—";
  return new Date(Number(epoch) * 1000).toLocaleDateString("zh-CN");
}

function barRows(items, labelKey, valueKey, options = {}) {
  const values = items.map((item) => Number(item[valueKey] || 0));
  const max = Math.max(1, ...values);
  return `<div class="bar-list">${items
    .map((item) => {
      const label = typeof labelKey === "function" ? labelKey(item) : item[labelKey];
      const value = typeof valueKey === "function" ? valueKey(item) : item[valueKey];
      const link = options.link ? options.link(item) : "";
      const body = `<span class="bar-label">${escapeHtml(label)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(2, (Number(value || 0) / max) * 100)}%"></span></span><span class="bar-value">${fmtNumber(value)}</span>`;
      return link ? `<a class="bar-row" href="${link}">${body}</a>` : `<div class="bar-row">${body}</div>`;
    })
    .join("")}</div>`;
}

function analyticsToolbar(tab, filters) {
  return `
    <form class="toolbar card" id="analytics-filters">
      <div class="field"><label for="an-sender">人物</label><input class="input" id="an-sender" name="sender" value="${escapeHtml(filters.sender)}" placeholder="名字或 wxid"></div>
      <div class="field"><label for="an-kinds">类型</label><select class="select" id="an-kinds" name="kinds">
        <option value="">全部类型</option>
        ${Object.entries(KIND_LABELS).map(([key, label]) => `<option value="${key}" ${filters.kinds === key ? "selected" : ""}>${label}</option>`).join("")}
      </select></div>
      <button class="btn primary" type="submit">应用筛选</button>
      <button class="btn" type="button" id="an-reset">清空</button>
      <details class="filter-more">
        <summary>日期范围</summary>
        <div class="filter-more-grid">
          <div class="field"><label for="an-start">开始日期</label><input class="input" id="an-start" name="start" type="date" value="${escapeHtml(filters.start)}"></div>
          <div class="field"><label for="an-end">结束日期</label><input class="input" id="an-end" name="end" type="date" value="${escapeHtml(filters.end)}"></div>
        </div>
      </details>
    </form>`;
}

function analyticsTabs(active, filters, term = "") {
  return `<div class="analysis-tabs" role="tablist">${ANALYTICS_TABS.map(
    ([key, label]) =>
      `<a role="tab" aria-selected="${key === active}" class="analysis-tab ${key === active ? "active" : ""}" href="${analyticsHash(key, filters, key === "keywords" && term ? { term } : {})}">${label}</a>`
  ).join("")}</div>`;
}

async function renderAnalytics(params = new URLSearchParams()) {
  const app = $("#app");
  const tab = params.get("tab") || "overview";
  const term = params.get("term") || "";
  const filters = analyticsFilters(params);
  app.innerHTML = `
    <div class="page-head"><div><h2>群聊数据分析中心</h2><p>消息、人物、时间、关键词、互动、质量，全部由本地程序计算。每个数字都能回到原始消息。</p></div><div class="page-actions"><span class="tag">本地计算 · 0 Token</span></div></div>
    ${analyticsToolbar(tab, filters)}
    ${analyticsTabs(tab, filters, term)}
    <div id="analysis-body"><div class="loading-panel"><div class="spinner"></div><p>正在计算本地统计</p></div></div>`;
  $("#analytics-filters")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    location.hash = analyticsHash(
      tab,
      {
        start: String(data.get("start") || ""),
        end: String(data.get("end") || ""),
        sender: String(data.get("sender") || ""),
        kinds: String(data.get("kinds") || ""),
      },
      tab === "keywords" && term ? { term } : {}
    );
  });
  $("#an-reset")?.addEventListener("click", () => {
    location.hash = analyticsHash(tab, {}, tab === "keywords" && term ? { term } : {});
  });
  const query = qs(filters);
  const body = $("#analysis-body");
  try {
    if (tab === "overview") await renderAnalyticsOverview(body, query);
    else if (tab === "messages") await renderAnalyticsMessages(body, query);
    else if (tab === "value") await renderAnalyticsValue(body);
    else if (tab === "people") await renderAnalyticsPeople(body, query, filters, params.get("sort") || "messages");
    else if (tab === "time") await renderAnalyticsTime(body, query);
    else if (tab === "keywords") await renderAnalyticsKeywords(body, filters, term, params.get("term_type") || "word", params.get("sort") || "total");
    else if (tab === "interactions") await renderAnalyticsInteractions(body);
    else if (tab === "quality") await renderAnalyticsQuality(body);
    else if (tab === "cold") await renderAnalyticsCold(body);
    else body.innerHTML = errorState(new Error("未知分析页"));
  } catch (error) {
    body.innerHTML = errorState(error);
  }
}

async function renderAnalyticsOverview(body, query) {
  const [stats, cold] = await Promise.all([api("/api/stats"), api("/api/analytics/cold-facts")]);
  const data = {
    ...stats,
    messages: stats.total_messages,
    chars: stats.text_chars,
    types: stats.kinds,
  };
  const maxType = Math.max(1, ...data.types.map((item) => item.count));
  body.innerHTML = `
    <div class="stat-grid" aria-label="消息概况">
      ${analyticsKpi("消息总数", fmtNumber(data.messages), `${data.first_time || ""} 至 ${data.last_time || ""}`)}
      ${analyticsKpi("活跃发送者", fmtNumber(data.senders), "按 wxid 统计")}
      ${analyticsKpi("活跃天数", fmtNumber(data.active_days), "有消息的日期")}
      ${analyticsKpi("文字量", fmtNumber(data.chars), "正文与占位符字符")}
    </div>
    <div class="dashboard-grid" style="margin-top:16px">
      <div class="stack">
        <section class="card card-pad"><div class="card-head"><div><h3>消息类型</h3><p>按 kind 统计，图片等媒体仍只有占位</p></div></div>
          <div class="bar-list">${data.types.map((item) => `<div class="bar-row"><span class="bar-label">${escapeHtml(kindLabel(item.kind))}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(2, item.count / maxType * 100)}%"></span></span><span class="bar-value">${fmtNumber(item.count)}</span></div>`).join("")}</div>
        </section>
        <section class="card card-pad"><div class="card-head"><div><h3>人物发言量</h3><p>发言次数和文字量分开看</p></div><a class="link-btn" href="${analyticsHash("people", {})}">完整排行</a></div>
          ${barRows(data.top_people, "sender_name", "message_count", { link: (item) => `#/chat?sender=${encodeURIComponent(item.wxid)}` })}
        </section>
      </div>
      <div class="stack">
        <section class="card card-pad"><div class="card-head"><div><h3>高频词</h3><p>词频、消息数、参与人数分开统计</p></div><a class="link-btn" href="${analyticsHash("keywords", {})}">完整排行</a></div>
          ${data.top_keywords.length ? barRows(data.top_keywords, "term", "total_count", { link: (item) => analyticsHash("keywords", {}, { term: item.term }) }) : emptyState("关键词索引未建立", "到数据管理或运行 rebuild-keywords。")}
        </section>
        <section class="card card-pad"><div class="card-head"><div><h3>群聊冷知识</h3><p>纯统计，打开就有东西看</p></div><a class="link-btn" href="${analyticsHash("cold", {})}">更多</a></div>
          <div class="detail-list">
            ${cold.longest_message ? `<div class="detail-list-item">最长消息：${fmtNumber(cold.longest_message.chars)} 字 · ${escapeHtml(cold.longest_message.sender_name)}<small>${escapeHtml(cold.longest_message.time_str)}</small></div>` : ""}
            ${cold.night_owl ? `<div class="detail-list-item">深夜活跃王：${escapeHtml(cold.night_owl.sender_name)} · ${fmtNumber(cold.night_owl.count)} 条<small>0 点至 6 点</small></div>` : ""}
            ${cold.most_quoted ? `<div class="detail-list-item">最受关注消息：被引用 ${fmtNumber(cold.most_quoted.count)} 次<small>${escapeHtml(cold.most_quoted.sender_name)} · ${escapeHtml(cold.most_quoted.time_str)}</small></div>` : ""}
          </div>
        </section>
      </div>
    </div>`;
}

async function renderAnalyticsMessages(body, query) {
  const data = await api(`/api/analytics/messages${query}`);
  body.innerHTML = `
    <div class="stat-grid">
      ${analyticsKpi("消息", fmtNumber(data.total), `平均 ${data.avg_chars} 字`)}
      ${analyticsKpi("中位长度", fmtNumber(data.median_chars), "字符数")}
      ${analyticsKpi("100 字以上", fmtNumber(data.long_100), `200 字以上 ${fmtNumber(data.long_200)}`)}
      ${analyticsKpi("引用/链接/数字", `${fmtNumber(data.top_quoted.length)} / ${fmtNumber(data.special.links)} / ${fmtNumber(data.special.with_digits)}`, "含链接或数字的消息")}
    </div>
    <div class="dashboard-grid" style="margin-top:16px">
      <div class="stack">
        <section class="card card-pad"><div class="card-head"><div><h3>月度消息量</h3><p>按自然月聚合，最近 12 个月</p></div></div>
          ${barRows((data.monthly || []).slice(-12), "label", "count")}
        </section>
        <section class="card card-pad"><div class="card-head"><div><h3>消息长度分布</h3><p>字符数，不含引用快照</p></div></div>
          ${barRows(data.length_buckets, "label", "count")}
        </section>
        <section class="card card-pad"><div class="card-head"><div><h3>最长消息</h3><p>点击打开原文与上下文</p></div></div>
          <div class="result-list">${data.top_long.map((item) => `<div class="result-card" style="box-shadow:none;border:1px solid var(--line)"><div class="result-head"><span class="result-sender">${escapeHtml(item.sender_name)}</span><span class="result-time">${escapeHtml(item.time_str)}</span></div><div class="result-text">${escapeHtml((item.text || "").slice(0, 300))}${(item.text || "").length > 300 ? "…" : ""}</div><div class="result-foot"><span>${fmtNumber(item.chars)} 字</span><button class="link-btn" data-open-message="${escapeHtml(item.server_id)}">查看原文</button></div></div>`).join("")}</div>
        </section>
      </div>
      <div class="stack">
        <section class="card card-pad"><div class="card-head"><div><h3>被引用最多</h3><p>明确引用关系</p></div></div>
          ${data.top_quoted.length ? data.top_quoted.map((item) => `<div class="recent-item"><div class="avatar">${escapeHtml(senderInitial(item.sender_name))}</div><div><div class="recent-text">${escapeHtml((item.text || "").slice(0, 80))}</div><div class="recent-meta"><span>${escapeHtml(item.sender_name)}</span><span>${escapeHtml(item.time_str)}</span></div></div><span class="person-count">${fmtNumber(item.quote_count)}</span></div>`).join("") : emptyState("暂无引用", "当前筛选范围内没有解析到引用。")}
        </section>
        <section class="card card-pad"><div class="card-head"><div><h3>特殊内容</h3><p>链接、问句、感叹句、数字、表情</p></div></div>
          <div class="detail-list">
            <div class="detail-list-item">含链接：${fmtNumber(data.special.links)} 条<small>只按 URL 文本匹配</small></div>
            <div class="detail-list-item">疑问句：${fmtNumber(data.special.questions)} 条<small>按问号匹配</small></div>
            <div class="detail-list-item">感叹句：${fmtNumber(data.special.exclamations)} 条<small>按感叹号匹配</small></div>
            <div class="detail-list-item">含数字：${fmtNumber(data.special.with_digits)} 条<small>按数字字符匹配</small></div>
            <div class="detail-list-item">动画表情：${fmtNumber(data.special.emoji)} 条<small>kind=emoji</small></div>
          </div>
        </section>
      </div>
    </div>`;
}

async function renderAnalyticsValue(body) {
  const data = await api("/api/analytics/value-candidates?limit=50");
  body.innerHTML = `
    <div class="page-head" style="margin-bottom:14px"><div><h3 style="margin:0;font-size:16px">高价值消息候选</h3><p style="margin:6px 0 0;color:var(--muted);font-size:12px">按长文、数字、链接、被引用、问句做确定性打分。这里只给候选，不判断知识价值。</p></div><a class="btn" href="/api/analytics/export?dataset=value">导出 CSV</a></div>
    <div class="result-list">${data.items.map((item) => `<article class="result-card card"><div class="result-head"><span class="result-sender">${escapeHtml(cleanSenderName(item.sender_name, item.sender_wxid))}</span><span class="result-time">${escapeHtml(item.time_str)}</span></div><div class="result-text">${escapeHtml((item.text || "").slice(0, 360))}${(item.text || "").length > 360 ? "…" : ""}</div><div class="result-foot">${item.reasons.map((reason) => `<span class="tag">${escapeHtml(reason)}</span>`).join("")}<span>score ${fmtNumber(item.score)}</span><span class="result-actions"><button class="link-btn" data-open-message="${escapeHtml(item.server_id)}">查看原文</button></span></div></article>`).join("")}</div>`;
}


async function renderAnalyticsPeople(body, query, filters, sort) {
  const data = await api(`/api/analytics/people${query}${query ? "&" : "?"}sort=${encodeURIComponent(sort)}&limit=100`);
  const items = data.items || [];
  const sortOptions = [["messages", "发言数"], ["chars", "总字数"], ["avg_chars", "平均每条"], ["active_days", "总活跃天数"], ["day_streak", "连续活跃天数"], ["active_rate", "活跃率"], ["quoted", "被引用"], ["questions", "提问"], ["links", "链接"], ["streak", "连续发言条数"]];
  body.innerHTML = `
    <section class="card card-pad" style="margin-bottom:14px"><div class="card-head"><div><h3>人物排行</h3><p>发言次数和文字量分开，避免把短消息刷屏当贡献</p></div><div class="result-foot"><a class="btn" href="/api/analytics/export?dataset=people${query ? "&" + query.slice(1) : ""}">导出 CSV</a><select class="select" id="people-sort">${sortOptions.map(([key, label]) => `<option value="${key}" ${sort === key ? "selected" : ""}>${label}</option>`).join("")}</select></div></div></section>
    <div class="table-wrap card"><table><thead><tr><th>#</th><th>人物</th><th>消息</th><th>字数</th><th>平均/条</th><th>总活跃天</th><th>连续天</th><th>活跃率</th><th>日均消息</th><th>深夜</th><th>提问</th><th>被引用</th><th>连发</th></tr></thead><tbody>
      ${items.map((item, index) => `<tr><td>${index + 1}</td><td><span class="table-person"><span class="table-avatar" aria-hidden="true">${escapeHtml(senderInitial(item.sender_name))}</span><a class="link-btn" href="#/chat?sender=${encodeURIComponent(item.wxid)}">${escapeHtml(cleanSenderName(item.sender_name, item.wxid))}</a></span></td><td>${fmtNumber(item.message_count)}</td><td>${fmtNumber(item.chars)}</td><td>${item.avg_chars}</td><td>${fmtNumber(item.active_days)}</td><td>${fmtNumber(item.longest_day_streak)}</td><td>${Math.round((item.active_rate || 0) * 100)}%</td><td>${item.messages_per_active_day}</td><td>${fmtNumber(item.night_count)}</td><td>${fmtNumber(item.question_count)}</td><td>${fmtNumber(item.quoted_count)}</td><td>${fmtNumber(item.longest_streak)}</td></tr>`).join("")}
    </tbody></table></div>`;
  $("#people-sort")?.addEventListener("change", (event) => {
    location.hash = analyticsHash("people", filters, { sort: event.target.value });
  });
}

async function renderAnalyticsTime(body, query) {
  const data = await api(`/api/analytics/time${query}`);
  const maxHour = Math.max(1, ...data.hours.map((item) => item.count));
  const maxWeekday = Math.max(1, ...data.weekdays.map((item) => item.count));
  const maxHeat = Math.max(1, ...data.heatmap.flat());
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
  const weekdayNames = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  body.innerHTML = `
    <div class="dashboard-grid">
      <section class="card card-pad"><div class="card-head"><div><h3>24 小时活跃</h3><p>当前筛选范围</p></div></div>
        <div class="chart">${data.hours.map((item) => `<div class="chart-col"><span class="chart-value">${fmtNumber(item.count)}</span><div class="chart-bar-wrap"><div class="chart-bar" style="height:${Math.max(2, item.count / maxHour * 100)}%"></div></div><span class="chart-label">${item.hour}</span></div>`).join("")}</div>
      </section>
      <section class="card card-pad"><div class="card-head"><div><h3>星期分布</h3><p>按周一至周日</p></div></div>
        <div class="bar-list">${weekdayOrder.map((wd, index) => `<div class="bar-row"><span class="bar-label">${weekdayNames[index]}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(2, data.weekdays[wd].count / maxWeekday * 100)}%"></span></span><span class="bar-value">${fmtNumber(data.weekdays[wd].count)}</span></div>`).join("")}</div>
      </section>
    </div>
    <section class="card card-pad" style="margin-top:16px"><div class="card-head"><div><h3>星期 × 小时热力图</h3><p>颜色越深，消息越多；按小时聚合</p></div></div>
      <div class="heatmap-wrap"><div class="heatmap"><div class="heatmap-cell heatmap-label"></div>${Array.from({ length: 24 }, (_, hour) => `<div class="heatmap-cell heatmap-label">${hour}</div>`).join("")}${weekdayOrder.map((wd, index) => `<div class="heatmap-cell heatmap-label">${weekdayNames[index]}</div>${Array.from({ length: 24 }, (_, hour) => { const value = data.heatmap[wd][hour]; return `<div class="heatmap-cell" title="${weekdayNames[index]} ${hour}:00 · ${value} 条" style="background:rgba(36,87,214,${Math.max(0.04, value / maxHeat * 0.92)})"></div>`; }).join("")}`).join("")}</div></div>
    </section>
    <div class="dashboard-grid" style="margin-top:16px">
      <section class="card card-pad"><div class="card-head"><div><h3>峰值日期</h3></div></div><div class="detail-list">${data.top_days.map((item) => `<div class="detail-list-item">${escapeHtml(item.date)} · ${fmtNumber(item.count)} 条</div>`).join("")}</div></section>
      <section class="card card-pad"><div class="card-head"><div><h3>讨论爆发</h3><p>日均值 +2 个标准差以上</p></div></div><div class="detail-list">${data.bursts.length ? data.bursts.map((item) => `<div class="detail-list-item">${escapeHtml(item.date)} · ${fmtNumber(item.count)} 条<small>z=${item.z}</small></div>`).join("") : emptyState("没有明显爆发", "当前筛选范围内日消息量比较平稳。")}</div></section>
    </div>`;
}

async function renderAnalyticsKeywords(body, filters, term, termType, sort) {
  if (term) {
    const detail = await api(`/api/analytics/keywords/${encodeURIComponent(term)}`);
    const maxDaily = Math.max(1, ...detail.daily.map((item) => item.count));
    body.innerHTML = `
      <div class="page-actions" style="margin-bottom:12px"><a class="btn" href="${analyticsHash("keywords", filters, { term_type: termType, sort })}">返回关键词排行</a><a class="btn" href="#/search?q=${encodeURIComponent(term)}">搜索原文</a></div>
      <div class="stat-grid">${analyticsKpi("关键词", term, detail.stats ? `类型 ${detail.stats.term_type}` : "未建立索引")}
      ${analyticsKpi("出现次数", fmtNumber(detail.stats?.total_count || 0), "总词频")}
      ${analyticsKpi("涉及消息", fmtNumber(detail.stats?.message_count || 0), "包含该词的消息")}
      ${analyticsKpi("参与人数", fmtNumber(detail.stats?.people_count || 0), "不同 wxid")}</div>
      <div class="dashboard-grid" style="margin-top:16px">
        <section class="card card-pad"><div class="card-head"><div><h3>时间趋势</h3><p>按天出现次数</p></div></div><div class="chart">${detail.daily.map((item) => `<div class="chart-col"><span class="chart-value">${fmtNumber(item.count)}</span><div class="chart-bar-wrap"><div class="chart-bar" style="height:${Math.max(2, item.count / maxDaily * 100)}%"></div></div><span class="chart-label">${escapeHtml(item.date.slice(5))}</span></div>`).join("")}</div></section>
        <section class="card card-pad"><div class="card-head"><div><h3>相关词</h3><p>同一批消息中的共现词</p></div></div><div class="detail-list">${detail.related.map((item) => `<div class="detail-list-item">${escapeHtml(item.term)} · ${fmtNumber(item.count)} 次<small>${escapeHtml(item.term_type)}</small></div>`).join("")}</div></section>
      </div>
      <section class="card card-pad" style="margin-top:16px"><div class="card-head"><div><h3>参与者</h3></div></div><div class="result-foot">${detail.people.map((item) => `<a class="tag" href="#/chat?sender=${encodeURIComponent(item.wxid)}">${escapeHtml(cleanSenderName(item.sender_name, item.wxid))} · ${fmtNumber(item.count)}</a>`).join("")}</div></section>`;
    return;
  }
  const data = await api(`/api/analytics/keywords?term_type=${encodeURIComponent(termType)}&sort=${encodeURIComponent(sort)}&limit=100`);
  const typeOptions = [["word", "词"], ["char", "单字"], ["bigram", "双字"], ["trigram", "三字"], ["fourgram", "四字"]];
  body.innerHTML = `
    <section class="card card-pad" style="margin-bottom:14px"><div class="card-head"><div><h3>关键词排行</h3><p>词频、消息数、参与人数分开；点击进入趋势和共现</p></div><div class="result-foot"><a class="btn" href="/api/analytics/export?dataset=keywords">导出 CSV</a><select class="select" id="kw-type">${typeOptions.map(([key, label]) => `<option value="${key}" ${termType === key ? "selected" : ""}>${label}</option>`).join("")}</select><select class="select" id="kw-sort"><option value="total" ${sort === "total" ? "selected" : ""}>按词频</option><option value="messages" ${sort === "messages" ? "selected" : ""}>按消息数</option><option value="people" ${sort === "people" ? "selected" : ""}>按人数</option></select></div></div></div>
      ${data.needs_build ? emptyState("关键词索引还没建立", "运行 python -m kb.cli rebuild-keywords，或在数据管理里重建。") : `<div class="table-wrap"><table><thead><tr><th>#</th><th>关键词</th><th>词频</th><th>消息数</th><th>人数</th><th>首次</th><th>最近</th></tr></thead><tbody>${data.items.map((item, index) => `<tr><td>${index + 1}</td><td><a class="link-btn" href="${analyticsHash("keywords", filters, { term: item.term, term_type: termType, sort })}">${escapeHtml(item.term)}</a></td><td>${fmtNumber(item.total_count)}</td><td>${fmtNumber(item.message_count)}</td><td>${fmtNumber(item.people_count)}</td><td>${escapeHtml(epochDate(item.first_time))}</td><td>${escapeHtml(epochDate(item.last_time))}</td></tr>`).join("")}</tbody></table></div>`}
    </section>`;
  $("#kw-type")?.addEventListener("change", (event) => { location.hash = analyticsHash("keywords", filters, { term_type: event.target.value, sort }); });
  $("#kw-sort")?.addEventListener("change", (event) => { location.hash = analyticsHash("keywords", filters, { term_type: termType, sort: event.target.value }); });
}

async function renderAnalyticsInteractions(body) {
  const data = await api("/api/analytics/interactions");
  const edges = (data.quote_edges || []).slice(0, 15);
  const nodes = [];
  edges.forEach((edge) => {
    for (const key of ["source_wxid", "target_wxid"]) {
      if (!nodes.some((node) => node.wxid === edge[key])) {
        nodes.push({ wxid: edge[key], name: key === "source_wxid" ? edge.source_name : edge.target_name });
      }
    }
  });
  const width = 680;
  const height = Math.max(300, nodes.length * 26);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) / 2 - 60;
  const positions = new Map(nodes.map((node, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(1, nodes.length) - Math.PI / 2;
    return [node.wxid, { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius, name: node.name }];
  }));
  const maxCount = Math.max(1, ...edges.map((edge) => edge.count));
  const lines = edges.map((edge) => {
    const a = positions.get(edge.source_wxid);
    const b = positions.get(edge.target_wxid);
    if (!a || !b) return "";
    return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke-width="${(1 + edge.count / maxCount * 3).toFixed(1)}"><title>${escapeHtml(edge.source_name)} → ${escapeHtml(edge.target_name)}：${edge.count} 次</title></line>`;
  }).join("");
  const points = [...positions.entries()].map(([wxid, pos]) => `<g><circle cx="${pos.x.toFixed(1)}" cy="${pos.y.toFixed(1)}" r="5"></circle><text x="${(pos.x + 8).toFixed(1)}" y="${(pos.y + 4).toFixed(1)}">${escapeHtml(cleanSenderName(pos.name, wxid).slice(0, 6))}</text></g>`).join("");
  const graph = nodes.length
    ? `<section class="card card-pad" style="margin-bottom:16px"><div class="card-head"><div><h3>引用关系图</h3><p>只连明确引用；线越粗引用越多，悬停看次数</p></div></div><div class="interaction-graph"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="引用关系图">${lines}${points}</svg></div></section>`
    : "";
  body.innerHTML = `${graph}
    <div class="dashboard-grid">
      <section class="card card-pad"><div class="card-head"><div><h3>引用关系</h3><p>只统计明确引用，不把时间接近当互动</p></div></div><div class="table-wrap"><table><thead><tr><th>发起者</th><th>被引用者</th><th>次数</th></tr></thead><tbody>${data.quote_edges.map((item) => `<tr><td>${escapeHtml(item.source_name)}</td><td>${escapeHtml(item.target_name)}</td><td>${fmtNumber(item.count)}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="card card-pad"><div class="card-head"><div><h3>讨论发起者</h3><p>按讨论片段首条消息统计</p></div></div><div class="detail-list">${data.discussion_initiators.map((item) => `<div class="detail-list-item">${escapeHtml(cleanSenderName(item.sender_name, item.wxid))} · ${fmtNumber(item.discussions)} 个讨论</div>`).join("")}</div></section>
    </div>
    <section class="card card-pad" style="margin-top:16px"><div class="card-head"><div><h3>共同参与</h3><p>同一讨论片段中的共同出现，属于算法推测，不是明确回复</p></div></div><div class="table-wrap"><table><thead><tr><th>人物 A</th><th>人物 B</th><th>共同讨论</th></tr></thead><tbody>${data.co_participation.map((item) => `<tr><td>${escapeHtml(item.left_name || item.left_wxid)}</td><td>${escapeHtml(item.right_name || item.right_wxid)}</td><td>${fmtNumber(item.discussions)}</td></tr>`).join("")}</tbody></table></div></section>`;
}

async function renderAnalyticsQuality(body) {
  const data = await api("/api/analytics/quality");
  body.innerHTML = `
    <div class="ring-grid">
      ${ringGauge("FTS 覆盖", data.fts_coverage * 100, "blue", `${fmtNumber(data.fts_rows)} 行索引`)}
      ${ringGauge("引用匹配", data.quote_match_rate * 100, "green", `${fmtNumber(data.resolved_quotes)} / ${fmtNumber(data.quotes)}`)}
      ${ringGauge("发送者完整", (1 - data.missing_sender / Math.max(1, data.messages)) * 100, "ink", `${fmtNumber(data.missing_sender)} 条缺失`)}
    </div>
    <div class="data-grid" style="margin-top:16px">
      <section class="card card-pad"><div class="card-head"><div><h3>导入批次</h3></div></div><div class="table-wrap"><table><thead><tr><th>批次</th><th>消息</th><th>开始</th><th>结束</th><th>状态</th></tr></thead><tbody>${data.batches.map((item) => `<tr><td>#${item.id}</td><td>${fmtNumber(item.message_count)}</td><td>${escapeHtml(epochDate(item.range_start))}</td><td>${escapeHtml(epochDate(item.range_end))}</td><td>${escapeHtml(item.status)}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="card card-pad"><div class="card-head"><div><h3>完整性与媒体</h3></div></div><div class="detail-list">
        <div class="detail-list-item">转发嵌套：${fmtNumber(data.forward_messages)} 条<small>${fmtNumber(data.forward_covered)} / ${fmtNumber(data.forward_parents)} 条转发已展开，完整度 ${Math.round((data.forward_completeness || 0) * 100)}%</small></div>
        <div class="detail-list-item">内容冲突：${fmtNumber(data.conflicts)} 条</div>
        <div class="detail-list-item">疑似重复：${fmtNumber(data.duplicate_groups)} 组 · ${fmtNumber(data.duplicate_messages)} 条<small>不自动删除，交由人工判断</small></div>
        <div class="detail-list-item">消息版本：${fmtNumber(data.message_versions)} 条</div>
        <div class="detail-list-item">媒体占位：${fmtNumber(data.media_skipped)} 条<small>实际媒体未导出</small></div>
        <div class="detail-list-item">关键词索引：${data.keyword_build ? `${fmtNumber(data.keyword_build.keyword_rows)} 行 · ${escapeHtml(data.keyword_build.built_at)}` : "未建立"}</div>
      </div><div class="status-line"><button class="btn" id="rebuild-keywords-page">重建关键词索引</button></div></section>
    </div>`;
  $("#rebuild-keywords-page")?.addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    event.currentTarget.textContent = "重建中";
    try {
      const result = await api("/api/admin/rebuild-keywords", { method: "POST" });
      toast(`关键词索引完成：${result.keyword_rows} 行`);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      event.currentTarget.disabled = false;
      event.currentTarget.textContent = "重建关键词索引";
    }
  });
}

async function renderAnalyticsCold(body) {
  const data = await api("/api/analytics/cold-facts");
  const items = [
    ["最长消息", data.longest_message ? `${fmtNumber(data.longest_message.chars)} 字 · ${data.longest_message.sender_name}` : "暂无"],
    ["深夜活跃王", data.night_owl ? `${data.night_owl.sender_name} · ${fmtNumber(data.night_owl.count)} 条` : "暂无"],
    ["最活跃日期", data.top_day ? `${data.top_day.date} · ${fmtNumber(data.top_day.count)} 条` : "暂无"],
    ["最活跃小时", data.top_hour ? `${data.top_hour.hour}:00 · ${fmtNumber(data.top_hour.count)} 条` : "暂无"],
    ["最受关注消息", data.most_quoted ? `被引用 ${fmtNumber(data.most_quoted.count)} 次` : "暂无"],
    ["最长讨论", data.longest_discussion ? `${data.longest_discussion.title} · ${Math.round(data.longest_discussion.seconds / 60)} 分钟` : "暂无"],
    ["最长连续发言", data.longest_streak ? `${data.longest_streak.sender_name} · ${fmtNumber(data.longest_streak.count)} 条` : "暂无"],
    ["链接分享", data.link_senders?.length ? `${data.link_senders[0].sender_name} · ${fmtNumber(data.link_senders[0].count)} 条` : "暂无"],
    ["最高频词", data.top_keyword ? `${data.top_keyword.term} · ${fmtNumber(data.top_keyword.total_count)} 次` : "暂无"],
  ];
  body.innerHTML = `<div class="people-grid">${items.map(([label, value]) => `<div class="person-card card"><div><div class="person-name">${escapeHtml(label)}</div><div class="person-meta">${escapeHtml(value)}</div></div></div>`).join("")}</div>`;
}
