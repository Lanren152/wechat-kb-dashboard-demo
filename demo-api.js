(() => {
  const originalFetch = window.fetch.bind(window);
  const fixtures = window.DEMO_FIXTURES || {};

  function normalize(pathname, search) {
    const params = new URLSearchParams(search || "");
    const sorted = [...params.entries()]
      .filter(([, value]) => value !== "")
      .sort(([a], [b]) => a.localeCompare(b));
    const query = new URLSearchParams(sorted).toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  function lookup(method, pathname, search) {
    const candidates = [];
    let decoded = pathname;
    try { decoded = decodeURIComponent(pathname); } catch (_) { /* keep raw */ }
    for (const path of [decoded, pathname]) {
      candidates.push(`${method} ${normalize(path, search)}`);
      candidates.push(`${method} ${path}`);
    }
    for (const key of candidates) {
      if (fixtures[key]) return fixtures[key];
    }
    return null;
  }

  window.fetch = async (input, init = {}) => {
    const raw = typeof input === "string" ? input : input.url;
    let url;
    try { url = new URL(raw, window.location.href); } catch (_) { return originalFetch(input, init); }
    if (!url.pathname.startsWith("/api/")) return originalFetch(input, init);
    const method = (init.method || "GET").toUpperCase();
    const writePath = url.pathname.startsWith("/api/admin/") || url.pathname.includes("/review") || url.pathname === "/api/import" || url.pathname === "/api/import-dir";
    if (writePath && method !== "GET") {
      return new Response(JSON.stringify({ detail: "静态演示：这里不会执行写入" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    let data = lookup(method, url.pathname, url.search);
    if (data && url.pathname === "/api/answer" && method === "POST") {
      try {
        const payload = JSON.parse(init.body || "{}");
        data = { ...data, question: payload.question || data.question, answer: data.answer };
      } catch (_) { /* keep fixture */ }
    }
    if (data !== null) {
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    const fallback = fallbackFor(url.pathname);
    if (fallback) {
      return new Response(JSON.stringify(fallback), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ detail: "静态演示：这个请求没有预置数据" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  };

  function template(prefix) {
    const key = Object.keys(fixtures).find((item) => item.startsWith(prefix) && !item.includes("?"));
    return key ? JSON.parse(JSON.stringify(fixtures[key])) : null;
  }

  function fallbackFor(pathname) {
    let decoded = pathname;
    try { decoded = decodeURIComponent(pathname); } catch (_) { /* keep raw */ }
    if (decoded.startsWith("/api/messages/")) {
      const item = template("GET /api/messages/");
      if (item) {
        const id = decoded.split("/").pop();
        item.server_id = id;
        item.text = "演示消息：这里展示消息详情和前后文的排版。";
        return item;
      }
    }
    if (decoded.startsWith("/api/discussions/")) {
      const item = template("GET /api/discussions/");
      if (item) {
        const id = decoded.split("/").pop();
        item.id = Number(id) || item.id;
        item.title = "演示讨论：黄金短期怎么看";
        return item;
      }
    }
    if (decoded.startsWith("/api/analytics/keywords/")) {
      const item = template("GET /api/analytics/keywords/");
      if (item) return item;
    }
    return null;
  }

  function banner() {
    if (document.querySelector(".demo-banner")) return;
    const node = document.createElement("div");
    node.className = "demo-banner";
    node.innerHTML = '<strong>静态快照</strong><span>合成演示数据 · 筛选和写入不会执行 · 只用于界面评审</span>';
    document.body.insertBefore(node, document.body.firstChild);
  }

  document.addEventListener("DOMContentLoaded", banner);
})();
