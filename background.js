const looksLikeUrl = (s) =>
  /^https?:\/\//i.test(s) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(s) || /^localhost(:\d+)?(\/\S*)?$/.test(s);

const toUrl = (s) => (/^https?:\/\//i.test(s) ? s : "https://" + s);

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== "toggle-search") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "toggle" });
  } catch {
    // content script が未注入(拡張導入前に開いたタブ等)なら注入して再送
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
      await chrome.tabs.sendMessage(tab.id, { type: "toggle" });
    } catch {
      // chrome:// など注入不可のページ。バッジで知らせる
      chrome.action?.setBadgeText?.({ text: "×", tabId: tab.id });
    }
  }
});

async function suggest(q) {
  q = q.trim();
  const items = [];
  const seen = new Set();
  const add = (it) => {
    if (!it.url || seen.has(it.url)) return;
    seen.add(it.url);
    items.push(it);
  };
  const lq = q.toLowerCase();

  if (q) {
    if (looksLikeUrl(q)) items.push({ kind: "url", title: q, url: toUrl(q) });
    items.push({ kind: "search", title: `「${q}」を検索`, url: "search:" + q });
  }

  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    if (!q || (t.title || "").toLowerCase().includes(lq) || (t.url || "").toLowerCase().includes(lq)) {
      if (items.filter((i) => i.kind === "tab").length < 5)
        items.push({ kind: "tab", title: t.title || t.url, url: t.url, tabId: t.id, windowId: t.windowId });
    }
  }
  if (q) {
    const [bms, hist] = await Promise.all([
      chrome.bookmarks.search(q).catch(() => []),
      chrome.history.search({ text: q, maxResults: 8 }).catch(() => []),
    ]);
    bms.filter((b) => b.url).slice(0, 4).forEach((b) => add({ kind: "bookmark", title: b.title || b.url, url: b.url }));
    hist.forEach((h) => add({ kind: "history", title: h.title || h.url, url: h.url }));
  }
  return items.slice(0, 12);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "suggest") {
    suggest(msg.q).then(sendResponse);
    return true;
  }
  if (msg.type === "go") {
    const { item, newTab } = msg;
    (async () => {
      if (item.kind === "tab") {
        await chrome.tabs.update(item.tabId, { active: true });
        await chrome.windows.update(item.windowId, { focused: true });
      } else if (item.kind === "search") {
        await chrome.search.query({
          text: item.url.slice("search:".length),
          disposition: newTab ? "NEW_TAB" : "CURRENT_TAB",
        });
      } else if (newTab) {
        await chrome.tabs.create({ url: item.url });
      } else {
        await chrome.tabs.update(sender.tab.id, { url: item.url });
      }
      sendResponse(true);
    })();
    return true;
  }
});
