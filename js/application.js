document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('applicationForm');
  const msg = document.getElementById('message');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (msg) { msg.style.display = 'block'; msg.textContent = 'Submitting…'; }

    try {
      const s = window.SF_SUPABASE;
      if (!s) throw new Error('Database connection is unavailable.');

      const { data: sessionData } = await s.auth.getSession();
      const user = sessionData?.session?.user || null;
      const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || null;

      const payload = {
        user_id: user?.id || null,
        full_name: document.getElementById('fullName')?.value.trim() || '',
        email: document.getElementById('email')?.value.trim() || '',
        phone: document.getElementById('phone')?.value.trim() || '',
        date_of_birth: document.getElementById('dob')?.value || null,
        country: document.getElementById('country')?.value.trim() || '',
        address: document.getElementById('address')?.value.trim() || '',
        application_type: document.getElementById('applicationType')?.value || '',
        purpose: document.getElementById('purpose')?.value.trim() || '',
        description: document.getElementById('description')?.value.trim() || '',
        notes: document.getElementById('notes')?.value.trim() || '',
        payment_method: method,
        transaction_id: document.getElementById('transactionId')?.value.trim() || '',
        payment_number: document.getElementById('paymentNumber')?.value.trim() || '',
        amount: Number(document.getElementById('amount')?.value || 0),
        status: 'pending'
      };

      const { error } = await s.from('applications').insert([payload]);
      if (error) throw error;

      if (msg) msg.textContent = 'Application submitted successfully. Your application is pending verification.';
      form.reset();
    } catch (err) {
      console.error('Application submission error:', err);
      if (msg) msg.textContent = err.message || 'Application failed.';
    }
  });
});
