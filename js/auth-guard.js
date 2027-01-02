(function () {
  "use strict";

  const PUBLIC = new Set([
    "/","/index.html","/login.html","/register.html","/reset-password.html",
    "/auth-callback.html","/auth-callback","/auth/callback","/welcome.html","/menu.html","/about.html","/contact.html",
    "/privacy.html","/terms.html","/dmca.html","/guides.html","/features.html"
  ]);

  function normalizedPath() {
    let p = location.pathname || "/";
    if (p.length > 1) p = p.replace(/\/+$/, "");
    return p;
  }

  function isAdminPath(p) {
    return p === "/admin" || p.startsWith("/admin/");
  }

  async function loadDeps() {
    if (!window.SF_SUPABASE) {
      if (!window.supabase) {
        await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
          s.onload = resolve; s.onerror = reject;
          document.head.appendChild(s);
        });
      }
      if (!window.ULMFLIX_CONFIG) {
        await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "/js/config.js";
          s.onload = resolve; s.onerror = reject;
          document.head.appendChild(s);
        });
      }
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "/js/supabase-client.js";
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    if (!window.SFAuth) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "/js/auth.js";
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
  }

  function loginUrl() {
    const current = location.pathname + location.search + location.hash;
    return "/login.html?redirect=" + encodeURIComponent(current);
  }

  async function protect() {
    // navbar.js owns the single global auth gate on normal WorkHub pages.
    // Avoid a second independent getUser/redirect race on the same document.
    if (window.__ULM_AUTH_GATE__) return;
    const p = normalizedPath();
    if (PUBLIC.has(p)) return;

    try {
      await loadDeps();
      const user = await window.SFAuth.current();
      if (!user) {
        location.replace(loginUrl());
        return;
      }

      if (isAdminPath(p)) {
        const { data, error } = await window.SF_SUPABASE
          .from("profiles")
          .select("role,account_status")
          .eq("id", user.id)
          .maybeSingle();

        if (error || data?.role !== "admin" || data?.account_status !== "active") {
          location.replace("/dashboard.html");
          return;
        }
      }
    } catch (err) {
      console.error("Authentication guard failed:", err);
      location.replace(loginUrl());
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", protect, { once: true });
  } else {
    protect();
  }
})();
