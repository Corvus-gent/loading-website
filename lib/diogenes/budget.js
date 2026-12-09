import {redis} from '../../api/_redis.js';
import {flyweight} from '../../js/site/flyweight-limits.js';
export {flyweight};
export async function budget(reserve = false, now = new Date()) {
  const key = 'diogenes:flyweight:utc:' + now.toISOString().slice(0,10);
  if (!reserve) return Number(await redis(['GET',key]) || 0);
  const lua = "local n=tonumber(redis.call('GET',KEYS[1]) or 0); if n>=tonumber(ARGV[1]) then return -1 end; redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],86400); return n+1";
  return Number(await redis(['EVAL',lua,'1',key,String(flyweight.daily)]));
}
