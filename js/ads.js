(() => {
  "use strict";

  const DEFAULTS = {
    enabled: false,
    publisher_id: "",
    auto_ads: false,
    require_consent: true,
    top_slot: "",
    mid_slot: "",
    bottom_slot: ""
  };

  const CONSENT_KEY = "ulm_ads_consent_v2";
  const LOCAL_KEY = "ulm_ads_runtime_config_v1";
  let settings = { ...DEFAULTS };

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

  function localSettings() {
    try {
      const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null");
      return v && typeof v === "object" ? { ...DEFAULTS, ...v } : null;
    } catch (_) { return null; }
  }

  function validPublisher(id) {
    return /^ca-pub-\d{16}$/.test(String(id || "").trim());
  }

  async function loadSettings() {
    const cfg = window.ULM_WORKHUB_CONFIG || {};
    settings = {
      ...DEFAULTS,
      enabled: cfg.ADSENSE_ENABLED === true,
      publisher_id: cfg.ADSENSE_PUBLISHER_ID || "",
      auto_ads: cfg.ADSENSE_AUTO_ADS === true,
      require_consent: cfg.ADSENSE_REQUIRE_CONSENT !== false,
      top_slot: cfg.ADSENSE_SLOTS?.GLOBAL_TOP || "",
      mid_slot: cfg.ADSENSE_SLOTS?.GLOBAL_MID || "",
      bottom_slot: cfg.ADSENSE_SLOTS?.GLOBAL_BOTTOM || ""
    };

    const local = localSettings();
    if (local) settings = { ...settings, ...local };

    const columns = "enabled,publisher_id,auto_ads,require_consent,top_slot,mid_slot,bottom_slot";
    try {
      const client = window.SF_SUPABASE;
      if (client) {
        const { data, error } = await client
          .from("ad_settings")
          .select(columns)
          .eq("id", 1)
          .maybeSingle();
        if (!error && data) settings = { ...settings, ...data };
      } else {
        const cfg2 = window.ULM_WORKHUB_CONFIG || {};
        const url = String(cfg2.SUPABASE_URL || "").replace(/\/$/, "");
        const key = String(cfg2.SUPABASE_PUBLISHABLE_KEY || "");
        if (url && key) {
          const res = await fetch(`${url}/rest/v1/ad_settings?id=eq.1&select=${encodeURIComponent(columns)}`, {
            headers: { apikey: key, Authorization: `Bearer ${key}` }
          });
          if (res.ok) {
            const rows = await res.json();
            if (rows[0]) settings = { ...settings, ...rows[0] };
          }
        }
      }
    } catch (e) {
      console.warn("[ULM Ads] Database settings unavailable; using local/config settings.", e);
    }
  }

  function consentGranted() {
    if (settings.require_consent === false) return true;
    return localStorage.getItem(CONSENT_KEY) === "granted";
  }

  function ensureContainer(position, slotKey) {
    let el = document.querySelector(`[data-ulm-ad-position="${position}"]`);
    if (el) return el;

    el = document.createElement("section");
    el.className = `ulm-site-ad ulm-site-ad-${position}`;
    el.dataset.ulmAdPosition = position;
    el.dataset.adSlotKey = slotKey;
    el.innerHTML = `<div class="ulm-ad-inner"><span>Advertisement</span></div>`;

    if (position === "top") {
      const nav = document.querySelector("nav[data-site-nav], nav.nav, .nav");
      if (nav?.parentNode) nav.parentNode.insertBefore(el, nav.nextSibling);
      else document.body.prepend(el);
    } else if (position === "bottom") {
      const footer = document.querySelector("footer.footer, footer");
      if (footer?.parentNode) footer.parentNode.insertBefore(el, footer);
      else document.body.appendChild(el);
    } else {
      const main = document.querySelector("main");
      const footer = document.querySelector("footer.footer, footer");
      if (main) {
        const existing = main.querySelector(".section, section, .container");
        if (existing?.parentNode) existing.parentNode.insertBefore(el, existing.nextSibling);
        else main.appendChild(el);
      } else if (footer?.parentNode) {
        footer.parentNode.insertBefore(el, footer);
      } else document.body.appendChild(el);
    }
    return el;
  }

  function styleOnce() {
    if (document.getElementById("ulm-ads-runtime-style")) return;
    const style = document.createElement("style");
    style.id = "ulm-ads-runtime-style";
    style.textContent = `
      .ulm-site-ad{width:100%;box-sizing:border-box;margin:18px auto;display:block}
      .ulm-ad-inner{width:min(1100px,calc(100% - 28px));min-height:90px;margin:auto;border:1px solid rgba(148,163,184,.14);border-radius:14px;display:flex;align-items:center;justify-content:center;overflow:hidden}
      .ulm-ad-inner > span{font:12px/1.4 Arial,sans-serif;color:#94a3b8}
      .ulm-site-ad-top{margin-top:8px}
      .ulm-site-ad-bottom{margin-bottom:8px}
      .ads-consent{position:fixed;left:16px;right:16px;bottom:16px;z-index:99999;background:#111827;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:16px;display:flex;justify-content:space-between;gap:16px;align-items:center;box-shadow:0 20px 60px rgba(0,0,0,.35)}
      .ads-consent p{margin:6px 0 0;color:#cbd5e1;font-size:13px}
      .ads-consent-actions{display:flex;gap:8px;flex-wrap:wrap}
      .ads-consent button{border:1px solid rgba(255,255,255,.16);border-radius:9px;padding:9px 12px;cursor:pointer;background:#1f2937;color:#fff}
      .ads-consent .btn-primary{background:#14b8a6}
      @media(max-width:700px){.ads-consent{flex-direction:column;align-items:stretch}.ads-consent-actions button{width:100%}}
    `;
    document.head.appendChild(style);
  }

  function renderAd(el, slotId) {
    const publisher = String(settings.publisher_id || "").trim();
    if (!settings.enabled || !validPublisher(publisher) || !consentGranted()) {
      el.innerHTML = "";
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
      const wrapper = el.closest(".ulm-site-ad") || el.closest(".ad-slot") || el;
      wrapper.hidden = true;
      wrapper.style.display = "none";
      return;
    }

    el.hidden = false;
    el.removeAttribute("aria-hidden");
    const wrapper = el.closest(".ulm-site-ad") || el.closest(".ad-slot") || el;
    wrapper.hidden = false;
    wrapper.style.display = "";
    el.innerHTML = "";
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.dataset.adClient = publisher;
    if (slotId) ins.dataset.adSlot = String(slotId);
    ins.dataset.adFormat = "auto";
    ins.dataset.fullWidthResponsive = "true";
    el.appendChild(ins);

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (e) {
      console.warn("[ULM Ads] Ad unit initialization failed.", e);
    }
  }

  function loadScript() {
    const publisher = String(settings.publisher_id || "").trim();
    if (!settings.enabled || !validPublisher(publisher) || !consentGranted()) return;
    if (document.querySelector("script[data-ulm-adsense]")) return;

    const script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.ulmAdsense = "1";
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisher)}`;
    document.head.appendChild(script);

    if (settings.auto_ads) {
      const cfg = window.ULM_WORKHUB_CONFIG || {};
      cfg.ADSENSE_AUTO_ADS = true;
    }
  }

  function render() {
    styleOnce();

    // Pages may already have explicit slots. Keep those and render them.
    document.querySelectorAll("[data-ad-slot]").forEach(slot => {
      const explicit = String(slot.dataset.adSlot || "").trim();
      const key = String(slot.dataset.adSlotKey || "").trim();
      const map = {
        GLOBAL_TOP: settings.top_slot,
        GLOBAL_MID: settings.mid_slot,
        GLOBAL_BOTTOM: settings.bottom_slot,
        HOME_MID: settings.mid_slot || explicit
      };
      renderAd(slot, explicit || map[key] || "");
    });

    const isAdmin = location.pathname.includes("/admin/");
    if (!isAdmin) {
      const top = ensureContainer("top", "GLOBAL_TOP");
      const mid = ensureContainer("mid", "GLOBAL_MID");
      const bottom = ensureContainer("bottom", "GLOBAL_BOTTOM");
      renderAd(top, settings.top_slot);
      renderAd(mid, settings.mid_slot);
      renderAd(bottom, settings.bottom_slot);
    }

    loadScript();
  }

  function consentBanner() {
    if (!settings.enabled || !validPublisher(settings.publisher_id) || settings.require_consent === false) return;
    if (localStorage.getItem(CONSENT_KEY)) return;

    const el = document.createElement("div");
    el.className = "ads-consent";
    el.innerHTML = `
      <div>
        <strong>Advertising preferences</strong>
        <p>ULM WorkHub uses advertising technologies where enabled. You can choose whether to allow advertising.</p>
      </div>
      <div class="ads-consent-actions">
        <button type="button" data-ads-decline>Continue without advertising</button>
        <button type="button" class="btn-primary" data-ads-accept>Allow advertising</button>
      </div>`;
    document.body.appendChild(el);

    el.querySelector("[data-ads-accept]").onclick = () => {
      localStorage.setItem(CONSENT_KEY, "granted");
      el.remove();
      render();
    };
    el.querySelector("[data-ads-decline]").onclick = () => {
      localStorage.setItem(CONSENT_KEY, "denied");
      el.remove();
      render();
    };
  }

  window.ULMAds = {
    resetConsent() {
      localStorage.removeItem(CONSENT_KEY);
      location.reload();
    },
    consent() {
      return localStorage.getItem(CONSENT_KEY) || "unset";
    },
    async reload() {
      await loadSettings();
      render();
    }
  };

  document.addEventListener("DOMContentLoaded", async () => {
    await loadSettings();
    consentBanner();
    render();
  });
})();