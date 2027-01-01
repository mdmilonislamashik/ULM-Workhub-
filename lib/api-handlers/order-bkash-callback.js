const { serviceClient } = require('./_supabase');
const { appUrl } = require('./_gateway');
async function token(){
  const sandbox=String(process.env.BKASH_SANDBOX).toLowerCase()==='true';
  const base=sandbox?'https://tokenized.sandbox.bka.sh/v1.2.0-beta':'https://tokenized.pay.bka.sh/v1.2.0-beta';
  const r=await fetch(base+'/tokenized/checkout/token/grant',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',username:process.env.BKASH_USERNAME,password:process.env.BKASH_PASSWORD},body:JSON.stringify({app_key:process.env.BKASH_APP_KEY,app_secret:process.env.BKASH_APP_SECRET})});
  const d=await r.json().catch(()=>({}));if(!r.ok||!d.id_token)throw new Error(d.statusMessage||'bKash token grant failed');return {base,token:d.id_token};
}
module.exports=async(req,res)=>{
  const target=appUrl();
  try{
    const paymentID=String(req.query?.paymentID||''),status=String(req.query?.status||'').toLowerCase();if(!paymentID)throw new Error('Missing bKash payment ID.');
    const db=serviceClient(),{data:payment,error:pe}=await db.from('payments').select('id,order_id,amount,status,metadata').eq('provider','bkash').eq('provider_payment_id',paymentID).maybeSingle();
    if(pe)throw pe;if(!payment)throw new Error('Payment record not found.');
    if(payment.status==='paid'){res.writeHead(302,{Location:`${target}/checkout.html?order=${encodeURIComponent(payment.order_id)}&gateway=success`});res.end();return;}
    if(status!=='success')throw new Error('bKash payment was not completed.');
    const {base,token:idToken}=await token(),r=await fetch(base+'/tokenized/checkout/execute',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:idToken,'X-App-Key':process.env.BKASH_APP_KEY},body:JSON.stringify({paymentID})});
    const d=await r.json().catch(()=>({}));if(!r.ok||d.transactionStatus!=='Completed')throw new Error(d.statusMessage||'bKash payment could not be completed.');
    const received=Number(d.amount||0);if(Math.round(received*100)!==Math.round(Number(payment.amount)*100))throw new Error('bKash amount does not match the order.');
    await db.rpc('complete_gateway_order_payment',{p_order_id:payment.order_id,p_payment_id:payment.id,p_provider:'bkash',p_amount:received,p_currency:'BDT',p_provider_reference:String(d.trxID||paymentID),p_metadata:{invoice:payment.metadata?.invoice,provider_response:d}});
    res.writeHead(302,{Location:`${target}/checkout.html?order=${encodeURIComponent(payment.order_id)}&gateway=success`});res.end();
  }catch(e){
    try{const paymentID=String(req.query?.paymentID||'');if(paymentID){const db=serviceClient();await db.from('payments').update({status:'failed',updated_at:new Date().toISOString()}).eq('provider','bkash').eq('provider_payment_id',paymentID).eq('status','pending');}}catch(_){}
    res.writeHead(302,{Location:`${target}/orders.html?gateway=failed`});res.end();
  }
};
