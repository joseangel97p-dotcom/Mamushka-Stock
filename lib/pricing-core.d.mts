export type FreightItem={id:string;baseUnitCost:number;quantity:number};
export type FreightAllocation={id:string;allocated:number;perUnit:number};
export function allocateFreight(items:FreightItem[],freight:number):FreightAllocation[];
export function calculatePrices(baseUnitCost:number,freightPerUnit:number,ivaRate?:number,marginMultiplier?:number,cardSurcharge?:number,rounding?:number):{costWithTax:number;finalCost:number;saleWithTax:number;cardPrice:number};
