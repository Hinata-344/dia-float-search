(() => {
  if (window.__floatSearchLoaded) return;
  window.__floatSearchLoaded = true;

  const POS_KEY = "floatSearchPos";
  const svg = (d) =>
    `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    search: svg('<circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/>'),
    url: svg('<circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c2.2 2.2 2.2 11.8 0 14M10 3c-2.2 2.2-2.2 11.8 0 14"/>'),
    tab: svg('<rect x="3" y="4.5" width="14" height="11" rx="2.5"/><path d="M3 8h14"/>'),
    bookmark: svg('<path d="M6 3.5h8v13l-4-3-4 3z"/>'),
    history: svg('<circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.5 1.5"/>'),
  };
  const LABEL = { tab: "タブ", url: "移動", search: "検索", bookmark: "ブックマーク", history: "履歴" };

  let host = null, input, list, items = [], itemsQ = "", sel = 0, reqId = 0;

  const css = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .box {
      --bg: rgba(255,255,255,.82); --fg: #1c1c1e; --sub: rgba(28,28,30,.52);
      --line: rgba(0,0,0,.08); --hover: rgba(0,0,0,.05); --sel: rgba(0,0,0,.075);
      --chip: rgba(0,0,0,.06); --accent: #0a84ff; --shadow: 0 24px 70px rgba(0,0,0,.28), 0 2px 10px rgba(0,0,0,.1);
      position: fixed; width: 640px; max-width: 92vw; border-radius: 22px; overflow: hidden;
      background: var(--bg); color: var(--fg);
      -webkit-backdrop-filter: blur(40px) saturate(180%); backdrop-filter: blur(40px) saturate(180%);
      box-shadow: var(--shadow), inset 0 0 0 1px var(--line);
      font: 15px/1.4 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Hiragino Sans", sans-serif;
      animation: in .16s cubic-bezier(.2,.9,.3,1.1);
    }
    @media (prefers-color-scheme: dark) {
      .box { --bg: rgba(38,38,42,.82); --fg: #f5f5f7; --sub: rgba(245,245,247,.5);
        --line: rgba(255,255,255,.1); --hover: rgba(255,255,255,.06); --sel: rgba(255,255,255,.11);
        --chip: rgba(255,255,255,.1); --shadow: 0 24px 70px rgba(0,0,0,.55), 0 2px 10px rgba(0,0,0,.3); }
    }
    @keyframes in { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: none; } }
    .grip { height: 16px; cursor: grab; display: flex; align-items: center; justify-content: center; touch-action: none; }
    .grip::after { content: ""; width: 34px; height: 4px; border-radius: 2px; background: var(--line); transition: background .15s; }
    .grip:hover::after { background: var(--sub); }
    .grip.drag { cursor: grabbing; }
    .field { display: flex; align-items: center; gap: 12px; padding: 4px 22px 16px; color: var(--sub); }
    .field svg { width: 22px; height: 22px; flex: none; }
    input { all: unset; flex: 1; min-width: 0; font-size: 20px; letter-spacing: -.01em; color: var(--fg); caret-color: var(--accent); }
    input::placeholder { color: var(--sub); }
    .sep { height: 1px; background: var(--line); margin: 0 14px; }
    ul { list-style: none; margin: 0; padding: 8px; max-height: 380px; overflow-y: auto; }
    ul:empty { display: none; }
    ul:empty + .foot { border-top: none; }
    li { display: flex; align-items: center; gap: 12px; padding: 9px 12px; border-radius: 12px; cursor: pointer; }
    li.sel { background: var(--sel); }
    .ico { width: 28px; height: 28px; flex: none; border-radius: 8px; display: grid; place-items: center;
      background: var(--chip); color: var(--sub); overflow: hidden; }
    li.sel .ico { color: var(--accent); }
    .ico img { width: 18px; height: 18px; border-radius: 4px; }
    .main { flex: 1; min-width: 0; }
    .t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
    .u { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12px; color: var(--sub); }
    .tag { font-size: 11px; color: var(--sub); padding: 2px 8px; border-radius: 999px; background: var(--chip); flex: none; }
    .foot { display: flex; gap: 16px; padding: 10px 20px 12px; font-size: 11.5px; color: var(--sub); border-top: 1px solid var(--line); }
    kbd { font: inherit; font-size: 11px; padding: 1px 6px; margin-right: 5px; border-radius: 5px; background: var(--chip); }
    ul::-webkit-scrollbar { width: 0; }
  `;

  const faviconUrl = (pageUrl) =>
    chrome.runtime.getURL("/_favicon/") + "?pageUrl=" + encodeURIComponent(pageUrl) + "&size=32";

  async function open() {
    if (host) return input.focus();
    host = document.createElement("div");
    host.style.cssText = "all:initial; position:fixed; z-index:2147483647; top:0; left:0;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style>
      <div class="box">
        <div class="grip"></div>
        <div class="field">${ICON.search}<input placeholder="検索、または URL を入力" spellcheck="false" autocomplete="off"></div>
        <div class="sep"></div>
        <ul></ul>
        <div class="foot">
          <span><kbd>Enter</kbd>新しいタブ</span><span><kbd>⌥ Enter</kbd>このタブ</span>
          <span><kbd>↑↓</kbd>選択</span><span><kbd>Esc</kbd>閉じる</span>
        </div>
      </div>`;
    const box = root.querySelector(".box");
    const grip = root.querySelector(".grip");
    input = root.querySelector("input");
    list = root.querySelector("ul");
    document.documentElement.appendChild(host);

    const saved = (await chrome.storage.local.get(POS_KEY))[POS_KEY];
    let x = saved ? saved.x : (innerWidth - box.offsetWidth) / 2;
    let y = saved ? saved.y : innerHeight * 0.16;
    const place = () => {
      x = Math.min(Math.max(0, x), innerWidth - 120);
      y = Math.min(Math.max(0, y), innerHeight - 60);
      box.style.left = x + "px";
      box.style.top = y + "px";
    };
    place();

    grip.addEventListener("pointerdown", (e) => {
      const ox = e.clientX - x, oy = e.clientY - y;
      grip.setPointerCapture(e.pointerId);
      grip.classList.add("drag");
      const move = (ev) => { x = ev.clientX - ox; y = ev.clientY - oy; place(); };
      const up = () => {
        grip.classList.remove("drag");
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        chrome.storage.local.set({ [POS_KEY]: { x, y } });
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      e.preventDefault();
    });

    input.addEventListener("input", refresh);
    input.addEventListener("compositionend", refresh);
    input.addEventListener("keydown", onKey);
    for (const t of ["keyup", "keypress"]) input.addEventListener(t, (e) => e.stopPropagation());
    document.addEventListener("mousedown", outside, true);
    input.focus();
    refresh();
  }

  function close() {
    if (!host) return;
    document.removeEventListener("mousedown", outside, true);
    host.remove();
    host = null;
  }

  function outside(e) {
    if (host && !e.composedPath().includes(host)) close();
  }

  function onKey(e) {
    e.stopPropagation();
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") return close();
    const n = Math.max(items.length, 1);
    if (e.key === "ArrowDown") { sel = (sel + 1) % n; render(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { sel = (sel - 1 + n) % n; render(); e.preventDefault(); }
    else if (e.key === "Enter") { go(pick(), !e.altKey); e.preventDefault(); }
  }

  // 候補が最新の入力に追いついていない(IME確定直後に素早くEnterなど)場合は、入力文字から直接決める
  function pick() {
    const q = input.value.trim();
    if (itemsQ === q) return items[sel];
    if (!q) return null;
    const isUrl = /^https?:\/\//i.test(q) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(q) || /^localhost(:\d+)?(\/\S*)?$/.test(q);
    if (isUrl) return { kind: "url", title: q, url: /^https?:\/\//i.test(q) ? q : "https://" + q };
    return { kind: "search", title: q, url: "search:" + q };
  }

  async function refresh() {
    const id = ++reqId;
    const q = input.value.trim();
    const res = await chrome.runtime.sendMessage({ type: "suggest", q });
    if (id !== reqId || !host) return;
    itemsQ = q;
    items = res || [];
    sel = 0;
    render();
  }

  function render() {
    list.textContent = "";
    items.forEach((it, i) => {
      const li = document.createElement("li");
      if (i === sel) li.className = "sel";

      const ico = document.createElement("div");
      ico.className = "ico";
      const setFallback = () => { ico.innerHTML = ICON[it.kind] || ICON.url; };
      if (it.kind === "search" || !/^https?:/.test(it.url)) setFallback();
      else {
        const img = new Image();
        img.src = faviconUrl(it.url);
        img.onerror = setFallback;
        ico.append(img);
      }

      const main = document.createElement("div");
      main.className = "main";
      const t = document.createElement("div"); t.className = "t"; t.textContent = it.title;
      main.append(t);
      if (it.kind !== "search") {
        const u = document.createElement("div"); u.className = "u";
        u.textContent = it.sub || it.url.replace(/^https?:\/\/(www\.)?/, "");
        main.append(u);
      }
      const tag = document.createElement("span"); tag.className = "tag"; tag.textContent = LABEL[it.kind] || "";

      li.append(ico, main, tag);
      li.addEventListener("mousemove", () => { if (sel !== i) { sel = i; render(); } });
      li.addEventListener("click", () => go(it, true));
      list.append(li);
    });
    list.children[sel]?.scrollIntoView({ block: "nearest" });
  }

  function go(item, newTab) {
    if (!item) return;
    chrome.runtime.sendMessage({ type: "go", item, newTab });
    close();
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "toggle") host ? close() : open();
  });
})();
