(function () {
  "use strict";

  const SESSION_KEY = "ULMFlix_current_user";
  function appOrigin() {
    // OAuth must start and finish on the same origin. This prevents PKCE
    // verifier loss when the app is opened as localhost in one step and the
    // LAN IP in another. Production deployments can still set APP origin.
    return window.location.origin;
  }

  function getClient() {
    if (!window.SF_SUPABASE) {
      console.error("ULMFlix: Supabase client is not available.");
      return null;
    }
    return window.SF_SUPABASE;
  }

  function showMessage(message, type = "info") {
    const el =
      document.getElementById("authMessage") ||
      document.getElementById("message");
    if (!el) return;
    el.textContent = message;
    el.className = `auth-message ${type}`;
  }

  function safeRedirect(value, fallback = "/index.html") {
    if (!value) return fallback;
    try {
      const decoded = decodeURIComponent(value);
      if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes(String.fromCharCode(92))) return fallback;
      return decoded;
    } catch {
      return fallback;
    }
  }

  async function syncLocalUser(user) {
    if (!user) {
      try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
      return null;
    }

    const supabase = getClient();
    let profile = null;

    if (supabase) {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,display_name,avatar_url,role")
        .eq("id", user.id)
        .limit(1);

      if (error) {
        console.warn("Profile sync skipped:", error.message || error);
      } else {
        profile = Array.isArray(data) ? (data[0] || null) : (data || null);
      }
    }

    const googleIdentity = (user.identities || []).find(identity => identity.provider === "google")?.identity_data || {};
    const cached = {
      id: user.id,
      email: user.email || "",
      name:
        profile?.display_name ||
        user.user_metadata?.name ||
        user.user_metadata?.full_name ||
        (user.email || "").split("@")[0],
      avatar:
        profile?.avatar_url ||
        user.user_metadata?.avatar_url ||
        user.user_metadata?.picture ||
        googleIdentity.avatar_url ||
        googleIdentity.picture ||
        googleIdentity.photo_url ||
        "",
      role: profile?.role || "user",
      currency_code: "BDT",
      onboarding_complete: false,
      isAdmin: profile?.role === "admin"
    };

    // Supabase Auth is authoritative; this local profile cache is optional.
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(cached));
      localStorage.setItem("ULMFlix_user", JSON.stringify(cached));
    } catch (storageError) {
      console.warn("WorkHub profile cache unavailable:", storageError);
    }
    return cached;
  }

  async function current() {
    const supabase = getClient();
    if (!supabase) return null;

    // Read the persisted Supabase session shared by every page on this origin.
    // getUser() makes an extra network request and can falsely look signed out
    // during a temporary connection issue; getSession() reads/refreshes the
    // shared persisted session using Supabase's configured storage key.
    const { data, error } = await supabase.auth.getSession();
    const user = data?.session?.user || null;

    if (!user) {
      // Do not erase the account cache just because session refresh/storage failed.
      if (!error) {
        try {
          localStorage.removeItem(SESSION_KEY);
          localStorage.removeItem("ULMFlix_user");
        } catch (storageError) {
          console.warn("WorkHub cache cleanup skipped:", storageError);
        }
      }
      return null;
    }

    let cached = null;
    try {
      cached = await syncLocalUser(user);
    } catch (syncError) {
      console.warn("WorkHub session is active; profile cache sync skipped:", syncError);
    }

    // Return the same Supabase user with normalized profile fields so every
    // WorkHub header can render the account name and Google/profile photo.
    const googleIdentity = (user.identities || []).find(identity => identity.provider === "google")?.identity_data || {};
    const avatar = cached?.avatar ||
      user.user_metadata?.avatar_url ||
      user.user_metadata?.picture ||
      googleIdentity.avatar_url ||
      googleIdentity.picture ||
      googleIdentity.photo_url ||
      "";
    return {
      ...user,
      display_name: cached?.name || user.user_metadata?.full_name || user.user_metadata?.name || (user.email || "").split("@")[0],
      avatar,
      avatar_url: avatar,
      role: cached?.role || "user"
    };
  }

  async function register(email, password, name = "") {
    const supabase = getClient();
    if (!supabase) return { ok: false, message: "Supabase is not connected." };

    email = String(email || "").trim().toLowerCase();
    name = String(name || "").trim();

    if (!email) return { ok: false, message: "Please enter your email." };
    if (typeof password !== "string" || password.length < 8) {
      return { ok: false, message: "Password must contain at least 8 characters." };
    }

    const callback =
      `${appOrigin()}/auth-callback?redirect=${encodeURIComponent("/index.html")}`;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: name || email.split("@")[0],
          currency_code: "BDT"
        },
        emailRedirectTo: callback
      }
    });

    if (error) return { ok: false, message: error.message };
    if (!data.user) return { ok: false, message: "Account could not be created." };

    if (data.session) {
      try { await syncLocalUser(data.user); }
      catch (syncError) { console.warn("Account created; profile cache sync skipped:", syncError); }
      try { sessionStorage.setItem("ulmAuthenticatedJustNow", "1"); } catch (e) {}
      return {
        ok: true,
        user: data.user,
        authenticated: true,
        message: "Account created successfully."
      };
    }

    return {
      ok: true,
      user: data.user,
      authenticated: false,
      message: "Account created. Please check your email to verify your account."
    };
  }

  async function login(email, password) {
    const supabase = getClient();
    if (!supabase) return { ok: false, message: "Supabase is not connected." };

    email = String(email || "").trim().toLowerCase();
    if (!email || !password) {
      return { ok: false, message: "Please enter email and password." };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      const message = /invalid login credentials/i.test(error.message || "")
        ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়। Google দিয়ে তৈরি অ্যাকাউন্টে WorkHub পাসওয়ার্ড সেট না থাকলে Forgot your password? থেকে নতুন পাসওয়ার্ড তৈরি করুন।"
        : error.message;
      return { ok: false, message };
    }

    try { await syncLocalUser(data.user); }
    catch (syncError) { console.warn("Login succeeded; profile cache sync skipped:", syncError); }
    try { sessionStorage.setItem("ulmAuthenticatedJustNow", "1"); } catch (e) {}
    return {
      ok: true,
      user: data.user,
      message: "Login successful. Welcome to ULM WorkHub!"
    };
  }

  async function googleLogin(target = "/index.html") {
    const supabase = getClient();
    if (!supabase) {
      showMessage("Supabase is not connected.", "error");
      return { ok: false };
    }

    const destination = safeRedirect(target, "/index.html") === "/" ? "/index.html" : safeRedirect(target, "/index.html");
    const nativeAndroid = /ULMWorkHubAndroid/i.test(navigator.userAgent || "") && !!window.ULMNativeAuth;
    // Native app: return to the app through its custom URI, then exchange
    // the PKCE code inside the original WebView where the verifier is stored.
    // Always return from Google to the HTTPS callback first. The callback page
    // then launches the Android deep link, which brings the original app/WebView
    // back to exchange the PKCE code and retain its verifier.
    const callback = nativeAndroid
      ? `${appOrigin()}/auth-callback?native=1&redirect=${encodeURIComponent(destination)}`
      : `${appOrigin()}/auth-callback?redirect=${encodeURIComponent(destination)}`;

    showMessage("Connecting to Google...", "info");
    window.ULMShowAuthTransitionLoader?.("Google লগইন প্রস্তুত হচ্ছে…");

    let data;
    let error;
    try {
      const response = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callback,
          skipBrowserRedirect: nativeAndroid,
          queryParams: { access_type: "online", prompt: "select_account" }
        }
      });
      data = response.data;
      error = response.error;
    } catch (requestError) {
      const loader = document.getElementById("authTransitionLoader");
      if (loader) { loader.hidden = true; loader.style.display = "none"; }
      showMessage(requestError?.message || "Google sign-in could not connect. Please try again.", "error");
      return { ok: false, error: requestError };
    }

    if (error) {
      const loader=document.getElementById("authTransitionLoader"); if(loader){loader.hidden=true;loader.style.display="none";}
      console.error("Google login error:", error);
      showMessage(error.message, "error");
      return { ok: false, error };
    }

    if (nativeAndroid) {
      if (!data?.url) {
        showMessage("Google sign-in could not be started. Please try again.", "error");
        return { ok: false };
      }
      try {
        window.ULMNativeAuth.openExternal(data.url);
      } catch (bridgeError) {
        const loader = document.getElementById("authTransitionLoader");
        if (loader) { loader.hidden = true; loader.style.display = "none"; }
        showMessage("Could not open the secure Google sign-in page. Please try again.", "error");
        return { ok: false, error: bridgeError };
      }
    }
    return { ok: true };
  }


  async function resetPassword(email) {
    const supabase = getClient();
    if (!supabase) return { ok: false, message: "Supabase is not connected." };
    email = String(email || "").trim().toLowerCase();
    if (!email) return { ok: false, message: "Please enter your email." };
    const redirectTo = `${appOrigin()}/reset-password.html`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: "Password reset email sent. Check your inbox." };
  }

  async function updatePassword(password) {
    const supabase = getClient();
    if (!supabase) return { ok: false, message: "Supabase is not connected." };
    if (!password || password.length < 8) {
      return { ok: false, message: "Password must contain at least 8 characters." };
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: "Password updated successfully." };
  }

  async function deleteAccount() {
    const supabase = getClient();
    if (!supabase) return { ok: false, message: "Supabase is not connected." };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return { ok: false, message: "Please sign in again." };
    const response = await fetch("/api/account-delete", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` }
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { ok: false, message: result.error || "Could not delete account." };
    await supabase.auth.signOut();
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem("ULMFlix_user");
    return { ok: true, message: "Account deleted." };
  }

  async function logout() {
    const supabase = getClient();
    if (!supabase) return false;

    const { error } = await supabase.auth.signOut({ scope: "global" });
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem("ULM WorkHub_current_user");
    localStorage.removeItem("ULMFlix_current_user");
    localStorage.removeItem("ULMFlix_user");
    return !error;
  }

  async function protect(options = {}) {
    const user = await current();

    if (!user && options.redirect !== false) {
      const currentPage =
        location.pathname + location.search + location.hash;

      const redirect = encodeURIComponent(
        currentPage.startsWith("/") ? currentPage : "/"
      );

      location.replace(`/login.html?redirect=${redirect}`);
    }

    return user;
  }

  window.SFAuth = {
    current,
    login,
    register,
    googleLogin,
    resetPassword,
    updatePassword,
    deleteAccount,
    logout,
    protect,
    syncLocalUser,
    safeRedirect
  };

  window.SFGetCurrentUser = current;
  window.SFLogout = logout;
  window.SFGoogleLogin = googleLogin;

  function initializeAuthForms() {
    const loginForm = document.getElementById("loginForm");
    loginForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (loginForm.dataset.submitting === "1") return;
      loginForm.dataset.submitting = "1";
      const submitButton = document.getElementById("loginSubmit");
      if (submitButton) { submitButton.disabled = true; submitButton.textContent = "Signing in…"; }

      const email = document.getElementById("email")?.value;
      const password = document.getElementById("password")?.value;
      let result;
      try {
        result = await login(email, password);
      } catch (error) {
        result = { ok: false, message: error?.message || "Login failed. Please try again." };
      }
      showMessage(result.message, result.ok ? "success" : "error");

      if (result.ok) {
        window.ULMShowAuthTransitionLoader?.("সফলভাবে লগইন হয়েছে, হোম পেজ প্রস্তুত হচ্ছে…");
        const redirect = safeRedirect(
          new URLSearchParams(location.search).get("redirect"),
          "/index.html"
        );
        window.location.replace(redirect);
        return;
      }
      loginForm.dataset.submitting = "0";
      if (submitButton) { submitButton.disabled = false; submitButton.textContent = "Login"; }
    });

    const registerForm = document.getElementById("registerForm");
    registerForm?.addEventListener("submit", async (event) => {
      event.preventDefault();

      const email = document.getElementById("email")?.value;
      const password = document.getElementById("password")?.value;
      const confirmPassword = document.getElementById("confirmPassword")?.value;

      if (confirmPassword !== undefined && password !== confirmPassword) {
        showMessage("Passwords do not match.", "error");
        return;
      }

      const name = document.getElementById("name")?.value || "";
      let result;
      try {
        result = await register(email, password, name);
      } catch (error) {
        result = { ok: false, message: error?.message || "Registration failed. Please try again." };
      }

      showMessage(result.message, result.ok ? "success" : "error");

      if (result.ok && result.authenticated) {
        try { sessionStorage.setItem("ulmAuthenticatedJustNow", "1"); } catch (e) {}
        window.ULMShowAuthTransitionLoader?.("অ্যাকাউন্ট প্রস্তুত হচ্ছে…");
        const destination = safeRedirect(new URLSearchParams(location.search).get("redirect"), "/index.html");
        setTimeout(() => location.replace(destination), 500);
      }
    });

    const forgotPasswordForm = document.getElementById("forgotPasswordForm");
    forgotPasswordForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      let result;
      try {
        result = await resetPassword(document.getElementById("resetEmail")?.value);
      } catch (error) {
        result = { ok: false, message: error?.message || "Password reset request failed. Please try again." };
      }
      showMessage(result.message, result.ok ? "success" : "error");
    });

    const updatePasswordForm = document.getElementById("updatePasswordForm");
    updatePasswordForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const password = document.getElementById("newPassword")?.value || "";
      const confirm = document.getElementById("newPasswordConfirm")?.value || "";
      if (password !== confirm) return showMessage("Passwords do not match.", "error");
      const result = await updatePassword(password);
      showMessage(result.message, result.ok ? "success" : "error");
      if (result.ok) updatePasswordForm.reset();
    });

    const deleteAccountBtn = document.getElementById("deleteAccountBtn");
    deleteAccountBtn?.addEventListener("click", async () => {
      if (!confirm("Delete your account permanently? This cannot be undone.")) return;
      const result = await deleteAccount();
      showMessage(result.message, result.ok ? "success" : "error");
      if (result.ok) setTimeout(() => location.replace("/"), 500);
    });

    const googleLoginBtn = document.getElementById("googleLoginBtn");
    const googleRegisterBtn = document.getElementById("googleRegisterBtn");

    googleLoginBtn?.addEventListener("click", () => {
      const target = new URLSearchParams(location.search).get("redirect") || "/index.html";
      googleLogin(target).catch((error) => showMessage(error?.message || "Google sign-in failed. Please try again.", "error"));
    });

    googleRegisterBtn?.addEventListener("click", () => {
      googleLogin("/index.html").catch((error) => showMessage(error?.message || "Google sign-in failed. Please try again.", "error"));
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeAuthForms, { once: true });
  } else {
    initializeAuthForms();
  }
})();





