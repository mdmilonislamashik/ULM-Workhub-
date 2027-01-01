/*
 * ULM WorkHub Supabase configuration
 *
 * IMPORTANT:
 * - The publishable key is safe to expose in browser code when RLS is correctly configured.
 * - NEVER put a service_role key, database password, OAuth client secret, or payment secret here.
 * - Replace SUPABASE_PUBLISHABLE_KEY with the publishable key from:
 *   Supabase Dashboard -> Project Settings -> API
 */
window.ULMFLIX_CONFIG = window.ULMFLIX_CONFIG || {};
window.ULMFLIX_CONFIG.SUPABASE_URL = "https://vmxmkrwkwgbsvjpckeix.supabase.co";
window.ULMFLIX_CONFIG.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_M7AmLQjVdj6-1lQ2n-MjbQ_q0WOnnfk";
window.ULMFLIX_CONFIG.PRODUCTION_ORIGIN = window.location.origin;
