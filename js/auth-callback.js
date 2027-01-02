(async function () {
  "use strict";

  const fallback = "/index.html";
  const url = new URL(window.location.href);
  const params = url.searchParams;

  // Hand the OAuth code back to Android so its original WebView can complete the PKCE exchange.
  if (params.get("native") === "1") {
    const handoff = new URL("ulmworkhub://auth-callback");
    ["code", "state", "error", "error_description", "redirect"].forEach((key) => {
      const value = params.get(key);
      if (value) handoff.searchParams.set(key, value);
    });
    window.location.replace(handoff.toString());
    return;
  }

  function safeRedirect(value) {
    if (!value) return fallback;
    try {
      const decoded = decodeURIComponent(value);
      if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes(String.fromCharCode(92))) return fallback;
      return decoded === "/" ? fallback : decoded;
    } catch {
      return fallback;
    }
  }

  function showMessage(text, isError = false) {
    const message = document.getElementById("callbackMessage");
    if (!message) return;
    message.textContent = text;
    message.classList.toggle("error", isError);
  }

  try {
    const error = params.get("error");
    const errorDescription = params.get("error_description");
    if (error) throw new Error(errorDescription || error || "Authentication failed.");

    const supabase = window.SF_SUPABASE;
    if (!supabase) throw new Error("Supabase client is not available.");

    showMessage("Completing secure authentication...");

    const code = params.get("code");
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));

    // PKCE callback: exchange the one-time authorization code using the
    // verifier stored by supabase-js on this exact origin.
    if (code) {
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) {
        const message = String(exchangeError.message || exchangeError);
        if (/code verifier|pkce|verifier/i.test(message)) {
          throw new Error("Google sign-in session expired or was opened on a different browser address. Start Google login again from the same localhost address.");
        }
        throw exchangeError;
      }
      if (!data?.session?.user) throw new Error("Authentication session was not created.");
    } else if (hash.get("access_token") && hash.get("refresh_token")) {
      // Legacy/HTTP implicit callback support.
      const { data, error: sessionError } = await supabase.auth.setSession({
        access_token: hash.get("access_token"),
        refresh_token: hash.get("refresh_token")
      });
      if (sessionError) throw sessionError;
      if (!data?.session?.user) throw new Error("Authentication session was not created.");
    } else {
      // A bare /auth-callback visit is not an OAuth response. Do not call it a
      // broken Google login because users can legitimately refresh this page.
      const { data: current } = await supabase.auth.getSession();
      if (!current?.session?.user) {
        throw new Error("Authentication response was not found. Please start Google login again.");
      }
    }

    const { data: current, error: currentError } = await supabase.auth.getSession();
    if (currentError || !current?.session?.user) {
      throw currentError || new Error("Authentication session was not created.");
    }

    const user = current.session.user;
    if (window.SFAuth?.syncLocalUser) await window.SFAuth.syncLocalUser(user);

    try { sessionStorage.setItem("ulmAuthenticatedJustNow", "1"); } catch (e) {}
    const destination = safeRedirect(params.get("redirect"));
    showMessage("Signed in successfully. Redirecting...");
    const loader = document.getElementById("callbackLoader"); if (loader) loader.querySelector("small").textContent = "লগইন সম্পন্ন, হোম পেজ প্রস্তুত হচ্ছে…";

    // Remove OAuth parameters before navigating so a stale code cannot be
    // exchanged twice after refresh.
    window.history.replaceState({}, document.title, "/auth-callback");
    window.setTimeout(() => window.location.replace(destination), 250);
  } catch (error) {
    console.error("ULM WorkHub auth callback error:", error);
    showMessage(error?.message || "Google authentication failed. Please try again.", true);
  }
})();
