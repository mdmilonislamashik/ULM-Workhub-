/**
 * ULM WorkHub secure financial client helpers.
 * Money-moving operations are server-authoritative RPC calls.
 * Never trust localStorage for balances, roles, commissions or rewards.
 */
(function(){
  "use strict";
  const api = {
    async createOrder(listingId){
      return window.SF_SUPABASE.rpc("create_marketplace_order",{p_listing_id:listingId});
    },
    async submitPayment(orderId, method, amount, reference){
      return window.SF_SUPABASE.rpc("submit_marketplace_payment",{
        p_order_id:orderId,p_method:method,p_amount:Number(amount),p_reference:String(reference||"")
      });
    },
    async acceptOrder(orderId){
      return window.SF_SUPABASE.rpc("accept_marketplace_order",{p_order_id:orderId});
    },
    async requestPayout(amount, method, destination){
      return window.SF_SUPABASE.rpc("request_payout",{
        p_amount:Number(amount),p_method:String(method||""),p_destination:String(destination||"")
      });
    },
    async wallet(){
      return window.SF_SUPABASE.rpc("get_my_wallet");
    },
    async points(){
      return window.SF_SUPABASE.rpc("get_my_points");
    }
  };
  window.ULMFinance=api;
})();