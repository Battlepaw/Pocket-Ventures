// PV-ECON-CULT-01 live November 4 amendment. Integer iron units; never float money.
export const denominations=Object.freeze({iron:1,copper:100,silver:10000,gold:1000000});
export function money(parts){let total=0;for(const [name,n] of Object.entries(parts)){if(!Object.hasOwn(denominations,name)||!Number.isSafeInteger(n)||n<0)throw Error('Invalid denomination');total+=denominations[name]*n;if(!Number.isSafeInteger(total))throw Error('Currency overflow');}return total;}
export function coins(iron){if(!Number.isSafeInteger(iron)||iron<0)throw Error('Invalid money');const result={};for(const name of ['gold','silver','copper','iron']){result[name]=Math.floor(iron/denominations[name]);iron%=denominations[name];}return result;}
