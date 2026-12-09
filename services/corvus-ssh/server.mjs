import ssh2 from 'ssh2';
import net from 'node:net';
import {randomInt} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {frames, fps} from '../../lib/middenstrook/frames.mjs';
import {SHENZHEN_DEPARTURE} from '../../js/site/shenzhen.js';
const {tips,facts} = JSON.parse(readFileSync(new URL('../../data/loading-tips.json',import.meta.url)));
facts.saving=Math.round(100*(1-facts.bytes/facts.old));
const commands='help whoami ls cat tips middenstrook diogenes countdown';
const recent=new Map();
const windowMs=60000;
setInterval(()=>{for(const [ip,r] of recent) if(Date.now()>r.until) recent.delete(ip);},windowMs).unref();
const hostKey=process.env.SSH_HOST_KEY?.replaceAll('\\n','\n');
if (!hostKey) throw Error('SSH_HOST_KEY required');
const server=new ssh2.Server({hostKeys:[hostKey],ident:'CorvusOS'},(client,info)=>{
  const timeout=setTimeout(()=>client.end(),90000);
  client.on('close',()=>clearTimeout(timeout)).on('error',()=>{});
  let opened=false;
  client.on('authentication',ctx=>ctx.accept()).on('ready',()=>{
    client.on('session',(accept,reject)=>{
      if(opened) return reject();
      opened=true;
      const session=accept();
      session.on('pty',accept=>accept()).on('shell',accept=>{
        const io=accept();
        let line='', busy=false,closed=false;
        io.on('close',()=>{closed=true;client.end();}).on('error',()=>client.end());
        const print=s=>{if(!closed) io.write(s);};
        const clean=s=>String(s).replace(/[\x00-\x1f\x7f-\x9f]/g,' ');
        print('\x1b[44;97m CORVUS OS \x1b[0m\r\n'+commands+'\r\n> ');
        async function run(input) {
          const [cmd,...args]=input.trim().split(/\s+/);
          let out='';
          if(cmd==='help') out=commands;
          else if(cmd==='whoami') out='guest';
          else if(cmd==='ls') out='readme';
          else if(cmd==='cat') out=args.join(' ')==='readme'?'Welcome to the Corvus OS guest terminal.':'Try cat readme';
          else if(cmd==='tips') out=tips[randomInt(tips.length)].translations.en.replace(/\{(\w+)\}/g,(_,k)=>facts[k]);
          else if(cmd==='countdown') out=Date.now()<Date.parse(SHENZHEN_DEPARTURE)?Math.ceil((Date.parse(SHENZHEN_DEPARTURE)-Date.now())/60000)+' minutes to Shenzhen':'Wheels up.';
          else if(cmd==='middenstrook') {
            print('\x1b[2J');
            for(const frame of frames){if(closed)return;print('\x1b[H'+frame.replaceAll('\n','\r\n'));await sleep(1000/fps);}
          } else if(cmd==='diogenes' && args.length) {
            const response=await fetch('https://corvus.gent/api/diogenes',{method:'POST',redirect:'error',headers:{Origin:'https://corvus.gent','Content-Type':'application/json'},body:JSON.stringify({tier:'flyweight',messages:[{role:'user',content:args.join(' ')}]}),signal:AbortSignal.timeout(8000)});
            out=response.ok?clean((await response.json()).reply):'Diogenes is resting.';
          } else if(cmd) out=cmd==='diogenes'?'Usage: diogenes <question>':'Unknown command. Try help.';
          print(out+'\r\n');
        }
        io.on('data',data=>{
          if(busy)return;
          for(const c of data.toString('utf8')) {
            if(c==='\x04'||c==='\x03'){client.end();break;}
            if(c==='\r'||c==='\n'){
              const input=line;line='';busy=true;print('\r\n');
              run(input).catch(()=>print('Unavailable.\r\n')).finally(()=>{busy=false;print('> ');});break;
            }
            if(c==='\x7f'||c==='\b'){if(line.length){line=line.slice(0,-1);print('\b \b');}}
            else if(c>=' ' && c<'\x7f' && line.length<500){line+=c;print(c);}
          }
        });
      });
    });
  });
});
server.maxConnections=64;
function accept(socket, ip) {
  let record=recent.get(ip);
  if (!record || record.until<=Date.now()) {record={count:0,until:Date.now()+windowMs};recent.set(ip,record);}
  if (++record.count>8 || recent.size>4096) return socket.destroy();
  server.injectSocket(socket);
}
const listener=net.createServer(socket=>{
  socket.on('error',()=>socket.destroy());
  socket.setTimeout(90000,()=>socket.destroy());
  if (!process.env.FLY_APP_NAME) return accept(socket,socket.remoteAddress);
  // Fly prepends exactly one PROXY v1 line on the private machine listener.
  let prefix=Buffer.alloc(0);
  socket.setTimeout(3000);
  function header(chunk) {
    prefix=Buffer.concat([prefix,chunk]);
    const end=prefix.indexOf('\r\n');
    if (end<0 && prefix.length<=108) return;
    if (end<0 || end>108) return socket.destroy();
    const [protocol,family,address]=prefix.subarray(0,end).toString('ascii').split(' ');
    if(protocol!=='PROXY'||!['TCP4','TCP6'].includes(family)||!net.isIP(address)) return socket.destroy();
    socket.pause();
    socket.removeListener('data',header);
    socket.setTimeout(90000);
    socket.unshift(prefix.subarray(end+2));
    accept(socket,address);
    socket.resume();
  }
  socket.on('data',header);
});
listener.maxConnections=64;
listener.listen(Number(process.env.PORT || 2222),'0.0.0.0');
