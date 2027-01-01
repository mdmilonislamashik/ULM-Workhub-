const { requireUser, json, serviceClient } = require('./_supabase');
const { appUrl, parseAmount } = require('./_gateway');
const crypto = require('crypto');

module.exports = async (req,res)=>{
  try {
    if(req.method!=='POST') return json(res,405,{error:'Method not allowed'});
    const {user}=await requireUser(req); const {orderId}=req.body||{};
    if(!orderId) return json(res,400,{error:'Order ID is required.'});
    const db=serviceClient();
    const {data:order,error:oe}=await db.from('orders').select('id,buyer_id,amount,status').eq('id',orderId).maybeSingle();
    if(oe) throw oe;
    if(!order || order.buyer_id!==user.id) return json(res,404,{error:'Order not found.'});
    if(!['pending_payment','payment_review'].includes(order.status)) return json(res,409,{error:'Order is not awaiting payment.'});
    const amount=parseAmount(order.amount); if(amount<=0) return json(res,400,{error:'Invalid order amount.'});

    const store=process.env.SSLCOMMERZ_STORE_ID,pass=process.env.SSLCOMMERZ_STORE_PASSWORD;
    if(!store||!pass||/replace_me|YOUR_/i.test(`${store} ${pass}`)) return json(res,503,{error:'SSLCommerz live credentials are not configured.'});
    const sandbox=String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase()==='true';
    const endpoint=sandbox?'https://sandbox.sslcommerz.com/gwprocess/v4/api.php':'https://securepay.sslcommerz.com/gwprocess/v4/api.php';
    const tranId=`WH-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`.slice(0,30),base=appUrl();
    const body=new URLSearchParams({
      store_id:store,store_passwd:pass,total_amount:amount.toFixed(2),currency:'BDT',tran_id:tranId,
      success_url:`${base}/api/order-sslcommerz-callback?status=success&tran_id=${encodeURIComponent(tranId)}`,
      fail_url:`${base}/api/order-sslcommerz-callback?status=failed&tran_id=${encodeURIComponent(tranId)}`,
      cancel_url:`${base}/api/order-sslcommerz-callback?status=cancelled&tran_id=${encodeURIComponent(tranId)}`,
      ipn_url:`${base}/api/order-sslcommerz-ipn`,cus_name:user.user_metadata?.name||user.email?.split('@')[0]||'Customer',
      cus_email:user.email||'',cus_add1:'Bangladesh',cus_city:'Dhaka',cus_country:'Bangladesh',
      shipping_method:'NO',product_name:`WorkHub order ${String(order.id).slice(0,8)}`,
      product_category:'service',product_profile:'non-physical-goods',value_a:user.id,value_b:order.id,value_c:tranId
    });
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
    const d=await r.json().catch(()=>({}));
    if(!r.ok||!d.GatewayPageURL) return json(res,502,{error:d.failedreason||'SSLCommerz checkout could not be created.'});
    const {data:payment,error:pe}=await db.from('payments').insert({
      user_id:user.id,order_id:order.id,payer_id:user.id,provider:'sslcommerz',provider_payment_id:tranId,
      method:'sslcommerz',amount,currency:'BDT',status:'pending',type:'marketplace',reference:tranId,
      metadata:{gateway_url:d.GatewayPageURL,order_id:order.id}
    }).select('id').single();
    if(pe) throw pe;
    return json(res,200,{url:d.GatewayPageURL,transactionId:tranId,paymentId:payment.id});
  } catch(e) { return json(res,e.status||500,{error:e.message||'Payment initialization failed.'}); }
};
