const { serviceClient } = require('./_supabase');
const { appUrl } = require('./_gateway');
module.exports = async (req,res)=>{
  const base=appUrl(),status=String(req.query?.status||'').toLowerCase(),tranId=String(req.query?.tran_id||'');
  try {
    if(tranId){
      const db=serviceClient();
      if(status==='failed'||status==='cancelled') await db.from('payments').update({status,updated_at:new Date().toISOString()}).eq('provider','sslcommerz').eq('provider_payment_id',tranId).eq('status','pending');
      const {data:p}=await db.from('payments').select('order_id').eq('provider','sslcommerz').eq('provider_payment_id',tranId).maybeSingle();
      const target=p?.order_id?`${base}/checkout.html?order=${encodeURIComponent(p.order_id)}&gateway=${encodeURIComponent(status||'return')}`:`${base}/orders.html?gateway=${encodeURIComponent(status||'return')}`;
      res.writeHead(302,{Location:target});res.end();return;
    }
  } catch(_) {}
  res.writeHead(302,{Location:`${base}/orders.html?gateway=${encodeURIComponent(status||'return')}`});res.end();
};
