const VIEW_SOURCE_LABELS = {
  authored: "本人",
  quoted: "引用",
  forwarded: "转发",
  unknown: "未知",
};

const VIEW_RELATION_LABELS = {
  direct: "直接相关",
  instrument: "投资工具",
  industry: "相关行业",
  driver: "影响因素",
};

const VIEW_DIRECTION_LABELS = {
  bullish: "看多候选",
  bearish: "看空候选",
  cautious: "谨慎候选",
  neutral: "中性候选",
  uncertain: "无法判断",
};

const VIEW_HORIZON_LABELS = {
  short: "短期",
  medium: "中期",
  long: "长期",
  unspecified: "时间未定",
};

const PRICE_TYPE_LABELS = {
  daily_close: "日线收盘",
  close: "收盘价",
};

async function renderViews(params = new URLSearchParams()) {
  const app = $("#app");
  const data = await api("/api/entities");
  const entities = data.items || [];
  if (!entities.length) {
    app.innerHTML = `
      <div class="page-head"><div><h2>观点追踪</h2><p>先建立实体索引，再做人物 × 实体的全量原文时间线。</p></div></div>
      <div class="card card-pad">${emptyState("还没有实体索引", "目前先用黄金做试点。建立后可按人物和对象查看全部提及。", '<button class="btn primary" id="init-entities">建立实体索引</button>')}</div>`;
    $("#init-entities")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = "建立中";
      try {
        const result = await api("/api/admin/rebuild-entities", { method: "POST" });
        toast(`实体索引完成：${result.mentions} 条提及`);
        await renderViews(params);
      } catch (error) {
        toast(error.message, "error");
        button.disabled = false;
        button.textContent = "建立实体索引";
      }
    });
    return;
  }
  const selectedId = Number(params.get("entity_id") || entities[0].id);
  const selected = entities.find((item) => item.id === selectedId) || entities[0];
  const g = globalFilters();
  const person = params.get("person") || g.sender || "";
  const start = params.get("start") || g.start || "";
  const end = params.get("end") || g.end || "";
  app.innerHTML = `
    <div class="page-head"><div><h2>人物观点追踪</h2><p>先找出某个人对某个对象的全部提及，再区分本人、引用、转发和相关性。原文时间线是事实层；观点候选和人物对比只是规则筛选，未确认。</p></div><div class="page-actions"><span class="tag">V1 原文 · V2/V4 候选</span></div></div>
    <form class="toolbar card" id="views-filter">
      <div class="field"><label for="view-entity">研究对象</label><select class="select" id="view-entity" name="entity_id">${entities.map((item) => `<option value="${item.id}" ${item.id === selectedId ? "selected" : ""}>${escapeHtml(item.canonical_name)} · ${fmtNumber(item.mention_count)} 次</option>`).join("")}</select></div>
      <div class="field"><label for="view-person">人物</label><input class="input" id="view-person" name="person" value="${escapeHtml(person)}" placeholder="名字或 wxid"></div>
      <button class="btn primary" type="submit">查看时间线</button>
      <button class="btn" type="button" id="view-reset">清空</button>
      <details class="filter-more">
        <summary>日期范围</summary>
        <div class="filter-more-grid">
          <div class="field"><label for="view-start">开始日期</label><input class="input" id="view-start" name="start" type="date" value="${escapeHtml(start)}"></div>
          <div class="field"><label for="view-end">结束日期</label><input class="input" id="view-end" name="end" type="date" value="${escapeHtml(end)}"></div>
        </div>
      </details>
    </form>
    <div id="views-body"><div class="loading-panel"><div class="spinner"></div><p>正在读取实体提及</p></div></div>`;
  $("#views-filter")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const key of ["entity_id", "person", "start", "end"]) {
      const value = String(form.get(key) || "").trim();
      if (value) next.set(key, value);
    }
    location.hash = `#/views${next.toString() ? `?${next}` : ""}`;
  });
  $("#view-reset")?.addEventListener("click", () => {
    location.hash = "#/views";
  });
  await loadViewTimeline(selectedId, person, start, end, 0);
}

async function loadViewTimeline(entityId, person, start, end, offset) {
  const box = $("#views-body");
  box.innerHTML = `<div class="loading-panel"><div class="spinner"></div><p>正在读取全量原文</p></div>`;
  try {
    const data = await api(`/api/views/timeline${qs({ entity_id: entityId, person, start, end, limit: 500, offset })}`);
    if (!data.items.length) {
      box.innerHTML = emptyState("没有找到相关提及", "换一个人物、日期，或先重建实体索引。");
      return;
    }
    const sourceCounts = {};
    const relationCounts = {};
    data.items.forEach((item) => {
      (item.source_types || []).forEach((value) => { if (value) sourceCounts[value] = (sourceCounts[value] || 0) + 1; });
      (item.relation_types || []).forEach((value) => { if (value) relationCounts[value] = (relationCounts[value] || 0) + 1; });
    });
    const sourceChips = Object.entries(sourceCounts).map(([key, value]) => `<span class="tag">${escapeHtml(VIEW_SOURCE_LABELS[key] || key)} ${fmtNumber(value)}</span>`).join("");
    const relationChips = Object.entries(relationCounts).map(([key, value]) => `<span class="tag">${escapeHtml(VIEW_RELATION_LABELS[key] || key)} ${fmtNumber(value)}</span>`).join("");
    const items = data.items.map((item) => `
      <article class="view-item">
        <div class="view-time">${escapeHtml(item.time_str)}</div>
        <div class="view-body">
          <div class="view-head"><strong>${escapeHtml(item.sender_name)}</strong><span class="tag">${escapeHtml(kindLabel(item.kind))}</span>${(item.source_types || []).map((value) => `<span class="view-source ${escapeHtml(value)}">${escapeHtml(VIEW_SOURCE_LABELS[value] || value)}</span>`).join("")}${(item.relation_types || []).map((value) => `<span class="tag">${escapeHtml(VIEW_RELATION_LABELS[value] || value)}</span>`).join("")}</div>
          <div class="view-text">${escapeHtml((item.text || "").slice(0, 360))}${(item.text || "").length > 360 ? "…" : ""}</div>
          ${item.quote_text ? `<div class="message-quote">引用：${escapeHtml(item.quote_text)}</div>` : ""}
          <div class="result-foot"><span class="mono">${escapeHtml(item.server_id)}</span><span>${escapeHtml((item.surfaces || []).join("、"))}</span>${item.discussion_id ? `<a class="link-btn" href="#/discussions/${item.discussion_id}">讨论 #${item.discussion_id}</a>` : ""}<span class="result-actions"><button class="link-btn" data-open-message="${escapeHtml(item.server_id)}">查看原文与上下文</button></span></div>
        </div>
      </article>`).join("");
    box.innerHTML = `<div class="card card-pad" style="margin-bottom:12px"><div class="card-head"><div><h3>${fmtNumber(data.total)} 条相关消息</h3><p>来源和相关性分开标注；引用/转发不自动算成本人观点</p></div><button class="btn" id="rebuild-entities">重建实体索引</button></div><div class="result-foot">${sourceChips}${relationChips}</div><p class="hint">本区只展示原文证据。下方观点候选是规则筛选，确认后才算正式观点。</p></div><div class="view-timeline">${items}</div>${data.items.length < data.total ? `<div class="load-more"><button class="btn" id="views-more">加载更多</button></div>` : ""}<div id="view-events"><div class="loading-panel"><div class="spinner"></div><p>正在读取观点候选</p></div></div><div id="view-market"></div><div id="view-compare"></div>`;
    $("#views-more")?.addEventListener("click", () => loadViewTimeline(entityId, person, start, end, offset + data.items.length));
    await loadViewEvents(entityId, person);
    await loadViewMarket(entityId);
    await loadViewCompare(entityId);
    $("#rebuild-entities")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await api("/api/admin/rebuild-entities", { method: "POST" });
        toast(`实体索引完成：${result.mentions} 条提及`);
        await renderViews(new URLSearchParams(location.hash.split("?")[1] || ""));
      } catch (error) {
        toast(error.message, "error");
      } finally {
        button.disabled = false;
      }
    });
    await loadViewEvents(entityId, person);
  } catch (error) {
    box.innerHTML = errorState(error);
  }
}

async function loadViewMarket(entityId) {
  const box = $("#view-market");
  if (!box) return;
  try {
    const meta = await api("/api/market/instruments");
    const series = (meta.items || [])[0];
    if (!series) {
      box.innerHTML = `<section class="card card-pad" style="margin-top:16px"><div class="card-head"><div><h3>市场验证</h3><p>还没有导入行情，先把日线收盘 CSV 导入后才能校验预测。</p></div></div></section>`;
      return;
    }
    const instrument = series.instrument;
    const priceType = series.price_type;
    const data = await api(`/api/predictions?entity_id=${entityId}&instrument=${encodeURIComponent(instrument)}`);
    const items = data.items || [];
    const stateOf = (item) => item.check_status || item.status;
    const checked = items.filter((item) => stateOf(item) === "checked");
    const ok = checked.filter((item) => item.direction_ok === 1).length;
    const pending = items.filter((item) => stateOf(item) === "pending").length;
    const insufficient = items.filter((item) => stateOf(item) === "insufficient_data").length;
    const rows = items.slice(0, 12).map((item) => {
      const state = stateOf(item);
      const result = item.direction_ok === 1 ? "方向对" : item.direction_ok === 0 ? "方向错" : state === "pending" ? "待走完" : "数据不足";
      const tone = item.direction_ok === 1 ? "ok" : item.direction_ok === 0 ? "bad" : "wait";
      const price = (value) => (value == null ? "—" : Number(value).toFixed(1));
      const pct = (value) => (value == null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(2)}%`);
      return `<div class="market-row"><span class="market-date">${escapeHtml(item.horizon_start || "—")}</span><span class="market-person">${escapeHtml(cleanSenderName(item.sender_name, item.person_wxid))}</span><span class="market-dir ${escapeHtml(item.direction)}">${escapeHtml(VIEW_DIRECTION_LABELS[item.direction] || item.direction)}</span><span class="market-range">${price(item.base_price)} → ${price(item.end_price)}</span><span class="market-pct">${pct(item.return_pct)}</span><span class="market-result ${tone}">${escapeHtml(result)}</span></div>`;
    }).join("");
    box.innerHTML = `<section class="card card-pad" style="margin-top:16px"><div class="card-head"><div><h3>市场验证</h3><p>行情：${escapeHtml(instrument)} · ${escapeHtml(PRICE_TYPE_LABELS[priceType] || priceType)} · ${escapeHtml(series.first_date || "")} 至 ${escapeHtml(series.last_date || "")}；预测来自观点候选，不等于已确认观点</p></div><span class="page-actions" style="display:flex;gap:8px;flex-shrink:0"><button class="btn" id="build-market">生成预测</button><button class="btn" id="check-market">校验预测</button></span></div><div class="result-foot"><span class="tag">已校验 ${fmtNumber(checked.length)}</span><span class="tag">方向对 ${fmtNumber(ok)}</span><span class="tag">待走完 ${fmtNumber(pending)}</span><span class="tag">数据不足 ${fmtNumber(insufficient)}</span></div>${items.length ? `<div class="market-list">${rows}</div>` : '<div class="hint">还没有可校验预测。需要明确的看多/看空判断，并且时间范围是短期、中期或长期。</div>'}<p class="hint">待走完表示预测结束日晚于行情最后一天，收益只作参考。幅度只在有目标价时校验；时效口径尚未定义，暂不判定。</p></section>`;
    $("#build-market")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await api(`/api/admin/build-predictions?entity_id=${entityId}&instrument=${encodeURIComponent(instrument)}`, { method: "POST" });
        toast(`已生成 ${result.predictions} 条预测`);
        await loadViewMarket(entityId);
      } catch (error) {
        toast(error.message, "error");
        button.disabled = false;
      }
    });
    $("#check-market")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await api(`/api/admin/check-predictions?instrument=${encodeURIComponent(instrument)}&price_type=${encodeURIComponent(priceType)}`, { method: "POST" });
        toast(`方向正确 ${result.direction_ok} / 已校验 ${result.checked}`);
        await loadViewMarket(entityId);
      } catch (error) {
        toast(error.message, "error");
        button.disabled = false;
      }
    });
  } catch (_) {
    box.innerHTML = "";
  }
}

async function loadViewCompare(entityId) {
  const box = $("#view-compare");
  if (!box) return;
  try {
    const data = await api(`/api/views/compare?entity_id=${entityId}`);
    const items = (data.items || [])
      .filter((item) => /[\p{L}\p{N}]/u.test(cleanSenderName(item.sender_name, item.wxid)))
      .slice(0, 10);
    if (!items.length) return;
    const confirmedCount = items.reduce((sum, item) => sum + Object.values(item.confirmed || {}).reduce((s, v) => s + v, 0), 0);
    const rows = confirmedCount
      ? items.filter((item) => Object.values(item.confirmed || {}).some((value) => value > 0))
      : items;
    const bucketOf = (item) => (confirmedCount ? (item.confirmed || {}) : item.directions || {});
    const totals = rows.map((item) => Object.values(bucketOf(item)).reduce((sum, value) => sum + value, 0));
    const maxTotal = Math.max(1, ...totals);
    box.innerHTML = `<section class="card card-pad" style="margin-top:16px"><div class="card-head"><div><h3>人物观点对比</h3><p>${confirmedCount ? "只统计已确认观点" : "还没有确认的观点，暂按规则候选计数"}；发言量不等于观点质量</p></div></div><div class="compare-list">${rows.map((item) => {
      const bucket = bucketOf(item);
      const total = Object.values(bucket).reduce((sum, value) => sum + value, 0);
      const width = Math.max(4, total / maxTotal * 100);
      return `<div class="compare-row"><span class="compare-name">${escapeHtml(cleanSenderName(item.sender_name, item.wxid))}</span><span class="compare-bar"><span style="width:${width}%"></span></span><span class="compare-values">看多 ${bucket.bullish || 0} · 看空 ${bucket.bearish || 0} · 谨慎 ${bucket.cautious || 0}</span></div>`;
    }).join("")}</div></section>`;
  } catch (_) {}
}

async function loadViewEvents(entityId, person) {
  const box = $("#view-events");
  if (!box) return;
  try {
    const data = await api(`/api/views/events${qs({ entity_id: entityId, person, limit: 100 })}`);
    const events = data.items || [];
    const header = `<div class="card-head"><div><h3>观点候选</h3><p>规则筛选；确认后才算正式结论</p></div><button class="btn" id="rebuild-view-events">重建观点候选</button></div>`;
    if (!events.length) {
      box.innerHTML = `<section class="card card-pad" style="margin-top:16px">${header}<div class="hint">暂无候选。V2 只提取明确出现看多/看空/谨慎词语的本人发言。</div></section>`;
    } else {
      box.innerHTML = `<section class="card card-pad" style="margin-top:16px">${header}<div class="view-event-list">${events.map((item) => `
        <article class="view-event">
          <div class="view-event-head"><span class="view-direction ${escapeHtml(item.direction)}">${escapeHtml(VIEW_DIRECTION_LABELS[item.direction] || item.direction)}</span><span class="tag">${escapeHtml(VIEW_HORIZON_LABELS[item.horizon] || item.horizon || "时间未定")}</span>${item.action ? `<span class="tag">${escapeHtml(item.action)}</span>` : ""}<span class="view-event-time">${escapeHtml(fmtTime(item.time_str))}</span></div>
          <div class="view-event-claim">${escapeHtml(item.claim)}</div>
          <div class="result-foot"><span>${escapeHtml(cleanSenderName(item.sender_name, item.person_wxid))}</span><span class="tag">${item.review_status === "confirmed" ? "已确认" : item.review_status === "rejected" ? "已否定" : "待确认"}</span>${(item.evidence_server_ids || []).map((id) => `<button class="link-btn" data-open-message="${escapeHtml(id)}">查看证据</button>`).join("")}<span class="result-actions"><button class="link-btn" data-review="${item.id}" data-status="confirmed">确认</button><button class="link-btn" data-review="${item.id}" data-status="rejected">否定</button></span></div>
          ${item.reasons ? `<div class="hint">依据：${escapeHtml(item.reasons)}</div>` : ""}${item.conditions ? `<div class="hint">条件：${escapeHtml(item.conditions)}</div>` : ""}
        </article>`).join("")}</div></section>`;
      box.querySelectorAll("[data-review]").forEach((button) => {
        button.addEventListener("click", async () => {
          button.disabled = true;
          try {
            await api(`/api/views/events/${button.dataset.review}/review`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: button.dataset.status }),
            });
            toast(button.dataset.status === "confirmed" ? "已确认" : "已否定");
            await loadViewEvents(entityId, person);
            await loadViewCompare(entityId);
          } catch (error) {
            toast(error.message, "error");
            button.disabled = false;
          }
        });
      });
    }
    $("#rebuild-view-events")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = "重建中";
      try {
        const result = await api(`/api/admin/rebuild-view-events?entity_id=${entityId}`, { method: "POST" });
        toast(`观点候选已重建：${result.events} 条`);
        await loadViewEvents(entityId, person);
      } catch (error) {
        toast(error.message, "error");
        button.disabled = false;
        button.textContent = "重建观点候选";
      }
    });
  } catch (error) {
    box.innerHTML = errorState(error);
  }
}
