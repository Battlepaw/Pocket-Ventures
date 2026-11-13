export class RuleError extends Error{constructor(code,message=code){super(message);this.code=code;}}
export function requireRule(ok,code,message){if(!ok)throw new RuleError(code,message);}
export function allowed(w,actor,action,scope){return w.grants.some(g=>g.actor===actor&&g.action===action&&g.scope===scope);}
export function tilePermission(w,actor,action,x,y){
 const claims=w.claims.filter(c=>x>=c.minX&&x<=c.maxX&&y>=c.minY&&y<=c.maxY);
 return claims.length>0&&claims.every(c=>allowed(w,actor,action,c.id));
}
export function reserved(w,inventory,item){return Object.values(w.reservations).filter(r=>r.inventory===inventory&&r.item===item).reduce((n,r)=>n+r.quantity,0);}
export const available=(w,inventory,item)=>(w.inventories[inventory]?.[item]??0)-reserved(w,inventory,item);
export function transfer(w,from,to,item,n){
 requireRule(Number.isSafeInteger(n)&&n>0,'INVALID_QUANTITY');
 requireRule(available(w,from,item)>=n,'INSUFFICIENT_STOCK');
 requireRule(w.inventories[to]!==undefined,'UNKNOWN_INVENTORY');
 const next=(w.inventories[to][item]??0)+n;requireRule(Number.isSafeInteger(next),'OVERFLOW');
 w.inventories[from][item]-=n;w.inventories[to][item]=next;
}
