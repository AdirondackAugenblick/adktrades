// Development-only estimate and invoice calculations. No invoice issuance, payment processing or ledger posting.
// Tax treatment and rate must be explicitly reviewed; no jurisdiction-specific rate is inferred.
export function calculateEstimate({lines,taxBasisPoints=0}){
 if(!Array.isArray(lines)||!lines.length||lines.length>200)throw Error("Add between 1 and 200 items.");
 if(!Number.isSafeInteger(taxBasisPoints)||taxBasisPoints<0||taxBasisPoints>2500)throw Error("Enter a valid manually confirmed tax rate.");
 const round=(n,d)=>(n+d/2n)/d;
 let subtotal=0n,taxable=0n;
 const items=lines.map(line=>{
  if(!line||typeof line.description!=="string"||!line.description.trim()||line.description.length>200||!Number.isSafeInteger(line.quantityHundredths)||line.quantityHundredths<1||line.quantityHundredths>10000000||!Number.isSafeInteger(line.unitCents)||line.unitCents<0||line.unitCents>999999999||typeof line.taxable!=="boolean")throw Error("Check item description, quantity, price and tax treatment.");
  const cents=round(BigInt(line.quantityHundredths)*BigInt(line.unitCents),100n);
  subtotal+=cents;if(line.taxable)taxable+=cents;
  return {...line,extendedCents:Number(cents)};
 });
 const tax=round(taxable*BigInt(taxBasisPoints),10000n);
 if(subtotal+tax>999999999n)throw Error("Estimate exceeds supported amount.");
 return {items,subtotalCents:Number(subtotal),taxableCents:Number(taxable),taxCents:Number(tax),totalCents:Number(subtotal+tax)};
}
export function invoiceBalance({totalCents,payments=[]}){
 if(!Number.isSafeInteger(totalCents)||totalCents<0||totalCents>999999999||!Array.isArray(payments))throw Error("Invalid invoice total or payments.");
 const ids=new Set();let paid=0;
 for(const p of payments){if(!p||typeof p.id!=="string"||!p.id||ids.has(p.id)||!Number.isSafeInteger(p.amountCents)||p.amountCents<=0||p.amountCents>999999999)throw Error("Invalid or duplicate payment.");ids.add(p.id);paid+=p.amountCents;if(!Number.isSafeInteger(paid))throw Error("Payment total too large.");}
 return {paidCents:paid,balanceCents:Math.max(0,totalCents-paid),overpaymentCents:Math.max(0,paid-totalCents),status:paid>totalCents?"overpaid":paid===totalCents?"paid":paid>0?"partial":"unpaid"};
}
