(function () {
  'use strict';
  const sb = window.SF_SUPABASE;
  if (!sb) console.warn('Marketplace: Supabase client unavailable.');

  async function requireUser() {
    if (!sb) throw new Error('Supabase is not configured.');
    // Reuse the single persisted WorkHub session. Database RPC/RLS still
    // enforces authorization on the server; this is only the browser session check.
    const { data, error } = await sb.auth.getSession();
    const user = data?.session?.user || null;
    if (error && !user) {
      throw new Error('Your WorkHub session could not be read. Please refresh and try again.');
    }
    if (!user) {
      const next = encodeURIComponent(location.pathname + location.search);
      location.href = `/login.html?redirect=${next}`;
      throw new Error('Please sign in.');
    }
    return user;
  }

  async function createOrder(listingId) {
    const user = await requireUser();
    const { data, error } = await sb.rpc('create_marketplace_order', { p_listing_id: listingId });
    if (error) throw error;
    location.href = `checkout.html?order=${encodeURIComponent(data.id)}`;
  }

  async function getListing(id) {
    const { data, error } = await sb.from('listings').select('id,seller_id,title,description,category,price,delivery_days,status,image_url,created_at').eq('id', id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function loadPublishedListings(filters = {}) {
    let q = sb.from('listings').select('id,seller_id,title,description,category,price,delivery_days,status,image_url,created_at').eq('status','published');
    if (filters.category) q = q.eq('category', filters.category);
    if (filters.search) q = q.or(`title.ilike.%${filters.search}%,description.ilike.%${filters.search}%`);
    const { data, error } = await q.order('created_at', { ascending: false });
    if (error) throw error;
    const rows = data || [];
    if (rows.length) {
      const ids = [...new Set(rows.map(row => row.seller_id).filter(Boolean))];
      const { data: verifiedIds, error: verifyError } = await sb.rpc('get_verified_seller_ids', { p_seller_ids: ids });
      if (!verifyError) {
        const verified = new Set(verifiedIds || []);
        rows.forEach(row => { row.seller_verified = verified.has(row.seller_id); });
      }
    }
    return rows;
  }

  async function loadOrders(role) {
    await requireUser();
    const { data, error } = await sb.from('orders').select(`
      id,buyer_id,seller_id,listing_id,amount,platform_amount,seller_amount,status,created_at,updated_at,
      buyer:profiles!orders_buyer_id_fkey(id,full_name,username,display_name,avatar_url,role),
      seller:profiles!orders_seller_id_fkey(id,full_name,username,display_name,avatar_url,role),
      listing:listings!orders_listing_id_fkey(id,title,category,delivery_days)
    `).order('created_at',{ascending:false});
    if (error) throw error;
    return data || [];
  }

  async function submitPayment(orderId, method, amount, reference) {
    await requireUser();
    const { data, error } = await sb.rpc('submit_marketplace_payment', { p_order_id: orderId, p_method: method, p_amount: Number(amount), p_reference: reference });
    if (error) throw error;
    return data;
  }

  async function deliverOrder(orderId, message) {
    await requireUser();
    const { data, error } = await sb.rpc('seller_deliver_order', { p_order_id: orderId, p_message: message });
    if (error) throw error;
    return data;
  }

  async function acceptOrder(orderId) {
    await requireUser();
    const { data, error } = await sb.rpc('accept_marketplace_order', { p_order_id: orderId });
    if (error) throw error;
    return data;
  }

  window.ULMMarketplace = { requireUser, createOrder, getListing, loadPublishedListings, loadOrders, submitPayment, deliverOrder, acceptOrder };
})();
