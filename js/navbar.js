(() => {
  "use strict";

  const OWNER_EMAIL = "ulmworkhub@gmail.com";
  const items = [
    ["Home", "/", "⌂"],
    ["Jobs", "/jobs.html", "💼"],
    ["Earn", "/earn-hub.html", "💰"],
    ["Projects", "/projects.html", "📁"],
    ["Marketplace", "/marketplace.html", "🛒"],
    ["Games", "/games.html", "🎮"],
    ["Wallet", "/wallet.html", "💳"],
    ["Payment Center", "/payment-center.html", "▣"],
    ["Dashboard", "/dashboard.html", "◉"],
    ["Features", "/features.html", "✦"],
    ["Support", "/support.html", "🛟"],
    ["Code Lab", "/games.html#code-lab", "⌘"]
  ];

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  const currentPath = () => {
    const path = window.location.pathname;
    return path === "/" ? "/" : path.replace(/\/$/, "");
  };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const absolute = new URL(src, document.baseURI).href;
      if ([...document.scripts].some((script) => script.src === absolute)) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = absolute;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async function ensureAuth() {
    if (window.SFAuth && window.SF_SUPABASE) return true;
    try {
      if (!window.supabase) await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
      if (!window.ULM_WORKHUB_CONFIG && !window.ULMFLIX_CONFIG) await loadScript("/js/config.js");
      if (!window.SF_SUPABASE) await loadScript("/js/supabase-client.js");
      if (!window.SFAuth) await loadScript("/js/auth.js");
      return Boolean(window.SFAuth && window.SF_SUPABASE);
    } catch (error) {
      console.warn("ULM WorkHub authentication could not be initialized:", error);
      return false;
    }
  }

  function addStyles() {
    if (document.getElementById("ulm-navbar-refresh-style")) return;
    const style = document.createElement("style");
    style.id = "ulm-navbar-refresh-style";
    style.textContent = `
      [data-site-nav] .logo{display:flex;align-items:center;gap:10px;min-width:0;text-decoration:none}
      [data-site-nav] .logo-mark{width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;border-radius:13px;color:#f8fcff;font-size:14px;font-weight:1000;letter-spacing:-2px;background:linear-gradient(145deg,#8cf2ff 0%,#287ce7 48%,#182c6c 100%);border:1px solid rgba(157,225,255,.65);box-shadow:inset 0 2px 4px rgba(255,255,255,.55),inset 0 -5px 10px rgba(0,0,0,.3),0 5px 18px rgba(0,174,255,.24)}
      [data-site-nav] .logo-copy{display:flex;flex-direction:column;line-height:1.05;white-space:nowrap}
      [data-site-nav] .logo-copy strong{font-size:18px;font-weight:950;color:#f7faff;letter-spacing:.015em}
      [data-site-nav] .logo-copy strong em{font-style:normal;color:#54dff5}
      [data-site-nav] .logo-copy small{font-size:9px;font-weight:700;letter-spacing:.06em;color:#91a8c3;margin-top:4px}
      [data-site-nav] .menu-trigger{font-size:21px;line-height:1}
      [data-site-nav] .site-menu-links a{align-items:center}
      [data-site-nav] .site-menu-links a span:first-child{width:22px;text-align:center}
      [data-site-nav] .profile-dropdown{position:absolute;right:0;top:50px;width:250px;padding:10px;background:#111a27;border:1px solid #344255;border-radius:14px;box-shadow:0 18px 55px rgba(0,0,0,.45);z-index:1200}
      [data-site-nav] .profile-dropdown[hidden]{display:none}
      [data-site-nav] .profile-dropdown a,[data-site-nav] .profile-dropdown button{display:flex;width:100%;padding:10px 11px;border:0;border-radius:9px;background:transparent;color:#edf5ff;text-align:left;font:inherit;text-decoration:none;cursor:pointer}
      [data-site-nav] .profile-dropdown a:hover,[data-site-nav] .profile-dropdown button:hover{background:#202d40}
      [data-site-nav] .profile-dropdown .account-meta{padding:8px 10px 12px;margin-bottom:6px;border-bottom:1px solid #344255;overflow-wrap:anywhere}
      [data-site-nav] .profile-dropdown .account-meta small{display:block;color:#9aabc0;margin-top:4px}
      [data-site-nav] .profile-dropdown .logout{color:#ff8992}
      @media(max-width:980px){[data-site-nav] .desktop-nav{display:none}}
      @media(max-width:520px){[data-site-nav] .logo-mark{width:36px;height:36px;flex-basis:36px}[data-site-nav] .logo-copy strong{font-size:15px}[data-site-nav] .logo-copy small{font-size:8px}[data-site-nav] .nav-right{gap:6px}[data-site-nav] .menu-trigger{width:38px;height:38px}}
    `;
    document.head.appendChild(style);
  }

  function build() {
    const nav = document.querySelector("[data-site-nav]");
    if (!nav || nav.dataset.ready === "1") return;
    nav.dataset.ready = "1";
    addStyles();

    const path = currentPath();
    const primary = items.slice(0, 7);
    nav.innerHTML = `
      <a class="logo" href="/" aria-label="ULM WorkHub home">
        <span class="logo-mark" aria-hidden="true">UW</span>
        <span class="logo-copy"><strong>ULM <em>WorkHub</em></strong><small>Work. Sell. Buy. Play. Earn</small></span>
      </a>
      <div class="desktop-nav">${primary.map(([label, href, icon]) => `
        <a class="${path === href || (href !== "/" && path.endsWith(href)) ? "active" : ""}" href="${href}">${icon} ${label}</a>
      `).join("")}</div>
      <div class="nav-right">
        <div id="navAuth"><a class="btn btn-primary" href="/login.html">Login / Register</a></div>
        <button class="menu-trigger" id="menuTrigger" type="button" aria-label="Open navigation menu" aria-expanded="false">☰</button>
      </div>
      <div class="site-menu" id="siteMenu" hidden>
        <div class="site-menu-head"><b>ULM WorkHub</b><button class="menu-close" id="menuClose" type="button" aria-label="Close menu">×</button></div>
        <div class="site-menu-links">${items.map(([label, href, icon]) => `
          <a class="${path === href || (href !== "/" && path.endsWith(href)) ? "active" : ""}" href="${href}"><span>${icon}</span><span>${label}</span></a>
        `).join("")}</div>
      </div>`;

    const menu = nav.querySelector("#siteMenu");
    const trigger = nav.querySelector("#menuTrigger");
    const close = nav.querySelector("#menuClose");
    const setMenu = (open) => {
      menu.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
    };
    trigger.addEventListener("click", () => setMenu(menu.hidden));
    close.addEventListener("click", () => setMenu(false));
    document.addEventListener("click", (event) => {
      if (!menu.hidden && !menu.contains(event.target) && !trigger.contains(event.target)) setMenu(false);
    });
    nav.querySelectorAll('a[href="/games.html#code-lab"]').forEach((link) => {
      link.addEventListener("click", (event) => {
        if (/\/games\.html$/i.test(window.location.pathname) && typeof window.ULMWorkHubOpenCodeLab === "function") {
          event.preventDefault();
          setMenu(false);
          window.ULMWorkHubOpenCodeLab();
        }
      });
    });
    updateAuthUI();
  }

  async function updateAuthUI() {
    const host = document.getElementById("navAuth");
    if (!host) return;

    const loaded = await ensureAuth();
    let user = null;
    if (loaded) {
      try { user = await window.SFAuth.current(); } catch (error) {
        console.warn("Could not read the current WorkHub session:", error);
      }
    }

    if (!user) {
      host.innerHTML = '<a class="btn btn-primary" href="/login.html">Login / Register</a>';
      return;
    }

    let cached = {};
    try { cached = JSON.parse(localStorage.getItem("ULMFlix_current_user") || "{}"); } catch {}
    const email = String(user.email || "").trim().toLowerCase();
    const isAdmin = email === OWNER_EMAIL || user.app_metadata?.role === "admin" || cached.role === "admin" || cached.isAdmin === true;
    const name = esc(user.user_metadata?.full_name || user.user_metadata?.name || cached.name || email.split("@")[0] || "User");
    const avatar = esc(user.user_metadata?.avatar_url || user.user_metadata?.picture || cached.avatar || "/assets/images/placeholder-action.svg");

    host.innerHTML = `
      <div class="account-menu" style="position:relative">
        <button id="profileMenuBtn" type="button" aria-label="Account menu" aria-expanded="false" style="background:none;border:0;cursor:pointer;display:flex;align-items:center;gap:8px;color:inherit">
          <img src="${avatar}" alt="" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #55dff5">
          <span class="account-name" style="max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${name}</span>
        </button>
        <div id="profileDropdownMenu" class="profile-dropdown" hidden>
          <div class="account-meta"><b>${name}</b><small>${esc(email)}</small></div>
          <a href="/profile.html">◎ My Profile</a>
          <a href="/premium-profile.html">★ Premium Profile</a>
          <a href="/dashboard.html">◉ Dashboard</a>
          ${isAdmin ? '<a href="/admin/">⚙ Owner Console</a>' : ""}
          <button id="logoutBtn" class="logout" type="button">↪ Logout</button>
        </div>
      </div>`;

    const button = host.querySelector("#profileMenuBtn");
    const dropdown = host.querySelector("#profileDropdownMenu");
    const logout = host.querySelector("#logoutBtn");
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      dropdown.hidden = !dropdown.hidden;
      button.setAttribute("aria-expanded", String(!dropdown.hidden));
    });
    document.addEventListener("click", (event) => {
      if (!dropdown.hidden && !dropdown.contains(event.target) && !button.contains(event.target)) {
        dropdown.hidden = true;
        button.setAttribute("aria-expanded", "false");
      }
    });
    logout.addEventListener("click", async () => {
      logout.disabled = true;
      logout.textContent = "Logging out…";
      try {
        if (window.SFAuth?.logout) await window.SFAuth.logout();
      } catch (error) {
        console.error("WorkHub logout failed:", error);
        logout.disabled = false;
        logout.textContent = "↪ Logout";
        return;
      }
      ["ULM WorkHub_current_user", "ULMFlix_current_user", "ULMFlix_user"].forEach((key) => localStorage.removeItem(key));
      sessionStorage.removeItem("ulm-workhub-return-to");
      window.location.replace("/login.html");
    });
  }

  document.addEventListener("DOMContentLoaded", build);
})();
