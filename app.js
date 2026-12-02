const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = {
  meta: null,
  stats: null,
  chat: { items: [], oldestId: null, oldestTime: null, hasMore: false, sender: "", kind: "", start: "", end: "" },
  search: { q: "", items: [], total: 0, offset: 0, limit: 30 },
  drawerOpen: false,
  globalFilters: null,
};

const GLOBAL_FILTER_KEY = "kb.globalFilters";
const ME_KEY = "kb.me";

function meIdentity() {
  try {
    const raw = localStorage.getItem(ME_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function setMeIdentity(value) {
  try {
    if (value) localStorage.setItem(ME_KEY, JSON.stringify(value));
    else localStorage.removeItem(ME_KEY);
  } catch (_) {
    // 本地存储不可用时只保留当前页面
  }
  renderMeButton();
}

function renderMeButton() {
  const me = meIdentity();
  const text = $("#me-avatar-text");
  const button = $("#me-btn");
  if (text) text.textContent = me ? Array.from(me.name || "我")[0] : "我";
  if (button) button.title = me ? `我：${me.name}` : "选择我是谁";
}

async function openIdentityPicker() {
  const data = await api("/api/people?limit=500");
  const people = (data.items || []).filter((item) => !item.is_system && item.wxid);
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="identity-picker card" role="dialog" aria-modal="true" aria-label="选择我是谁">
      <div class="card-head"><div><h3>我是谁</h3><p>只保存在这个浏览器，用于查看个人档案</p></div><button class="link-btn" type="button" data-close-picker>关闭</button></div>
      <input class="input" id="identity-q" placeholder="搜索名字" aria-label="搜索成员">
      <div class="identity-list" id="identity-list"></div>
    </div>`;
  document.body.appendChild(backdrop);
  const list = $("#identity-list", backdrop);
  const draw = (keyword = "") => {
    const value = keyword.trim();
    const items = people.filter((item) => !value || (item.sender_name || "").includes(value) || item.wxid.includes(value));
    list.innerHTML = items.length
      ? items.map((item) => `<button type="button" data-me-wxid="${escapeHtml(item.wxid)}" data-me-name="${escapeHtml(item.sender_name || item.wxid)}"><span>${escapeHtml(cleanSenderName(item.sender_name, item.wxid))}</span><span>${fmtNumber(item.message_count)} 条</span></button>`).join("")
      : `<p class="hint">没有匹配的成员</p>`;
    list.querySelectorAll("[data-me-wxid]").forEach((button) => {
      button.addEventListener("click", () => {
        setMeIdentity({ wxid: button.dataset.meWxid, name: button.dataset.meName });
        backdrop.remove();
        if (location.hash === "#/me" || location.hash.startsWith("#/me?")) route();
        else location.hash = "#/me";
      });
    });
  };
  draw();
  $("#identity-q", backdrop)?.addEventListener("input", (event) => draw(event.target.value));
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop || event.target.closest("[data-close-picker]")) backdrop.remove();
  });
  $("#identity-q", backdrop)?.focus();
}

function loadGlobalFilters() {
  const empty = { start: "", end: "", sender: "", kind: "" };
  try {
    const raw = localStorage.getItem(GLOBAL_FILTER_KEY);
    return raw ? { ...empty, ...JSON.parse(raw) } : empty;
  } catch (_) {
    return empty;
  }
}

function globalFilters() {
  if (!state.globalFilters) state.globalFilters = loadGlobalFilters();
  return state.globalFilters;
}

function saveGlobalFilters() {
  try {
    localStorage.setItem(GLOBAL_FILTER_KEY, JSON.stringify(globalFilters()));
  } catch (_) {
    // 本地存储不可用时只保留内存状态
  }
}

function renderGlobalFilterUI() {
  const filters = globalFilters();
  const active = [filters.start, filters.end, filters.sender, filters.kind].filter(Boolean).length;
  const count = $("#global-filter-count");
  if (count) {
    count.textContent = String(active);
    count.hidden = active === 0;
  }
  const values = { "gf-start": filters.start, "gf-end": filters.end, "gf-sender": filters.sender, "gf-kind": filters.kind };
  Object.entries(values).forEach(([id, value]) => {
    const node = document.getElementById(id);
    if (node) node.value = value || "";
  });
  const chips = [];
  if (filters.start) chips.push(`开始 ${filters.start}`);
  if (filters.end) chips.push(`结束 ${filters.end}`);
  if (filters.sender) chips.push(`人物 ${filters.sender}`);
  if (filters.kind) chips.push(`类型 ${kindLabel(filters.kind)}`);
  const box = $("#global-filter-chips");
  if (box) {
    box.innerHTML = active
      ? `<span class="tag">全局筛选生效中</span>${chips.map((text) => `<span class="tag">${escapeHtml(text)}</span>`).join("")}<span class="hint">总览、人物暂按全量展示；聊天、搜索、分析、讨论、观点会套用。</span>`
      : "";
  }
}

function bindGlobalFilter() {
  const button = $("#global-filter-btn");
  const panel = $("#global-filter-panel");
  button?.addEventListener("click", () => {
    const next = panel?.hidden;
    if (panel) panel.hidden = !next;
    button.setAttribute("aria-expanded", String(Boolean(next)));
    if (next) $("#gf-start")?.focus();
  });
  $("#global-filter-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    state.globalFilters = {
      start: String(data.get("start") || ""),
      end: String(data.get("end") || ""),
      sender: String(data.get("sender") || "").trim(),
      kind: String(data.get("kind") || ""),
    };
    saveGlobalFilters();
    state.chat = { ...state.chat, sender: "", kind: "", start: "", end: "" };
    if (panel) panel.hidden = true;
    button?.setAttribute("aria-expanded", "false");
    route();
  });
  $("#global-filter-clear")?.addEventListener("click", () => {
    state.globalFilters = { start: "", end: "", sender: "", kind: "" };
    saveGlobalFilters();
    state.chat = { ...state.chat, sender: "", kind: "", start: "", end: "" };
    route();
  });
}

const ROUTE_TITLES = {
  dashboard: ["群聊知识库 · 本地数据工作台", "总览"],
  analytics: ["纯本地统计，不消耗 AI", "数据分析"],
  chat: ["原始消息与上下文", "聊天记录"],
  search: ["全文检索", "全局搜索"],
  answer: ["本地证据摘要", "研究问答"],
  topics: ["按高频词聚合的话题索引", "专题知识"],
  discussions: ["按对话切分", "讨论片段"],
  people: ["群成员索引", "人物"],
  me: ["我的档案", "我的"],
  compare: ["两个人并排看", "人物对比"],
  views: ["人物 × 实体 · 全量原文", "观点追踪"],
  data: ["导入、覆盖与索引", "数据管理"],
  message: ["原始消息与上下文", "聊天记录"],
};

const KIND_LABELS = {
  text: "文本",
  quote: "引用",
  image: "图片",
  video: "视频",
  audio: "语音",
  file: "文件",
  emoji: "表情",
  system: "系统",
  link: "链接",
  appmsg: "应用",
  chatrecord: "聊天记录",
  miniprogram: "小程序",
  live: "实况",
  voice: "语音",
  hongbao: "红包",
  location: "位置",
  card: "名片",
  announce: "群公告",
  other: "其他",
  unknown: "未知",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlight(value, query) {
  const safe = escapeHtml(value);
  if (!query) return safe;
  const terms = String(query).trim().split(/\s+/).filter(Boolean).slice(0, 6);
  let output = safe;
  for (const term of terms) {
    const pattern = escapeRegExp(escapeHtml(term));
    output = output.replace(new RegExp(pattern, "gi"), (match) => `<mark>${match}</mark>`);
  }
  return output;
}

function fmtNumber(value) {
  return new Intl.NumberFormat("zh-CN").format(Number(value || 0));
}

function fmtDate(value) {
  return value ? String(value).slice(0, 10) : "—";
}

function fmtTime(value) {
  return value ? String(value).slice(5, 16) : "—";
}

function cleanSenderName(name, wxid = "") {
  const text = String(name ?? "").trim();
  if (text) return text;
  if (wxid === "__system__") return "系统";
  if (wxid === "__unknown__") return "未知发送者";
  return "空白昵称";
}

function displaySender(message) {
  return cleanSenderName(message.sender_name, message.sender_wxid);
}

function senderInitial(name) {
  const text = String(name || "").trim();
  if (!text) return "群";
  const first = Array.from(text)[0];
  if (/[\s　]/.test(first)) return "群";
  return first;
}

function kindLabel(kind) {
  return KIND_LABELS[kind] || kind || "消息";
}

function qs(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      search.set(key, String(value));
    }
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

async function api(path, options = {}) {
  const response = await fetch(path, options);
  if (!response.ok) {
    let detail = `请求失败（${response.status}）`;
    try {
      const body = await response.json();
      if (body.detail) detail = body.detail;
    } catch (_) {
      // 保持默认错误信息
    }
    throw new Error(detail);
  }
  return response.json();
}

function toast(message, type = "") {
  const node = $("#toast");
  node.textContent = message;
  node.className = `toast show${type ? ` ${type}` : ""}`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    node.className = "toast";
  }, 3200);
}

function emptyState(title, text, action = "") {
  return `<div class="empty"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(text)}</span>${action}</div>`;
}

function errorState(error) {
  return `<div class="error-box"><strong>加载失败</strong><span>${escapeHtml(error.message || error)}</span></div>`;
}

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/dashboard";
  const [pathPart, queryPart = ""] = raw.split("?");
  const parts = pathPart.split("/").filter(Boolean);
  return {
    name: parts[0] || "dashboard",
    id: parts[1] ? decodeURIComponent(parts[1]) : null,
    params: new URLSearchParams(queryPart),
  };
}

function setNav(name) {
  const route = name === "message" ? "chat" : name;
  $$(".nav a, .mobile-tabs a").forEach((link) => {
    if (link.dataset.route === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const [eyebrow, title] = ROUTE_TITLES[name] || ROUTE_TITLES.dashboard;
  $("#eyebrow").textContent = eyebrow;
  $("#page-title").textContent = title;
}

function messageHtml(message, options = {}) {
  const query = options.query || "";
  const sender = displaySender(message);
  const text = message.text || "";
  const quote = message.quote_text ? `<div class="message-quote">引用：${highlight(message.quote_text, query)}</div>` : "";
  const media = ["image", "video", "audio", "file"].includes(message.kind)
    ? `<div class="message-media">${kindLabel(message.kind)}未导出，只保留消息与元数据</div>`
    : "";
  return `
    <article class="message ${message.kind === "system" ? "is-system" : ""}" data-server-id="${escapeHtml(message.server_id)}">
      <div class="avatar" aria-hidden="true">${escapeHtml(senderInitial(sender))}</div>
      <div class="message-body">
        <div class="message-head">
          <span class="message-sender">${escapeHtml(sender)}</span>
          <time class="message-time">${escapeHtml(fmtTime(message.time_str))}</time>
          <span class="message-kind">${escapeHtml(kindLabel(message.kind))}</span>
        </div>
        <div class="message-text">${highlight(text, query)}</div>
        ${quote}
        ${media}
        <div class="message-actions">
          <button class="link-btn" data-open-message="${escapeHtml(message.server_id)}">查看原文与上下文</button>
          ${message.discussion_id ? `<a class="link-btn" href="#/discussions/${message.discussion_id}">所在讨论</a>` : ""}
        </div>
      </div>
    </article>`;
}

async function loadMeta() {
  try {
    state.meta = await api("/api/meta");
    if (state.meta?.group?.name) {
      const brand = $("#brand-group");
      if (brand) brand.textContent = state.meta.group.name;
      const context = $("#topbar-context");
      if (context && state.meta.first_time && state.meta.last_time) {
        context.textContent = `${state.meta.group.name} · ${fmtDate(state.meta.first_time)} 至 ${fmtDate(state.meta.last_time)}`;
      }
    }
  } catch (_) {
    state.meta = null;
  }
}

async function renderDashboard() {
  const app = $("#app");
  const data = await api("/api/stats");
  state.stats = data;
  if (data.empty) {
    app.innerHTML = emptyState("还没有导入聊天记录", "先到数据管理导入 Moect JSON。");
    return;
  }
  const dayCount = data.days.length;
  const maxDay = Math.max(1, ...data.days.map((item) => item.count));
  const chart = data.days
    .map(
      (item) => `
      <div class="chart-col">
        <span class="chart-value">${fmtNumber(item.count)}</span>
        <div class="chart-bar-wrap"><div class="chart-bar" style="height:${Math.max(3, (item.count / maxDay) * 100)}%"></div></div>
        <span class="chart-label">${escapeHtml(item.date.slice(5))}</span>
      </div>`
    )
    .join("");
  const discussions = data.top_discussions.length
    ? data.top_discussions
        .map(
          (item, index) => `
          <div class="discussion-row">
            <span class="rank">${index + 1}</span>
            <div>
              <div class="discussion-title">${escapeHtml(item.title || "未命名讨论")}</div>
              <div class="discussion-meta">${fmtNumber(item.message_count)} 条消息 · ${fmtNumber(item.participant_count)} 人 · ${escapeHtml(item.start_text || "")}</div>
            </div>
            <a href="#/discussions/${item.id}">查看</a>
          </div>`
        )
        .join("")
    : emptyState("暂无讨论片段", "导入后会自动生成候选讨论。");
  const recent = data.recent_messages.length
    ? data.recent_messages
        .map(
          (item) => `
          <div class="recent-item">
            <div class="avatar">${escapeHtml(senderInitial(displaySender(item)))}</div>
            <div>
              <div class="recent-text">${escapeHtml(item.text || `[${kindLabel(item.kind)}]`)}</div>
              <div class="recent-meta"><span>${escapeHtml(displaySender(item))}</span><span>${escapeHtml(kindLabel(item.kind))}</span></div>
            </div>
            <span class="recent-time">${escapeHtml(fmtTime(item.time_str))}</span>
          </div>`
        )
        .join("")
    : emptyState("暂无消息", "导入后显示最近消息。");
  app.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <span class="hero-label">本地群聊知识库 · PHASE 1</span>
        <h2>${escapeHtml(data.group.name)}</h2>
        <p>把三天里的讨论、人物和原话放在同一张桌面上。先看清楚发生过什么，再决定要总结什么。</p>
        <div class="hero-meta">
          <span class="pill">${escapeHtml(data.first_time || "")} 至 ${escapeHtml(data.last_time || "")}</span>
          <span class="pill">${fmtNumber(data.total_messages)} 条消息</span>
          <span class="pill">${fmtNumber(data.discussions)} 个讨论片段</span>
          <span class="pill">${fmtNumber(data.imports)} 个导入批次</span>
        </div>
      </div>
      <div class="hero-side">
        <div class="hero-note"><b>原始记录只读</b><span>所有派生数据都可以从原始 JSON 重建。</span></div>
        <div class="hero-note"><b>媒体缺失</b><span>${fmtNumber(data.media_skipped)} 条媒体被快速导出跳过，界面明确标注。</span></div>
      </div>
    </section>

    <section class="stat-grid" aria-label="数据概况">
      <div class="stat card blue"><div class="stat-label">累计消息</div><div class="stat-value">${fmtNumber(data.total_messages)}</div><div class="stat-sub">当前导入范围</div></div>
      <div class="stat card red"><div class="stat-label">发送者</div><div class="stat-value">${fmtNumber(data.senders)}</div><div class="stat-sub">${fmtNumber(data.sender_names)} 个显示名 · 含系统/未知</div></div>
      <div class="stat card ink"><div class="stat-label">讨论天数</div><div class="stat-value">${fmtNumber(dayCount)}</div><div class="stat-sub">当前数据范围</div></div>
      <div class="stat card"><div class="stat-label">文本量</div><div class="stat-value">${fmtNumber(data.text_chars)}</div><div class="stat-sub">字符数</div></div>
    </section>

    <section class="dashboard-grid">
      <div class="stack">
        <div class="card card-pad">
          <div class="card-head"><div><h3>消息活跃度</h3><p>按天统计，当前只有 ${dayCount} 个自然日</p></div></div>
          <div class="chart">${chart}</div>
        </div>
        <div class="card card-pad">
          <div class="card-head"><div><h3>最近消息</h3><p>打开知识库先看最近发生了什么</p></div><a class="link-btn" href="#/chat">全部消息</a></div>
          <div class="recent-list">${recent}</div>
        </div>
      </div>
      <div class="stack">
        <div class="card card-pad">
          <div class="card-head"><div><h3>最近讨论</h3><p>按时间倒序，候选片段可继续人工整理</p></div><a class="link-btn" href="#/discussions">全部讨论</a></div>
          <div class="discussion-list">${discussions}</div>
        </div>
        <div class="card card-pad" id="coverage-card">
          <div class="card-head"><div><h3>数据覆盖</h3><p>导入批次的时间范围</p></div><a class="link-btn" href="#/data">管理</a></div>
          <div class="loading-panel" style="min-height:70px"><div class="spinner"></div></div>
        </div>
      </div>
    </section>`;
  loadCoverageCard();
}

async function loadCoverageCard() {
  const card = $("#coverage-card");
  if (!card) return;
  try {
    const data = await api("/api/coverage");
    const ranges = data.ranges || [];
    const allStart = ranges.length ? ranges[0].start : 0;
    const allEnd = ranges.length ? ranges[ranges.length - 1].end : 1;
    const total = Math.max(1, allEnd - allStart);
    const segments = ranges
      .map((range) => {
        const width = Math.max(2, ((range.end - range.start) / total) * 100);
        return `<span class="coverage-seg" style="width:${width}%" title="${escapeHtml(range.start_text)} 至 ${escapeHtml(range.end_text)}"></span>`;
      })
      .join("");
    card.innerHTML = `
      <div class="card-head"><div><h3>数据覆盖</h3><p>导入批次的时间范围</p></div><a class="link-btn" href="#/data">管理</a></div>
      <div class="coverage-bar">${segments || '<span class="coverage-seg" style="width:100%;background:var(--line-strong)"></span>'}</div>
      <div class="coverage-legend"><span>${escapeHtml(ranges[0]?.start_text || "无数据")}</span><span>${escapeHtml(ranges[ranges.length - 1]?.end_text || "")}</span></div>
      <div class="status-line"><span>${ranges.length} 段覆盖</span><span>${data.overlaps.length} 处重叠</span><span>${data.gaps.length} 处缺口</span></div>`;
  } catch (error) {
    card.innerHTML = `<div class="card-head"><div><h3>数据覆盖</h3></div></div><div class="hint">${escapeHtml(error.message)}</div>`;
  }
}

function chatToolbar() {
  return `
    <form class="toolbar card" id="chat-filters">
      <div class="field"><label for="chat-sender">发送者</label><input class="input" id="chat-sender" name="sender" value="${escapeHtml(state.chat.sender)}" placeholder="名字或 wxid"></div>
      <div class="field"><label for="chat-kind">类型</label><select class="select" id="chat-kind" name="kind">
        <option value="">全部类型</option>
        ${Object.entries(KIND_LABELS).map(([key, label]) => `<option value="${key}" ${state.chat.kind === key ? "selected" : ""}>${label}</option>`).join("")}
      </select></div>
      <button class="btn primary" type="submit">筛选</button>
      <button class="btn" type="button" id="chat-reset">清空</button>
      <details class="filter-more">
        <summary>日期范围</summary>
        <div class="filter-more-grid">
          <div class="field"><label for="chat-start">开始日期</label><input class="input" id="chat-start" name="start" type="date" value="${escapeHtml(state.chat.start)}"></div>
          <div class="field"><label for="chat-end">结束日期</label><input class="input" id="chat-end" name="end" type="date" value="${escapeHtml(state.chat.end)}"></div>
        </div>
      </details>
    </form>`;
}

async function renderChat(params = new URLSearchParams()) {
  const app = $("#app");
  const g = globalFilters();
  state.chat.sender = params.get("sender") || state.chat.sender || g.sender || "";
  state.chat.kind = params.get("kind") || state.chat.kind || g.kind || "";
  state.chat.start = params.get("start") || state.chat.start || g.start || "";
  state.chat.end = params.get("end") || state.chat.end || g.end || "";
  app.innerHTML = `
    <div class="page-head"><div><h2>聊天记录</h2><p>按时间顺序浏览原始消息。引用、转发和媒体占位都保留在上下文里。</p></div><div class="page-actions"><button class="btn" type="button" id="chat-latest">回到最新</button><a class="btn" href="#/search">去搜索</a></div></div>
    ${chatToolbar()}
    <div class="card chat-layout"><div class="chat-list" id="chat-list"><div class="loading-panel"><div class="spinner"></div></div></div><div class="load-more" id="chat-more"></div></div>`;
  bindChatFilters();
  await loadChat(true);
}

function scrollChatToBottom() {
  requestAnimationFrame(() => {
    const list = $("#chat-list");
    list?.lastElementChild?.scrollIntoView({ block: "end" });
  });
}

function bindChatFilters() {
  const form = $("#chat-filters");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    state.chat.sender = String(data.get("sender") || "").trim();
    state.chat.kind = String(data.get("kind") || "");
    state.chat.start = String(data.get("start") || "");
    state.chat.end = String(data.get("end") || "");
    loadChat(true);
  });
  $("#chat-reset")?.addEventListener("click", () => {
    state.chat = { ...state.chat, sender: "", kind: "", start: "", end: "" };
    renderChat();
  });
  $("#chat-latest")?.addEventListener("click", async () => {
    state.chat = { ...state.chat, sender: "", kind: "", start: "", end: "" };
    await loadChat(true);
    scrollChatToBottom();
  });
}

async function loadChat(reset = false) {
  const list = $("#chat-list");
  if (!list) return;
  if (reset) {
    state.chat.items = [];
    state.chat.oldestId = null;
    state.chat.oldestTime = null;
    state.chat.hasMore = false;
    list.innerHTML = `<div class="loading-panel"><div class="spinner"></div></div>`;
  }
  const data = await api(
    `/api/messages${qs({
      sender: state.chat.sender,
      kinds: state.chat.kind,
      start: state.chat.start,
      end: state.chat.end,
      limit: 80,
      before_id: reset ? "" : state.chat.oldestId,
      before_time: reset ? "" : state.chat.oldestTime,
    })}`
  );
  if (reset) state.chat.items = data.items;
  else state.chat.items = [...data.items, ...state.chat.items];
  state.chat.oldestId = data.oldest_id;
  state.chat.oldestTime = data.oldest_time;
  state.chat.hasMore = data.has_more;
  list.innerHTML = state.chat.items.length
    ? state.chat.items.map((item) => messageHtml(item)).join("")
    : emptyState("没有匹配的消息", "换一个发送者、日期或类型。");
  if (reset) scrollChatToBottom();
  const more = $("#chat-more");
  if (more) {
    more.innerHTML = state.chat.hasMore ? `<button class="btn" id="load-older">加载更早消息</button>` : "";
    $("#load-older")?.addEventListener("click", () => loadChat(false));
  }
}

async function renderSearch(params = new URLSearchParams()) {
  const app = $("#app");
  const q = params.get("q") || "";
  state.search.q = q;
  const g = globalFilters();
  const sender = params.get("sender") || g.sender || "";
  const start = params.get("start") || g.start || "";
  const end = params.get("end") || g.end || "";
  const kind = params.get("kind") || g.kind || "";
  app.innerHTML = `
    <div class="page-head"><div><h2>全局搜索</h2><p>正文、引用和转发快照一起搜。短词自动走更稳的模糊匹配。</p></div></div>
    <form class="search-panel card" id="search-form">
      <div class="search-big">
        <input class="input" id="search-q" name="q" value="${escapeHtml(q)}" placeholder="比如：铝、银行、航运、黄岩" autofocus>
        <button class="btn primary" type="submit">搜索</button>
      </div>
      <div class="filter-row">
        <div class="field"><label for="search-sender">发送者</label><input class="input" id="search-sender" name="sender" value="${escapeHtml(sender)}" placeholder="名字或 wxid"></div>
        <div class="field"><label for="search-kind">类型</label><select class="select" id="search-kind" name="kind">
          <option value="">全部类型</option>
          ${Object.entries(KIND_LABELS).map(([key, label]) => `<option value="${key}" ${kind === key ? "selected" : ""}>${label}</option>`).join("")}
        </select></div>
      </div>
      <details class="filter-more">
        <summary>日期范围</summary>
        <div class="filter-more-grid">
          <div class="field"><label for="search-start">开始日期</label><input class="input" id="search-start" name="start" type="date" value="${escapeHtml(start)}"></div>
          <div class="field"><label for="search-end">结束日期</label><input class="input" id="search-end" name="end" type="date" value="${escapeHtml(end)}"></div>
        </div>
      </details>
    </form>
    <div id="search-results"><div class="loading-panel"><div class="spinner"></div></div></div>`;
  $("#search-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const key of ["q", "sender", "start", "end", "kind"]) {
      const value = String(data.get(key) || "").trim();
      if (value) next.set(key, value);
    }
    location.hash = `#/search${next.toString() ? `?${next}` : ""}`;
  });
  if (q.trim()) await runSearch(q, { sender, start, end, kind }, 0);
  else $("#search-results").innerHTML = emptyState("输入关键词开始", "例如“铝”“啤酒”“航运”，也可以加上人物或日期筛选。");
}

async function runSearch(q, filters = {}, offset = 0) {
  const box = $("#search-results");
  if (!box) return;
  box.innerHTML = `<div class="loading-panel"><div class="spinner"></div></div>`;
  const data = await api(
    `/api/search${qs({
      q,
      sender: filters.sender,
      start: filters.start,
      end: filters.end,
      kinds: filters.kind,
      limit: 30,
      offset,
    })}`
  );
  state.search = { q, items: data.items, total: data.total, offset, limit: data.limit };
  if (!data.items.length) {
    box.innerHTML = emptyState("没有找到", `“${q}”在当前范围内没有命中。`);
    return;
  }
  const results = data.items
    .map(
      (item) => `
      <article class="result-card card">
        <div class="result-head"><span class="result-sender">${escapeHtml(displaySender(item))}</span><span class="result-time">${escapeHtml(item.time_str)}</span></div>
        <div class="result-text">${highlight(item.text || "", q)}</div>
        ${item.quote_text ? `<div class="message-quote">引用：${highlight(item.quote_text, q)}</div>` : ""}
        <div class="result-foot">
          <span>${escapeHtml(kindLabel(item.kind))}</span>
          ${item.discussion_id ? `<a class="link-btn" href="#/discussions/${item.discussion_id}">讨论 #${item.discussion_id}</a>` : ""}
          <span class="result-actions"><button class="link-btn" data-open-message="${escapeHtml(item.server_id)}">查看上下文</button></span>
        </div>
      </article>`
    )
    .join("");
  const more = data.offset + data.items.length < data.total
    ? `<div class="load-more"><button class="btn" id="search-more">加载更多</button></div>`
    : "";
  box.innerHTML = `<div class="status-line"><span>命中 ${fmtNumber(data.total)} 条</span><span>模式：${data.mode === "fts" ? "全文索引" : "短词模糊"}</span></div><div class="result-list">${results}</div>${more}`;
  $("#search-more")?.addEventListener("click", () => runSearch(q, filters, data.offset + data.items.length));
}

async function renderDiscussions(params = new URLSearchParams()) {
  const app = $("#app");
  const q = params.get("q") || "";
  const g = globalFilters();
  const data = await api(`/api/discussions${qs({ q, limit: 50, start: g.start, end: g.end, participant: g.sender })}`);
  const cards = data.items.length
    ? data.items
        .map(
          (item) => `
          <article class="discussion-card card">
            <h3><a href="#/discussions/${item.id}">${escapeHtml(item.title || "未命名讨论")}</a></h3>
            ${item.core_question ? `<p class="q">${escapeHtml(item.core_question)}</p>` : ""}
            <div class="meta"><span>${escapeHtml(item.start_text)} 至 ${escapeHtml(item.end_text)}</span><span>${fmtNumber(item.message_count)} 条</span><span>${fmtNumber(item.participant_count)} 人</span><span class="tag">${escapeHtml(item.method)}</span></div>
          </article>`
        )
        .join("")
    : emptyState("暂无讨论", "导入后按时间间隔和引用关系生成候选讨论。");
  app.innerHTML = `
    <div class="page-head"><div><h2>讨论片段</h2><p>讨论是检索和 AI 的上下文单位。标题由 Agent 读完材料后命名，未命名的是临时截断。</p></div><div class="page-actions"><a class="btn" href="#/chat">回到聊天</a></div></div>
    <form class="toolbar card" id="discussion-filter"><input class="input" name="q" value="${escapeHtml(q)}" placeholder="按标题或核心问题筛选" aria-label="筛选讨论"><button class="btn primary" type="submit">筛选</button></form>
    <div class="discussion-grid">${cards}</div>`;
  $("#discussion-filter")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("q") || "").trim();
    location.hash = `#/discussions${value ? `?q=${encodeURIComponent(value)}` : ""}`;
  });
}

async function renderPeople() {
  const app = $("#app");
  const data = await api("/api/people");
  const items = data.items || [];
  const cards = items.length
    ? items
        .map(
          (item) => `
          <a class="person-card card" href="#/chat?sender=${encodeURIComponent(item.wxid)}">
            <div class="avatar">${escapeHtml(senderInitial(item.sender_name))}</div>
            <div><div class="person-name">${escapeHtml(cleanSenderName(item.sender_name, item.wxid))}</div><div class="person-meta">${escapeHtml(fmtTime(item.first_time))} 至 ${escapeHtml(fmtTime(item.last_time))}</div></div>
            <div class="person-count">${fmtNumber(item.message_count)}</div>
          </a>`
        )
        .join("")
    : emptyState("暂无人物", "导入后按 wxid 聚合发送者。");
  app.innerHTML = `
    <div class="page-head"><div><h2>人物</h2><p>按 wxid 聚合，显示名只作为当时的别名。点开某人进入他/她的消息视图。</p></div><div class="page-actions"><a class="btn" href="#/compare">两人对比</a></div></div>
    <div class="people-grid">${cards}</div>`;
}

async function renderData() {
  const app = $("#app");
  const [meta, imports, coverage] = await Promise.all([
    api("/api/meta"),
    api("/api/imports"),
    api("/api/coverage"),
  ]);
  const importRows = imports.items.length
    ? imports.items
        .map(
          (item) => `
          <tr><td>#${item.id}</td><td>${escapeHtml(item.exported_at || "—")}</td><td>${fmtNumber(item.message_count)}</td><td class="mono">${escapeHtml(item.source_sha256.slice(0, 12))}…</td><td>${escapeHtml(item.imported_at)}</td></tr>`
        )
        .join("")
    : `<tr><td colspan="5">还没有导入批次</td></tr>`;
  app.innerHTML = `
    <div class="page-head"><div><h2>数据管理</h2><p>导入新备份、查看覆盖范围、重建索引。原始 JSON 只读。</p></div></div>
    <div class="data-grid">
      <div class="stack">
        <section class="card card-pad">
          <div class="card-head"><div><h3>导入 Moect JSON</h3><p>同一文件重复导入会跳过，重叠批次不会重复入库</p></div></div>
          <form id="import-form"><div class="form-row"><input class="input" id="import-path" name="path" placeholder="粘贴 JSON 绝对路径" autocomplete="off"><button class="btn primary" type="submit">导入</button></div></form>
          <form id="import-dir-form" style="margin-top:10px"><div class="form-row"><input class="input" id="import-dir-path" name="path" placeholder="或粘贴导出目录，扫描其中新 JSON" autocomplete="off"><button class="btn" type="submit">扫描目录</button></div></form>
          <p class="hint">当前库：<span class="mono">${escapeHtml(meta.db)}</span><br>导入后自动重建讨论候选；大文件需要一点时间。定时监听：<span class="mono">python -m kb.cli watch &lt;目录&gt; --interval 300</span></p>
          <div class="status-line"><span class="status-ok">消息 ${fmtNumber(meta.messages)}</span><span class="status-ok">讨论 ${fmtNumber(meta.discussions)}</span><span class="status-ok">批次 ${fmtNumber(meta.imports)}</span><span class="status-ok">评测 ${fmtNumber(meta.eval_questions)}</span></div>
        </section>
        <section class="card card-pad">
          <div class="card-head"><div><h3>导入批次</h3><p>每条消息可以来自多个重叠批次</p></div></div>
          <div class="table-wrap"><table><thead><tr><th>批次</th><th>导出时间</th><th>消息</th><th>哈希</th><th>导入时间</th></tr></thead><tbody>${importRows}</tbody></table></div>
        </section>
      </div>
      <div class="stack">
        <section class="card card-pad">
          <div class="card-head"><div><h3>覆盖范围</h3><p>重叠和缺口会显示在这里</p></div></div>
          <div id="data-coverage"></div>
        </section>
        <section class="card card-pad">
          <div class="card-head"><div><h3>维护</h3><p>索引和讨论都可以从消息重建</p></div></div>
          <div class="status-line"><button class="btn" id="rebuild-fts">重建全文索引</button><button class="btn" id="rebuild-discussions">重建讨论片段</button><button class="btn" id="rebuild-keywords-data">重建关键词</button><button class="btn" id="eval-baseline">跑检索基线</button></div>
          <p class="hint">重建全文索引不会改消息；重建讨论只替换候选讨论，不动原始记录。</p>
        </section>
        <section class="card card-pad">
          <div class="card-head"><div><h3>当前群</h3></div></div>
          <div class="detail-meta">${meta.group ? `${escapeHtml(meta.group.name)} · ${escapeHtml(meta.group.external_id)}` : "未导入"}</div>
        </section>
      </div>
    </div>`;
  const coverageBox = $("#data-coverage");
  if (coverageBox) {
    const ranges = coverage.ranges || [];
    coverageBox.innerHTML = ranges.length
      ? ranges.map((range) => `<div class="detail-list-item">${escapeHtml(range.start_text)} 至 ${escapeHtml(range.end_text)}<small>已覆盖</small></div>`).join("") +
        (coverage.gaps.length ? coverage.gaps.map((gap) => `<div class="detail-list-item">${escapeHtml(gap.start_text)} 至 ${escapeHtml(gap.end_text)}<small>缺口</small></div>`).join("") : "")
      : `<div class="hint">暂无覆盖区间</div>`;
  }
  $("#import-dir-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const path = String(new FormData(event.currentTarget).get("path") || "").trim();
    if (!path) return toast("先填导出目录", "error");
    const button = event.currentTarget.querySelector("button");
    button.disabled = true;
    button.textContent = "扫描中";
    try {
      const result = await api("/api/import-dir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, recursive: true }),
      });
      toast(`扫描完成：${result.files} 个文件，新增 ${result.imported} 个批次`);
      await renderData();
    } catch (error) {
      toast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "扫描目录";
    }
  });
  $("#import-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const path = String(new FormData(event.currentTarget).get("path") || "").trim();
    if (!path) return toast("先填 JSON 路径", "error");
    const button = event.currentTarget.querySelector("button");
    button.disabled = true;
    button.textContent = "导入中";
    try {
      const result = await api("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
      });
      toast(result.duplicate_batch ? "这个文件已经导入过" : `导入完成，新增 ${result.inserted} 条`);
      await renderData();
    } catch (error) {
      toast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "导入";
    }
  });
  $("#rebuild-fts")?.addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    try {
      const result = await api("/api/admin/rebuild-fts", { method: "POST" });
      toast(`全文索引已重建：${result.fts_rows} 行`);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      event.currentTarget.disabled = false;
    }
  });
  $("#rebuild-discussions")?.addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    try {
      const result = await api("/api/admin/rebuild-discussions", { method: "POST" });
      toast(`讨论片段已重建：${result.discussions} 个`);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      event.currentTarget.disabled = false;
    }
  });
  $("#rebuild-keywords-data")?.addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    event.currentTarget.textContent = "重建中";
    try {
      const result = await api("/api/admin/rebuild-keywords", { method: "POST" });
      toast(`关键词索引已重建：${result.keyword_rows} 行`);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      event.currentTarget.disabled = false;
      event.currentTarget.textContent = "重建关键词";
    }
  });
  $("#eval-baseline")?.addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    event.currentTarget.textContent = "评测中";
    try {
      const result = await api("/api/admin/eval-baseline", { method: "POST" });
      toast(`基线完成：${result.questions} 题，平均召回 ${result.avg_recall_at_10}，MRR ${result.avg_mrr}`);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      event.currentTarget.disabled = false;
      event.currentTarget.textContent = "跑检索基线";
    }
  });
}

function closeDrawer() {
  const root = $("#drawer-root");
  if (!root) return;
  root.innerHTML = "";
  document.body.style.overflow = "";
  state.drawerOpen = false;
}

function openDrawer(title, subtitle, body) {
  const root = $("#drawer-root");
  root.innerHTML = `
    <div class="drawer-backdrop" data-close-drawer></div>
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div class="drawer-head"><div><h2 id="drawer-title">${escapeHtml(title)}</h2><p>${escapeHtml(subtitle || "")}</p></div><button class="icon-btn" data-close-drawer aria-label="关闭"><svg style="width:18px;height:18px;margin:auto;fill:none;stroke:currentColor;stroke-width:1.8"><use href="#i-close"/></svg></button></div>
      <div class="drawer-body">${body}</div>
    </aside>`;
  document.body.style.overflow = "hidden";
  state.drawerOpen = true;
  const close = $(".drawer [data-close-drawer]", root);
  close?.focus();
}

async function openMessage(serverId) {
  try {
    const item = await api(`/api/messages/${encodeURIComponent(serverId)}?context=8`);
    const sender = displaySender(item);
    const before = item.context_before || [];
    const after = item.context_after || [];
    const context = [...before, item, ...after]
      .map(
        (message) => `
        <div class="detail-list-item ${message.server_id === serverId ? "current" : ""}">
          <div class="detail-meta"><strong>${escapeHtml(displaySender(message))}</strong><span>${escapeHtml(message.time_str)}</span><span>${escapeHtml(kindLabel(message.kind))}</span></div>
          <div style="margin-top:5px">${escapeHtml(message.text || `[${kindLabel(message.kind)}]`)}</div>
        </div>`
      )
      .join("");
    const links = (item.links || []).length
      ? item.links.map((link) => `<div class="detail-list-item">${escapeHtml(link.snapshot_text || "引用")}<small>${link.resolved ? "已解析到原消息" : "原消息不在当前导出范围"}</small></div>`).join("")
      : "";
    const attachments = (item.attachments || []).length
      ? item.attachments.map((att) => `<div class="detail-list-item">${escapeHtml(kindLabel(att.kind))} · ${escapeHtml(att.status)}${att.filename ? ` · ${escapeHtml(att.filename)}` : ""}<small>媒体未导出</small></div>`).join("")
      : "";
    const forward = (item.forward_messages || []).length
      ? item.forward_messages.map((fm) => `<div class="detail-list-item">${escapeHtml(fm.sender_name || "")}：${escapeHtml(fm.text || `[${kindLabel(fm.kind)}]`)}<small>转发内容</small></div>`).join("")
      : "";
    openDrawer(
      sender,
      `${item.time_str} · ${kindLabel(item.kind)} · ${item.server_id}`,
      `
      <div class="detail-block"><h3>原文</h3><div class="detail-text">${escapeHtml(item.text || "")}</div></div>
      ${item.quote_text ? `<div class="detail-block"><h3>引用</h3><div class="detail-quote">${escapeHtml(item.quote_text)}</div></div>` : ""}
      ${attachments ? `<div class="detail-block"><h3>附件</h3><div class="detail-list">${attachments}</div></div>` : ""}
      ${forward ? `<div class="detail-block"><h3>转发内容</h3><div class="detail-list">${forward}</div></div>` : ""}
      ${links ? `<div class="detail-block"><h3>引用关系</h3><div class="detail-list">${links}</div></div>` : ""}
      <div class="detail-block"><h3>上下文</h3><div class="detail-list">${context}</div></div>
      <div class="detail-block"><h3>定位</h3><div class="detail-meta">${escapeHtml(item.web_url)}</div></div>`
    );
  } catch (error) {
    toast(error.message, "error");
  }
}

async function openDiscussion(discussionId) {
  try {
    const item = await api(`/api/discussions/${encodeURIComponent(discussionId)}`);
    const messages = (item.messages || []).map((message) => messageHtml(message)).join("");
    const participants = (item.participants || [])
      .map((person) => `<span class="tag">${escapeHtml(person.display_name || person.wxid)} · ${fmtNumber(person.message_count)}</span>`)
      .join("");
    openDrawer(
      item.title || "讨论",
      `${item.start_text || ""} · ${fmtNumber(item.participants?.length || 0)} 位参与者 · ${fmtNumber(item.messages?.length || 0)} 条消息`,
      `
      ${item.core_question ? `<div class="detail-block"><h3>核心问题</h3><div class="detail-text">${escapeHtml(item.core_question)}</div></div>` : ""}
      <div class="detail-block"><h3>参与者</h3><div class="result-foot">${participants || "无"}</div></div>
      <div class="detail-block"><h3>讨论内容</h3><div class="chat-list" style="padding:0">${messages}</div></div>`
    );
  } catch (error) {
    toast(error.message, "error");
  }
}

async function route() {
  const { name, id, params } = parseHash();
  setNav(name);
  renderGlobalFilterUI();
  closeDrawer();
  const app = $("#app");
  try {
    if (name === "dashboard") await renderDashboard();
    else if (name === "analytics") await renderAnalytics(params);
    else if (name === "chat") await renderChat(params);
    else if (name === "search") await renderSearch(params);
    else if (name === "answer") await renderAnswer();
    else if (name === "topics") await renderTopics(params);
    else if (name === "discussions") {
      await renderDiscussions(params);
      if (id) await openDiscussion(id);
    } else if (name === "people") await renderPeople();
    else if (name === "me") await renderMe(params);
    else if (name === "compare") await renderCompare(params);
    else if (name === "views") await renderViews(params);
    else if (name === "data") await renderData();
    else if (name === "message" && id) {
      await renderChat();
      await openMessage(id);
    } else {
      location.hash = "#/dashboard";
      return;
    }
  } catch (error) {
    app.innerHTML = errorState(error);
  }
  requestAnimationFrame(() => app.focus({ preventScroll: true }));
}

function bindChrome() {
  $("#global-search")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = $("#global-q").value.trim();
    location.hash = `#/search${value ? `?q=${encodeURIComponent(value)}` : ""}`;
  });
  $("#menu-toggle")?.addEventListener("click", () => {
    $("#sidebar")?.classList.toggle("open");
  });
  $("#about-btn")?.addEventListener("click", () => {
    openDrawer(
      "关于群聊知识库",
      "本地数据工作台 · Phase 1",
      "<div class='detail-block'><h3>数据</h3><div class='detail-text'>原始聊天记录只读，统计和检索在本机完成。当前数据来自 Moect 导出，媒体本体未包含。</div></div><div class='detail-block'><h3>本地优先</h3><div class='detail-text'>Web 工作台和分析中心不依赖 Agent；云端 Agent 只会收到检索片段，并需要单独确认。</div></div>"
    );
  });
  document.addEventListener("click", (event) => {
    const messageButton = event.target.closest("[data-open-message]");
    if (messageButton) {
      const serverId = messageButton.getAttribute("data-open-message");
      if (serverId) openMessage(serverId);
    }
    if (event.target.closest("[data-close-drawer]")) closeDrawer();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.drawerOpen) closeDrawer();
  });
  window.addEventListener("hashchange", route);
}

async function init() {
  bindChrome();
  bindGlobalFilter();
  $("#me-btn")?.addEventListener("click", openIdentityPicker);
  renderMeButton();
  state.globalFilters = loadGlobalFilters();
  await loadMeta();
  if (!location.hash) history.replaceState(null, "", "#/dashboard");
  route();
}

document.addEventListener("DOMContentLoaded", init);
