export function allocateFreight(items, freight) {
  if (!Number.isFinite(freight) || freight < 0) throw new Error('El transporte debe ser un importe válido no negativo.');
  if (!items.length) return [];
  for (const item of items) {
    if (!Number.isFinite(item.baseUnitCost) || item.baseUnitCost <= 0) throw new Error('Cada costo unitario debe ser mayor a cero para distribuir el transporte.');
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new Error('Cada cantidad debe ser un entero mayor a cero.');
  }
  const weights = items.map(x => x.quantity / x.baseUnitCost);
  const totalWeight = weights.reduce((a,b)=>a+b,0);
  const totalCents = Math.round(freight * 100);
  let assigned = 0;
  return items.map((item,index) => {
    const cents = index === items.length - 1 ? totalCents - assigned : Math.floor(totalCents * weights[index] / totalWeight);
    assigned += cents;
    const allocated = cents / 100;
    return { id:item.id, allocated, perUnit:allocated / item.quantity };
  });
}
export function calculatePrices(baseUnitCost, freightPerUnit, ivaRate=0.21, marginMultiplier=2, cardSurcharge=0.05, rounding=500) {
  for (const n of [baseUnitCost,freightPerUnit,ivaRate,marginMultiplier,cardSurcharge,rounding]) if (!Number.isFinite(n)) throw new Error('Hay parámetros de precio inválidos.');
  if (baseUnitCost < 0 || freightPerUnit < 0 || ivaRate < 0 || marginMultiplier <= 0 || cardSurcharge < 0 || rounding <= 0) throw new Error('Los parámetros de precio no pueden ser negativos o cero.');
  const costWithTax = baseUnitCost * (1 + ivaRate);
  const finalCost = costWithTax + freightPerUnit;
  const round = value => Math.round(value / rounding) * rounding;
  const saleWithTax = round(finalCost * marginMultiplier);
  const cardPrice = round(saleWithTax * (1 + cardSurcharge));
  return { costWithTax, finalCost, saleWithTax, cardPrice };
}
