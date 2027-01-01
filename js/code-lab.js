(() => {
  "use strict";

  const STORAGE_KEY = "ulm_workhub_code_lab_v4";
  let currentTab = "html";
  let code = null;

  const DEFAULT_CODE = {
    html: `<div class="demo">
  <h1>🚀 ULM WorkHub</h1>
  <p>Build and test HTML, CSS and JavaScript here.</p>
  <button id="helloBtn">Click Me</button>
  <p id="output"></p>
</div>`,

    css: `body {
  margin: 0;
  padding: 30px;
  font-family: Arial, sans-serif;
  background: #0b1220;
  color: #fff;
}

.demo {
  max-width: 650px;
  margin: auto;
  padding: 30px;
  border-radius: 20px;
  background: #111c30;
  text-align: center;
  box-shadow: 0 20px 60px rgba(0,0,0,.35);
}

button {
  border: 0;
  padding: 12px 20px;
  border-radius: 10px;
  cursor: pointer;
  font-weight: 700;
}

#output {
  margin-top: 20px;
  color: #55e6c1;
}`,

    js: `const button = document.getElementById("helloBtn");
const output = document.getElementById("output");

if (button && output) {
  button.addEventListener("click", () => {
    output.textContent = "✅ JavaScript is working!";
  });
}`
  };

  const $ = (s) => document.querySelector(s);

  function cloneDefault() {
    return {
      html: DEFAULT_CODE.html,
      css: DEFAULT_CODE.css,
      js: DEFAULT_CODE.js
    };
  }

  function loadSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefault();

      const parsed = JSON.parse(raw);

      return {
        html: typeof parsed.html === "string" ? parsed.html : DEFAULT_CODE.html,
        css: typeof parsed.css === "string" ? parsed.css : DEFAULT_CODE.css,
        js: typeof parsed.js === "string" ? parsed.js : DEFAULT_CODE.js
      };
    } catch (e) {
      console.warn("[Code Lab] Saved code unavailable:", e);
      return cloneDefault();
    }
  }

  code = loadSaved();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(code));
    } catch (e) {
      console.warn("[Code Lab] Could not save code:", e);
    }
  }

  function elements() {
    return {
      modal: $("#codeLabModal"),
      editor: $("#codeEditor"),
      preview: $("#codePreview"),
      title: $("#codeEditorTitle"),
      tabs: Array.from(document.querySelectorAll(".code-tab")),
      run: $("#codeRun"),
      reset: $("#codeReset"),
      template: $("#codeTemplate"),
      clear: $("#codeClear"),
      close: $("#codeLabClose")
    };
  }

  function setEditor() {
    const { editor, title, tabs } = elements();
    if (!editor) return;

    editor.value = code[currentTab] || "";

    if (title) {
      title.textContent =
        currentTab === "html" ? "HTML" :
        currentTab === "css" ? "CSS" : "JavaScript";
    }

    tabs.forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.tab === currentTab);
    });
  }

  function sync() {
    const { editor } = elements();
    if (!editor) return;
    code[currentTab] = editor.value;
    save();
  }

  function switchTab(tab) {
    if (!["html", "css", "js"].includes(tab)) return;
    sync();
    currentTab = tab;
    setEditor();
  }

  function escapeScript(value) {
    return String(value || "").replace(/<\/script/gi, "<\\/script");
  }

  function buildDocument() {
    const html = code.html || "";
    const css = code.css || "";
    const js = escapeScript(code.js || "");

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ULM WorkHub Code Lab</title>
<style>
${css}
</style>
</head>
<body>
${html}
<script>
(() => {
  "use strict";
  try {
${js}
  } catch (error) {
    const box = document.createElement("pre");
    box.style.cssText =
      "margin:20px;padding:15px;background:#300;color:#ffb4b4;" +
      "border-radius:10px;white-space:pre-wrap;font-family:monospace;";
    box.textContent = "JavaScript Error: " +
      (error && error.message ? error.message : String(error));
    document.body.appendChild(box);
  }
})();
<\/script>
</body>
</html>`;
  }

  function run() {
    sync();

    const { preview } = elements();
    if (!preview) return;

    preview.srcdoc = buildDocument();
  }

  function clearPreview() {
    const { preview } = elements();
    if (!preview) return;

    preview.srcdoc = `<!doctype html>
<html>
<body style="
  margin:0;min-height:100vh;display:flex;align-items:center;
  justify-content:center;background:#080d16;color:#94a3b8;
  font-family:Arial,sans-serif;text-align:center;">
  <div>
    <strong>Preview cleared</strong>
    <p>Click "Run Code" to preview your project.</p>
  </div>
</body>
</html>`;
  }

  function reset() {
    code = cloneDefault();
    currentTab = "html";
    save();
    setEditor();
    run();
  }

  function example() {
    code = {
      html: `<div class="card">
  <div class="icon">💼</div>
  <h1>Freelance Dashboard</h1>
  <p>Build your career with ULM WorkHub.</p>
  <div class="stats">
    <div><strong>24</strong><span>Projects</span></div>
    <div><strong>৳12,500</strong><span>Earnings</span></div>
    <div><strong>98%</strong><span>Rating</span></div>
  </div>
  <button id="startBtn">Start Working</button>
  <p id="message"></p>
</div>`,

      css: `* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 30px;
  font-family: Arial, sans-serif;
  background: #07111d;
  color: white;
}

.card {
  width: min(620px, 100%);
  padding: 35px;
  border: 1px solid rgba(255,255,255,.1);
  border-radius: 24px;
  background: rgba(17,28,48,.94);
  box-shadow: 0 30px 80px rgba(0,0,0,.4);
  text-align: center;
}

.icon { font-size: 50px; }

.stats {
  display: grid;
  grid-template-columns: repeat(3,1fr);
  gap: 12px;
  margin: 25px 0;
}

.stats div {
  padding: 16px;
  border-radius: 14px;
  background: rgba(255,255,255,.05);
}

.stats strong {
  display: block;
  font-size: 20px;
  color: #5eead4;
}

.stats span {
  display: block;
  margin-top: 5px;
  font-size: 12px;
  color: #94a3b8;
}

button {
  border: 0;
  border-radius: 12px;
  padding: 13px 22px;
  background: #14b8a6;
  color: white;
  font-weight: 700;
  cursor: pointer;
}

#message { min-height: 22px; color: #5eead4; }

@media (max-width: 600px) {
  .stats { grid-template-columns: 1fr; }
}`,

      js: `const button = document.getElementById("startBtn");
const message = document.getElementById("message");

if (button && message) {
  button.addEventListener("click", () => {
    message.textContent = "🎉 Your project workspace is ready!";
  });
}`
    };

    currentTab = "html";
    save();
    setEditor();
    run();
  }

  function openCodeLab() {
    const { modal, editor } = elements();

    if (!modal) {
      console.warn("[Code Lab] #codeLabModal not found.");
      return;
    }

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("code-lab-open");

    setEditor();

    setTimeout(() => {
      if (editor) editor.focus();
      run();
    }, 0);

    history.replaceState(null, "", "#code-lab");
  }

  function closeCodeLab() {
    const { modal } = elements();
    if (!modal) return;

    sync();
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("code-lab-open");

    if (location.hash === "#code-lab") {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function handleHash() {
    if (location.hash.toLowerCase() === "#code-lab") {
      openCodeLab();
    }
  }

  function bind() {
    const { editor, tabs, run: runBtn, reset: resetBtn,
      template, clear, close, modal } = elements();

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => switchTab(tab.dataset.tab));
    });

    editor?.addEventListener("input", () => {
      code[currentTab] = editor.value;
      save();
    });

    editor?.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        editor.value =
          editor.value.slice(0, start) + "  " + editor.value.slice(end);
        editor.selectionStart = editor.selectionEnd = start + 2;
        code[currentTab] = editor.value;
        save();
      }

      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        run();
      }

      if (event.key === "Escape") closeCodeLab();
    });

    runBtn?.addEventListener("click", run);
    resetBtn?.addEventListener("click", reset);
    template?.addEventListener("click", example);
    clear?.addEventListener("click", clearPreview);
    close?.addEventListener("click", closeCodeLab);

    modal?.addEventListener("click", (event) => {
      if (event.target === modal) closeCodeLab();
    });

    window.addEventListener("hashchange", handleHash);
  }

  function init() {
    if (!elements().editor) {
      console.warn("[Code Lab] Editor not found.");
      return;
    }

    bind();
    setEditor();

    // Required global API for the 3-dot navbar.
    window.ULMWorkHubOpenCodeLab = openCodeLab;
    window.ULMWorkHubCloseCodeLab = closeCodeLab;

    handleHash();
    console.log("[Code Lab] Ready.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
