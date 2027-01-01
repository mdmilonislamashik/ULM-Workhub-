(function () {
  'use strict';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function addPasswordToggle(input) {
    if (!input || input.dataset.passwordEnhanced === '1') return;
    input.dataset.passwordEnhanced = '1';
    const wrapper = document.createElement('div');
    wrapper.className = 'password-wrap';
    wrapper.style.cssText = 'position:relative;display:flex;align-items:center;';
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'password-toggle';
    btn.setAttribute('aria-label', 'Show password');
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '👁';
    btn.style.cssText = 'position:absolute;right:8px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:#aebaca;cursor:pointer;font-size:18px;line-height:1;padding:7px;border-radius:8px;';
    btn.addEventListener('click', () => {
      const visible = input.type === 'text';
      input.type = visible ? 'password' : 'text';
      btn.setAttribute('aria-label', visible ? 'Show password' : 'Hide password');
      btn.setAttribute('aria-pressed', String(!visible));
      btn.innerHTML = visible ? '👁' : '🙈';
    });
    wrapper.appendChild(btn);
    input.style.paddingRight = '48px';
  }

  function enhancePasswords(root = document) {
    root.querySelectorAll('input[type="password"]').forEach(addPasswordToggle);
  }

  function passwordScore(value) {
    let score = 0;
    if (value.length >= 8) score++;
    if (value.length >= 12) score++;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
    if (/\d/.test(value)) score++;
    if (/[^A-Za-z0-9]/.test(value)) score++;
    return score;
  }

  function addStrength(input) {
    if (!input || input.dataset.strengthEnhanced === '1') return;
    input.dataset.strengthEnhanced = '1';
    const box = document.createElement('div');
    box.className = 'password-strength';
    box.setAttribute('aria-live', 'polite');
    box.style.cssText = 'margin-top:7px;font-size:11px;color:#7f8b9b;';
    input.parentNode.parentNode?.appendChild(box);
    const update = () => {
      const v = input.value || '';
      const s = passwordScore(v);
      const labels = ['Enter a password','Very weak','Weak','Fair','Strong','Very strong'];
      box.textContent = labels[Math.min(s, 5)];
      box.dataset.score = String(s);
    };
    input.addEventListener('input', update);
    update();
  }

  function enhanceAuthPage() {
    enhancePasswords();
    document.querySelectorAll('#password, #newPassword').forEach(addStrength);
  }

  async function renderLoginSessionState() {
    if (!location.pathname.endsWith('/login.html') && !location.pathname.endsWith('/login')) return;
    const host = document.querySelector('.auth-card');
    if (!host || !window.SFAuth?.current) return;
    try {
      const user = await window.SFAuth.current();
      if (!user) return;
      let box = document.getElementById('activeSessionBox');
      if (!box) {
        box = document.createElement('div');
        box.id = 'activeSessionBox';
        box.style.cssText = 'margin:0 0 16px;padding:12px;border:1px solid rgba(24,200,155,.3);background:rgba(24,200,155,.08);border-radius:12px;color:#c8f7e9;font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;';
        host.insertBefore(box, host.querySelector('#loginForm'));
      }
      box.innerHTML = `<span>Already signed in as <b>${esc(user.email || 'your account')}</b>.</span><button type="button" id="activeLogoutBtn" style="border:1px solid #e85b67;background:transparent;color:#ff8992;border-radius:8px;padding:7px 10px;cursor:pointer;font-weight:700;white-space:nowrap">Logout</button>`;
      document.getElementById('activeLogoutBtn')?.addEventListener('click', async () => {
        const b = document.getElementById('activeLogoutBtn');
        if (b) { b.disabled = true; b.textContent = 'Logging out…'; }
        await window.SFAuth.logout();
        location.reload();
      });
    } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    enhanceAuthPage();
    // Login pages intentionally do not display an active-session banner or logout prompt.
  });

  const observer = new MutationObserver(() => enhancePasswords());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  window.ULMSecurityUI = { enhancePasswords, addPasswordToggle };
})();
