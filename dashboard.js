function dashCompact(value) {
  const number = Number(value || 0);
  if (number >= 100000000) return `${(number / 100000000).toFixed(1)} 亿`;
  if (number >= 10000) return `${(number / 10000).toFixed(1)} 万`;
  return fmtNumber(number);
}

function updateChrome(stats) {
  if (!stats || !stats.group) return;
  const brand = $("#brand-group");
  if (brand) brand.textContent = stats.group.name;
  const context = $("#topbar-context");
  if (context) context.textContent = `${stats.group.name} · ${fmtDate(stats.first_time)} 至 ${fmtDate(stats.last_time)}`;
}

function dashRank(items, valueKey, nameKey, limit = 5) {
  const max = Math.max(1, ...items.map((item) => Number(item[valueKey] || 0)));
  return `<div class="rank-list">${items.slice(0, limit).map((item, index) => {
    const name = nameKey === "sender_name" ? cleanSenderName(item.sender_name, item.wxid) : item[nameKey];
    const link = nameKey === "sender_name" ? `#/chat?sender=${encodeURIComponent(item.wxid)}` : "";
    const body = `<span class="rank-index">${index + 1}</span>${nameKey === "sender_name" ? `<span class="rank-avatar" aria-hidden="true">${escapeHtml(senderInitial(name))}</span>` : ""}<span class="rank-main"><span class="rank-name">${escapeHtml(name)}</span><span class="rank-bar"><span style="width:${Math.max(3, Number(item[valueKey] || 0) / max * 100)}%"></span></span></span><span class="rank-value">${valueKey === "chars" ? dashCompact(item[valueKey]) : fmtNumber(item[valueKey])}</span>`;
    return link ? `<a class="rank-item" href="${link}">${body}</a>` : `<div class="rank-item">${body}</div>`;
  }).join("")}</div>`;
}

function dashSparkline(days, field = "count") {
  const points = (days || []).slice(-14);
  if (points.length < 2) return "";
  const max = Math.max(1, ...points.map((item) => Number(item[field] || 0)));
  const width = 92;
  const height = 28;
  const step = width / Math.max(1, points.length - 1);
  const line = points.map((item, index) => `${index ? "L" : "M"}${(index * step).toFixed(1)},${(height - Number(item[field] || 0) / max * (height - 4) - 2).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path d="${line}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function dashTrend(days, range = 30) {
  const points = (days || []).slice(-range);
  if (points.length < 2) return `<div class="trend-empty">当前范围不足以绘制趋势</div>`;
  const width = 620;
  const height = 210;
  const left = 48;
  const right = 18;
  const top = 30;
  const bottom = 30;
  const max = Math.max(1, ...points.map((item) => Number(item.count || 0)));
  const step = (width - left - right) / Math.max(1, points.length - 1);
  const coords = points.map((item, index) => {
    const x = left + index * step;
    const y = top + (1 - Number(item.count || 0) / max) * (height - top - bottom);
    return { x, y, item };
  });
  const line = coords.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${height - bottom} L${coords[0].x.toFixed(1)},${height - bottom} Z`;
  const labelIndexes = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const ticks = [max, Math.round(max / 2), 0];
  const hitPoints = coords.map((point) =>
    `<a href="#/chat?start=${encodeURIComponent(point.item.date)}&end=${encodeURIComponent(point.item.date)}" aria-label="${escapeHtml(point.item.date)}，${fmtNumber(point.item.count)} 条消息"><circle class="point-hit" cx="${point.x}" cy="${point.y}" r="9"><title>${escapeHtml(point.item.date)} · ${fmtNumber(point.item.count)} 条</title></circle></a>`
  ).join("");
  return `<svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="最近 ${points.length} 个活跃日的消息趋势，可点击数据点查看当天消息">
    <defs><linearGradient id="trendArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2878e8" stop-opacity="0.18"/><stop offset="1" stop-color="#2878e8" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map((tick, index) => {
      const y = top + (height - top - bottom) * (index / 2);
      return `<line class="grid-line" x1="${left}" x2="${width - right}" y1="${y}" y2="${y}"/><text x="${left - 8}" y="${y + 3}" text-anchor="end">${fmtNumber(tick)}</text>`;
    }).join("")}
    <text x="${width - right}" y="14" text-anchor="end">条 / 日</text>
    <path class="area" d="${area}"/><path class="line" d="${line}"/>
    ${hitPoints}
    <circle class="point" cx="${coords[coords.length - 1].x}" cy="${coords[coords.length - 1].y}" r="4"/>
    ${labelIndexes.map((index) => `<text x="${coords[index].x}" y="${height - 8}" text-anchor="${index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}">${escapeHtml(points[index].date.slice(5))}</text>`).join("")}
  </svg>`;
}

function dashDonut(kinds) {
  const total = kinds.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const sorted = [...kinds].sort((a, b) => Number(b.count) - Number(a.count));
  const top = sorted.slice(0, 4);
  const rest = sorted.slice(4).reduce((sum, item) => sum + Number(item.count || 0), 0);
  if (rest) top.push({ kind: "其他", count: rest });
  const colors = ["#2878e8", "#18afc0", "#18a66a", "#e96969", "#9aacc7"];
  let cursor = 0;
  const segments = top.map((item, index) => {
    const start = cursor;
    cursor += total ? Number(item.count || 0) / total * 100 : 0;
    return `${colors[index]} ${start}% ${cursor}%`;
  }).join(", ");
  return `<div class="donut-layout"><div class="donut" style="background:conic-gradient(${segments})" role="img" aria-label="消息类型分布"><div class="donut-center"><b>${fmtNumber(total)}</b><small>总消息</small></div></div><div class="legend">${top.map((item, index) => `<div class="legend-row"><span class="legend-dot" style="background:${colors[index]}"></span><span class="legend-name">${escapeHtml(kindLabel(item.kind))}</span><span class="legend-value">${total ? (Number(item.count) / total * 100).toFixed(1) : 0}%</span></div>`).join("")}</div></div>`;
}

function dashHeatmap(heatmap) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const names = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  const max = Math.max(1, ...(heatmap || []).flat());
  const rows = order.map((wd, index) => `<span class="hm-label">${names[index]}</span>${Array.from({ length: 24 }, (_, hour) => {
    const value = (heatmap?.[wd]?.[hour] || 0);
    return `<span class="hm-cell" title="${names[index]} ${hour}:00 · ${value} 条" style="background:rgba(40,120,232,${Math.max(0.04, value / max * 0.9)})"></span>`;
  }).join("")}`).join("");
  return `<a class="heatmap-link" href="#/analytics?tab=time" aria-label="打开时间分析"><div class="heatmap-mini">${rows}</div><div class="heatmap-caption"><span>少</span><span>0 时</span><span>12 时</span><span>23 时</span><span>多</span></div></a>`;
}

async function renderDashboard() {
  const app = $("#app");
  const stats = await api("/api/stats");
  if (stats.empty) {
    app.innerHTML = emptyState("还没有导入聊天记录", "先到数据管理导入 Moect JSON。");
    return;
  }
  updateChrome(stats);
  let cold = {};
  let quality = {};
  await Promise.all([
    api("/api/analytics/cold-facts").then((value) => { cold = value; }).catch(() => {}),
    api("/api/analytics/quality").then((value) => { quality = value; }).catch(() => {}),
  ]);
  const topKeywords = stats.top_keywords || [];
  const maxWord = Math.max(1, ...topKeywords.map((item) => Number(item.total_count || 0)));
  const topicItems = (stats.top_discussions || []).slice(0, 5);
  const records = [
    ["最长消息", cold.longest_message ? `${fmtNumber(cold.longest_message.chars)} 字 · ${cold.longest_message.sender_name}` : "暂无"],
    ["深夜活跃", cold.night_owl ? `${cold.night_owl.sender_name} · ${fmtNumber(cold.night_owl.count)} 条` : "暂无"],
    ["单日峰值", cold.top_day ? `${cold.top_day.date} · ${fmtNumber(cold.top_day.count)} 条` : "暂无"],
    ["最受关注", cold.most_quoted ? `被引用 ${fmtNumber(cold.most_quoted.count)} 次 · ${cold.most_quoted.sender_name}` : "暂无"],
  ];
  const qualityCells = [
    ["FTS 覆盖", quality.fts_coverage != null ? `${(quality.fts_coverage * 100).toFixed(0)}%` : "—"],
    ["引用匹配", quality.quote_match_rate != null ? `${(quality.quote_match_rate * 100).toFixed(2)}%` : "—"],
    ["媒体占位", quality.media_skipped != null ? fmtNumber(quality.media_skipped) : "—"],
  ];
  const heroArt = `<svg viewBox="0 0 520 220" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 190 L90 92 L142 132 L222 48 L290 116 L350 70 L430 150 L520 96 L520 220 L0 220Z" fill="#cfe4ff" opacity="0.55"/>
    <path d="M0 204 L82 130 L150 166 L236 90 L306 150 L372 108 L448 172 L520 132 L520 220 L0 220Z" fill="#a9cdf5" opacity="0.46"/>
    <path d="M0 214 L104 166 L178 190 L270 130 L342 180 L420 148 L520 190 L520 220 L0 220Z" fill="#7fb5ec" opacity="0.24"/>
    <circle cx="415" cy="52" r="24" fill="#fff" opacity="0.7"/>
    <path d="M226 50 L246 84 L206 84Z" fill="#fff" opacity="0.55"/>
  </svg>`;
  app.innerHTML = `
    <section class="overview-hero">
      <div class="hero-copy">
        <span class="hero-kicker">群聊知识库 · 本地数据工作台</span>
        <h2>${escapeHtml(stats.group.name)}</h2>
        <p>${escapeHtml(stats.first_time || "")} 至 ${escapeHtml(stats.last_time || "")} · ${fmtNumber(stats.total_messages)} 条消息</p>
        <div class="hero-stat-row">
          <span class="hero-stat"><b>${fmtNumber(stats.imports)}</b> 个导入批次</span>
          <span class="hero-stat"><b>${fmtNumber(stats.discussions)}</b> 个讨论片段</span>
        </div>
      </div>
      <div class="hero-art">${heroArt}<div class="hero-side-note">从聊天记录中，<br>发现值得研究的问题<span>本地统计 · 可追溯原文</span></div></div>
    </section>

    <section class="kpi-grid" aria-label="核心指标">
      <a class="kpi-card primary" href="#/chat" aria-label="打开聊天记录"><div class="kpi-icon"><svg><use href="#i-chat"/></svg></div><div class="kpi-body"><div class="kpi-label">消息总数</div><div class="kpi-value">${dashCompact(stats.total_messages)}</div><div class="kpi-note">当前导入范围</div></div><span class="kpi-arrow" aria-hidden="true">→</span><span class="kpi-spark" aria-hidden="true">${dashSparkline(stats.days)}</span></a>
      <a class="kpi-card" href="#/people" aria-label="打开人物列表"><div class="kpi-icon cyan"><svg><use href="#i-users"/></svg></div><div class="kpi-body"><div class="kpi-label">活跃人数</div><div class="kpi-value">${fmtNumber(stats.senders)}</div><div class="kpi-note">按 wxid 聚合 · ${fmtNumber(stats.sender_names)} 个显示名</div></div><span class="kpi-arrow" aria-hidden="true">→</span><span class="kpi-spark cyan" aria-hidden="true">${dashSparkline(stats.days, "people")}</span></a>
      <a class="kpi-card" href="#/analytics?tab=messages" aria-label="打开消息分析"><div class="kpi-icon green"><svg><use href="#i-chat"/></svg></div><div class="kpi-body"><div class="kpi-label">文字总量</div><div class="kpi-value">${dashCompact(stats.text_chars)}</div><div class="kpi-note">正文与占位符字符</div></div><span class="kpi-arrow" aria-hidden="true">→</span><span class="kpi-spark green" aria-hidden="true">${dashSparkline(stats.days, "chars")}</span></a>
      <a class="kpi-card" href="#/analytics?tab=time" aria-label="打开时间分析"><div class="kpi-icon red"><svg><use href="#i-calendar"/></svg></div><div class="kpi-body"><div class="kpi-label">数据范围</div><div class="kpi-value">${fmtNumber(stats.active_days)} 天</div><div class="kpi-note">有消息的活跃日</div></div><span class="kpi-arrow" aria-hidden="true">→</span></a>
    </section>

    <section class="overview-grid">
      <section class="card chart-card card-pad"><div class="card-head"><div><h3>发言趋势</h3><p>最近活跃日 · 当前筛选范围</p></div><div class="trend-actions"><div class="range-pills" id="trend-range" role="group" aria-label="趋势范围"><button type="button" data-range="3">近3天</button><button type="button" data-range="7">近7天</button><button type="button" data-range="30" aria-pressed="true">近30天</button></div><a class="link-btn" href="#/analytics?tab=time">时间分析</a></div></div><div id="trend-chart">${dashTrend(stats.days, 30)}</div></section>
      <section class="card chart-card card-pad"><div class="card-head"><div><h3>消息类型分布</h3><p>图片等媒体仍只有占位</p></div><a class="link-btn" href="#/analytics?tab=messages">消息分析</a></div>${dashDonut(stats.kinds)}</section>
      <section class="card chart-card card-pad"><div class="card-head"><div><h3>热门关键词</h3><p>词频、消息数、人数分开统计</p></div><a class="link-btn" href="#/analytics?tab=keywords">全部</a></div>
        ${topKeywords.length ? `<div class="rank-list">${topKeywords.map((item, index) => `<a class="rank-item" href="${analyticsHash("keywords", {}, { term: item.term })}"><span class="rank-index">${index + 1}</span><span class="rank-main"><span class="rank-name">${escapeHtml(item.term)}</span><span class="rank-meta">${fmtNumber(item.message_count)} 条 · ${fmtNumber(item.people_count)} 人</span><span class="rank-bar"><span style="width:${Math.max(3, Number(item.total_count) / maxWord * 100)}%"></span></span></span><span class="rank-value">${fmtNumber(item.total_count)} 次</span></a>`).join("")}</div>` : emptyState("关键词索引未建立", "到数据分析页重建关键词。")}
      </section>
    </section>

    <section class="overview-lower">
      <section class="card compact-card"><div class="card-head"><div><h3>发言者排行</h3><p>按消息条数</p></div><a class="link-btn" href="#/analytics?tab=people">更多</a></div>${dashRank(stats.top_people || [], "message_count", "sender_name")}</section>
      <section class="card compact-card"><div class="card-head"><div><h3>字数排行</h3><p>累计正文长度</p></div><a class="link-btn" href="#/analytics?tab=people&sort=chars">更多</a></div>${dashRank(stats.top_people_chars || [], "chars", "sender_name")}</section>
      <section class="card compact-card"><div class="card-head"><div><h3>活跃时段</h3><p>星期 × 小时</p></div><a class="link-btn" href="#/analytics?tab=time">详情</a></div>${dashHeatmap(stats.heatmap)}</section>
      <section class="card compact-card"><div class="card-head"><div><h3>最近讨论</h3><p>讨论片段 · 原始标题进入详情页</p></div><a class="link-btn" href="#/discussions">更多</a></div>${topicItems.length ? `<div class="rank-list">${topicItems.map((item, index) => `<a class="rank-item" href="#/discussions/${item.id}"><span class="rank-index">${index + 1}</span><span class="rank-main"><span class="rank-name">${escapeHtml(fmtTime(item.start_text || ""))} · ${fmtNumber(item.participant_count)} 人参与</span></span><span class="rank-value">${fmtNumber(item.message_count)} 条</span></a>`).join("")}</div>` : emptyState("暂无讨论片段", "导入后自动生成。")}</section>
    </section>

    <section class="overview-bottom">
      <section class="card compact-card"><div class="card-head"><div><h3>群聊纪录</h3><p>可验证的样本纪录</p></div><a class="link-btn" href="#/analytics?tab=cold">全部</a></div><div class="record-list">${records.map(([label, value], index) => `<div class="record-item"><span class="record-icon">${["1","2","3","4"][index]}</span><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join("")}</div></section>
      <section class="card compact-card"><div class="card-head"><div><h3>数据质量</h3><p>统计口径可解释</p></div><a class="link-btn" href="#/analytics?tab=quality">详情</a></div><div class="quality-list">${qualityCells.map(([label, value]) => `<div class="quality-cell"><span>${label}</span><b>${value}</b></div>`).join("")}</div><p class="hint">当前覆盖 ${escapeHtml(fmtDate(stats.first_time))} 至 ${escapeHtml(fmtDate(stats.last_time))}，不以短期样本推断长期规律。</p></section>
      <section class="agent-card"><div class="agent-orb"></div><h3>从数据到研究</h3><p>本地统计负责发现线索，Agent 负责语义归纳。当前先完成可追溯的本地分析。</p><a class="btn" href="#/analytics">打开数据分析 <svg style="width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8"><use href="#i-arrow"/></svg></a></section>
    </section>`;
  $$("#trend-range [data-range]").forEach((button) => {
    button.addEventListener("click", () => {
      const range = Number(button.dataset.range || 30);
      $$("#trend-range [data-range]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      const box = $("#trend-chart");
      if (box) box.innerHTML = dashTrend(stats.days, range);
    });
  });
}
