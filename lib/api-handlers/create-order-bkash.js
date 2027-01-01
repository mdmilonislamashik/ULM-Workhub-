const { requireUser, json, serviceClient } = require('./_supabase');
const { appUrl, parseAmount } = require('./_gateway');
async function token(){
  const sandbox=String(process.env.BKASH_SANDBOX).toLowerCase()==='true';
  const base=sandbox?'https://tokenized.sandbox.bka.sh/v1.2.0-beta':'https://tokenized.pay.bka.sh/v1.2.0-beta';
  const r=await fetch(base+'/tokenized/checkout/token/grant',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',username:process.env.BKASH_USERNAME,password:process.env.BKASH_PASSWORD},body:JSON.stringify({app_key:process.env.BKASH_APP_KEY,app_secret:process.env.BKASH_APP_SECRET})});
  const d=await r.json().catch(()=>({})); if(!r.ok||!d.id_token)throw new Error(d.statusMessage||'bKash token grant failed'); return {base,token:d.id_token};
}
module.exports=async(req,res)=>{
  try{
    if(req.method!=='POST')return json(res,405,{error:'Method not allowed'});
    const {user}=await requireUser(req),{orderId}=req.body||{}; if(!orderId)return json(res,400,{error:'Order ID is required.'});
    for(const k of ['BKASH_APP_KEY','BKASH_APP_SECRET','BKASH_USERNAME','BKASH_PASSWORD'])if(!process.env[k])return json(res,503,{error:'bKash live credentials are not configured.'});
    const db=serviceClient(),{data:order,error}=await db.from('orders').select('id,buyer_id,amount,status').eq('id',orderId).maybeSingle();
    if(error)throw error;if(!order||order.buyer_id!==user.id)return json(res,404,{error:'Order not found.'});
    if(!['pending_payment','payment_review'].includes(order.status))return json(res,409,{error:'Order is not awaiting payment.'});
    const amount=parseAmount(order.amount);if(amount<=0)return json(res,400,{error:'Invalid order amount.'});
    const {base,token:idToken}=await token(),invoice=`WH${Date.now()}`,callback=`${appUrl()}/api/order-bkash-callback`;
    const r=await fetch(base+'/tokenized/checkout/create',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:idToken,'X-App-Key':process.env.BKASH_APP_KEY},body:JSON.stringify({mode:'0011',payerReference:user.email||user.id,callbackURL:callback,amount:amount.toFixed(2),currency:'BDT',intent:'sale',merchantInvoiceNumber:invoice})});
    const d=await r.json().catch(()=>({}));if(!r.ok||!d.bkashURL)return json(res,502,{error:d.statusMessage||'bKash checkout could not be created.'});
    const {data:payment,error:pe}=await db.from('payments').insert({user_id:user.id,order_id:order.id,payer_id:user.id,provider:'bkash',provider_payment_id:d.paymentID,method:'bkash',amount,currency:'BDT',status:'pending',type:'marketplace',reference:invoice,metadata:{invoice,order_id:order.id}}).select('id').single();
    if(pe)throw pe;return json(res,200,{url:d.bkashURL,paymentID:d.paymentID,invoice,paymentId:payment.id});
  }catch(e){return json(res,e.status||500,{error:e.message||'bKash payment failed.'})}
};
