import {randomBytes, createHmac} from 'node:crypto';
import {redis} from '../../api/_redis.js';
import {serverSecret} from '../../api/_secrets.js';
export const settings = {max:8, ttl:5, tick:1000, duration:60000, starts:12};
export function identity(ip, ticket) {
  return createHmac('sha256',serverSecret()).update(ip+'|'+ticket).digest('hex').slice(0,12);
}
export const newTicket = () => randomBytes(16).toString('hex');
// Expiry, capacity, steering and the winning move are one atomic transition.
const step = `
local room,winner=KEYS[1],KEYS[2]
local id,action=ARGV[1],ARGV[2]
local now=tonumber(redis.call('TIME')[1])
redis.call('ZREMRANGEBYSCORE',room,'-inf',now)
local alive=redis.call('ZSCORE',room,id)
if action~='watch' then
if not alive then
 if action~='join' then return {-1} end
 if redis.call('ZCARD',room)>=tonumber(ARGV[3]) then return {-2} end
 if redis.call('ZCARD',room)==0 then redis.call('DEL',winner) end
end
redis.call('ZADD',room,now+tonumber(ARGV[4]),id)
redis.call('EXPIRE',room,ARGV[4])
local lane=KEYS[3]
if action=='steer' then redis.call('SET',lane,2,'EX',ARGV[4]); redis.call('SET',winner,id,'NX','EX',ARGV[5])
else redis.call('EXPIRE',lane,ARGV[4]) end
end
local result={redis.call('GET',winner) or '',id}
for _,r in ipairs(redis.call('ZRANGE',room,0,-1)) do
 table.insert(result,r); table.insert(result,redis.call('GET','e40:{room}:lane:'..r) or '1')
end
return result`;
export async function stepRace(id,action) {
  const values = await redis(['EVAL',step,'3','e40:{room}:racers','e40:{room}:winner','e40:{room}:lane:'+id,id,action,String(settings.max),String(settings.ttl),String(settings.duration/1000)]);
  if (Number(values[0])<0) return null;
  const [winner,self,...positions] = values;
  const cars = [];
  for (let i=0;i<positions.length;i+=2) cars.push({id:positions[i],lane:Number(positions[i+1])});
  return {winner,self,cars,tick:settings.tick};
}
