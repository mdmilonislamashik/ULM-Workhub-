const { serviceClient } = require('./_supabase');

module.exports = async (req,res)=>{
  try {
    if(req.method!=='POST') return res.status(405).send('Method not allowed');
    const raw=req.body||{}; const p=typeof raw==='string'?Object.fromEntries(new URLSearchParams(raw)):raw,store=process.env.SSLCOMMERZ_STORE_ID,pass=process.env.SSLCOMMERZ_STORE_PASSWORD;
    if(!store||!pass) return res.status(503).send('Not configured');
    if(!p.val_id||!p.tran_id) return res.status(400).send('Missing validation or transaction id');
    const db=serviceClient();
    const {data:payment,error:pe}=await db.from('payments').select('id,order_id,amount,status').eq('provider','sslcommerz').eq('provider_payment_id',p.tran_id).maybeSingle();
    if(pe) throw pe; if(!payment) return res.status(404).send('Payment record not found');
    const sandbox=String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase()==='true';
    const endpoint=sandbox?'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php':'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php';
    const url=`${endpoint}?val_id=${encodeURIComponent(p.val_id)}&store_id=${encodeURIComponent(store)}&store_passwd=${encodeURIComponent(pass)}&format=json`;
    const r=await fetch(url),d=await r.json().catch(()=>({}));
    const validStatus=['VALID','VALIDATED'].includes(String(d.status||'').toUpperCase());
    const expected=Number(payment.amount),received=Number(d.amount||p.amount||0),currency=String(d.currency||p.currency||'').toUpperCase();
    if(!validStatus||Math.round(received*100)!==Math.round(expected*100)||currency!=='BDT'){
      await db.from('payments').update({status:'failed',metadata:{validation:d,ipn:p},updated_at:new Date().toISOString()}).eq('id',payment.id);
      return res.status(400).json({ok:false,status:d.status||'INVALID'});
    }
    if(String(d.risk_level||p.risk_level||'0')==='1'){
      await db.from('payments').update({status:'review',metadata:{validation:d,ipn:p},updated_at:new Date().toISOString()}).eq('id',payment.id);
      return res.status(202).json({ok:true,review:true});
    }
    await db.rpc('complete_gateway_order_payment',{
      p_order_id:payment.order_id,p_payment_id:payment.id,p_provider:'sslcommerz',p_amount:received,p_currency:'BDT',
      p_provider_reference:String(d.bank_tran_id||p.bank_tran_id||p.tran_id),p_metadata:{validation:d,ipn:{tran_id:p.tran_id,val_id:p.val_id,status:p.status}}
    });
    return res.status(200).json({ok:true});
  } catch(e) { return res.status(500).json({ok:false,error:e.message}); }
};
