async function renderAnswer() {
  const app = $("#app");
  app.innerHTML = `
    <div class="page-head"><div><h2>研究问答</h2><p>先检索本群原文，再给出可核对的证据摘要。每条依据都能打开原始消息。</p></div><div class="page-actions"><span class="tag">本地检索 · 0 Token</span></div></div>
    <form class="answer-shell card" id="answer-form">
      <label for="answer-q">你想知道什么？</label>
      <div class="answer-input-row"><textarea class="input answer-input" id="answer-q" name="question" rows="3" placeholder="例如：黄岩这三天怎么看银行红利？航运油运最近有哪些讨论？"></textarea><button class="btn primary" type="submit">检索证据</button></div>
      <p class="hint">这是本地证据摘要，不是生成式 AI 结论。需要深入分析时，复制证据给 Agent。</p>
    </form>
    <div id="answer-body">${emptyState("从一个问题开始", "例如“黄岩怎么看银行红利”“铝的估值有哪些分歧”。")}</div>`;
  $("#answer-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const question = String(new FormData(event.currentTarget).get("question") || "").trim();
    if (!question) return toast("先输入问题", "error");
    const body = $("#answer-body");
    body.innerHTML = `<div class="loading-panel"><div class="spinner"></div><p>正在检索本地证据</p></div>`;
    try {
      const data = await api("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, limit: 6, context: 2 }),
      });
      renderAnswerResult(body, data);
    } catch (error) {
      body.innerHTML = errorState(error);
    }
  });
}

function renderAnswerResult(body, data) {
  if (!data.evidence?.length && !data.insight) {
    body.innerHTML = emptyState("没有找到足够证据", "换一个更具体的关键词，或先去全局搜索。");
    return;
  }
  const terms = (data.terms || []).map((term) => `<span class="tag">${escapeHtml(term)}</span>`).join("");
  const insight = data.insight ? renderInsight(data.insight) : "";
  const evidence = (data.evidence || []).map((item) => `
    <article class="answer-evidence-item">
      <div class="result-head"><span class="result-sender">${escapeHtml(item.sender)}</span><span class="result-time">${escapeHtml(item.time)}</span></div>
      <div class="result-text">${escapeHtml((item.text || "").slice(0, 420))}${(item.text || "").length > 420 ? "…" : ""}</div>
      ${item.quote_text ? `<div class="message-quote">引用：${escapeHtml(item.quote_text)}</div>` : ""}
      <div class="result-foot">
        <span class="mono">${escapeHtml(item.server_id)}</span>
        ${item.discussion_id ? `<a class="link-btn" href="#/discussions/${item.discussion_id}">讨论 #${item.discussion_id}</a>` : ""}
        <span class="result-actions"><button class="link-btn" data-open-message="${escapeHtml(item.server_id)}">查看原文</button></span>
      </div>
    </article>`).join("");
  body.innerHTML = `
    <section class="answer-result card">
      <div class="answer-badge">${data.mode === "local-insight" ? "本地结构化分析 · 不是生成式结论" : "本地证据摘要 · 不是生成式 AI 结论"}</div>
      <h3>${escapeHtml(data.question)}</h3>
      <p class="answer-text">${escapeHtml(data.answer)}</p>
      <div class="result-foot"><span>涉及 ${fmtNumber(data.total_hits)} 条命中</span>${data.sender_filter ? `<span class="tag">人物：${escapeHtml(data.sender_filter)}</span>` : ""}${data.analysis?.date_label ? `<span class="tag">时间：${escapeHtml(data.analysis.date_label)}</span>` : ""}${terms}</div>
      <div class="answer-actions"><button class="btn primary" id="copy-agent">复制给 Agent</button><a class="btn" href="#/search?q=${encodeURIComponent((data.terms || [])[0] || data.question)}">去全局搜索</a></div>
    </section>
    ${insight}
    ${evidence ? `<section class="answer-evidence card"><div class="card-head"><div><h3>可核对原文</h3><p>按稳定 server_id 引用；点击查看上下文</p></div></div>${evidence}</section>` : ""}`;
  $("#copy-agent")?.addEventListener("click", async () => {
    const prompt = `请基于以下群聊证据回答：${data.question}\n\n${data.insight ? `${data.answer}\n\n` : ""}${(data.evidence || []).map((item) => `[${item.server_id}] ${item.time} ${item.sender}：${item.text}`).join("\n")}\n\n要求：每条结论标注 server_id；证据不足时明确说不足。`;
    try {
      await navigator.clipboard.writeText(prompt);
      toast("已复制给 Agent 的提示词");
    } catch (_) {
      toast("复制失败，请手动选择原文", "error");
    }
  });
}

function renderInsight(insight) {
  const stats = (insight.stats || []).map((item) => `<div class="insight-stat"><span>${escapeHtml(item.label)}</span><strong>${escapeHtml(item.value)}</strong></div>`).join("");
  const items = (insight.items || []).map((item) => {
    const pairs = (item.pairs || []).map((pair) => `
      <div class="insight-pair">
        <div><span class="insight-who">${escapeHtml(pair.claim.sender)}</span>${escapeHtml(pair.claim.text)}</div>
        <div><span class="insight-who">${escapeHtml(pair.reply.sender)}</span>${escapeHtml(pair.reply.text)}</div>
      </div>`).join("");
    return `<article class="insight-item">
      <div class="insight-head"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.subtitle || "")}</span></div>
      ${item.text ? `<p>${escapeHtml(item.text)}</p>` : ""}
      ${pairs}
      ${item.url ? `<a class="link-btn" href="${escapeHtml(item.url)}">${item.url.includes("/message/") ? "查看原文" : "查看讨论"}</a>` : ""}
    </article>`;
  }).join("");
  return `<section class="answer-insight card"><div class="card-head"><div><h3>${escapeHtml(insight.title)}</h3><p>统计和原文都由本地数据算出，可逐条核对</p></div></div><div class="insight-stats">${stats}</div><div class="insight-list">${items}</div></section>`;
}
