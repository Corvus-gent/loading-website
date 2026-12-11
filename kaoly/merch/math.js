export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const scale=(a,k)=>a.map(x=>x*k);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
export const norm=a=>Math.hypot(...a);
export const unit=a=>scale(a,1/(norm(a)||1));
export const distance=(a,b)=>norm(sub(a,b));
const average=rows=>rows[0].map((_,j)=>rows.reduce((s,r)=>s+r[j],0)/rows.length);
export const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(unit(a),unit(b)))));
export function slerp(a,b,t){
  const u=unit(a),v=unit(b),theta=angle(u,v);
  if(theta<1e-8)return u;
  const tangent=sub(v,scale(u,dot(u,v)));
  const normal=norm(tangent)>1e-8?unit(tangent):unit(sub([0,1,0],scale(u,u[1])));
  return u.map((x,i)=>x*Math.cos(t*theta)+normal[i]*Math.sin(t*theta));
}
export function mobius(u,v){
  const a=dot(u,u),b=dot(v,v),c=dot(u,v);
  return u.map((x,i)=>((1+2*c+b)*x+(1-a)*v[i])/(1+2*c+a*b));
}
export function geodesic(u,v,t){
  const d=mobius(scale(u,-1),v);
  return mobius(u,scale(unit(d),Math.tanh(t*Math.atanh(Math.min(.999999999,norm(d))))));
}
export const hyperDistance=(a,b)=>Math.acosh(1+2*distance(a,b)**2/((1-dot(a,a))*(1-dot(b,b))));
function random(seed){return ()=>((seed=seed*16807%2147483647)/2147483647)}
export function analyze(data){
  const rng=random(11),points=data.clusters.flatMap(c=>[...c.refs,null,null,null].map((name,i)=>({
    name:name||c.name+' · study '+(i-c.refs.length+1),cluster:c.id,
    f:c.f.map(x=>Math.max(0,Math.min(1,x+(rng()-.5)*(name?.14:.2))))
  })));
  const mean=average(points.map(p=>p.f)),n=points.length;
  const sd=mean.map((x,j)=>Math.sqrt(points.reduce((s,p)=>s+(p.f[j]-x)**2,0)/(n-1))||1);
  const X=points.map(p=>p.f.map((x,j)=>(x-mean[j])/sd[j]));
  const cov=mean.map((_,i)=>mean.map((_,j)=>X.reduce((s,row)=>s+row[i]*row[j],0)/(n-1)));
  const eigen=mean.map((_,k)=>{
    let v=unit(mean.map((_,j)=>Math.sin((j+1)*(k+1))));
    for(let i=0;i<100;i++)v=unit(cov.map(row=>dot(row,v)));
    if(v.reduce((a,b)=>Math.abs(a)>Math.abs(b)?a:b)<0)v=scale(v,-1);
    const value=dot(v,cov.map(row=>dot(row,v)));
    cov.forEach((row,i)=>row.forEach((_,j)=>row[j]-=value*v[i]*v[j]));
    return {v,value};
  });
  const project=x=>eigen.slice(0,3).map(e=>dot(e.v,x));
  points.forEach((p,i)=>{p.x=X[i];p.pos=project(X[i])});
  const clusters=data.clusters.map(c=>{
    const members=points.filter(p=>p.cluster===c.id);
    return {...c,count:members.length,x:average(members.map(p=>p.x)),pos:average(members.map(p=>p.pos))};
  });
  const labels=points.map(p=>p.cluster);
  const pair=X.map(a=>X.map(b=>distance(a,b)));
  function silhouette(labels){
    const groups=[...new Set(labels)].map(l=>labels.flatMap((v,i)=>v===l?[i]:[]));
    return labels.reduce((sum,l,i)=>{
      const own=groups.find(g=>labels[g[0]]===l);
      if(own.length===1)return sum;
      const avg=g=>g.reduce((s,j)=>s+pair[i][j],0)/g.length;
      const a=avg(own)*own.length/(own.length-1),b=Math.min(...groups.filter(g=>g!==own).map(avg));
      return sum+(b-a)/(Math.max(a,b)||1);
    },0)/n;
  }
  function fit(k){
    let best;
    for(let run=0;run<8;run++){
      const r=random(7001+run*83+k),centers=[X[Math.floor(r()*n)]];
      while(centers.length<k){
        const weights=X.map(x=>Math.min(...centers.map(c=>distance(x,c)**2)));
        let target=r()*weights.reduce((a,b)=>a+b,0);
        const j=weights.findIndex(w=>(target-=w)<0);
        centers.push(X[j<0?n-1:j]);
      }
      let labels=[];
      for(let iter=0;iter<100;iter++){
        const next=X.map(x=>{const d=centers.map(c=>distance(x,c));return d.indexOf(Math.min(...d))});
        if(next.every((v,i)=>v===labels[i]))break;
        labels=next;
        centers.forEach((_,j)=>{const members=X.filter((x,i)=>labels[i]===j);if(members.length)centers[j]=average(members)});
      }
      const J=X.reduce((s,x,i)=>s+distance(x,centers[labels[i]])**2,0);
      if(!best||J<best.J)best={k,J,labels};
    }
    return {...best,s:silhouette(best.labels)};
  }
  const fits=Array.from({length:9},(_,i)=>fit(i+2));
  let tree=clusters.map(c=>({ids:[c.id],x:c.x,w:c.count,h:0})),cut;
  while(tree.length>1){
    if(tree.length===4)cut=tree.map(t=>t.ids);
    let cost=Infinity,a,b;
    for(let i=0;i<tree.length;i++)for(let j=0;j<i;j++){
      const u=tree[i],v=tree[j],d=u.w*v.w/(u.w+v.w)*distance(u.x,v.x)**2;
      if(d<cost){cost=d;a=u;b=v}
    }
    tree=tree.filter(t=>t!==a&&t!==b).concat({ids:a.ids.concat(b.ids),children:[a,b],w:a.w+b.w,x:mix(a.x,b.x,b.w/(a.w+b.w)),h:Math.sqrt(2*cost)});
  }
  return {points,clusters,eigen,fits,tree:tree[0],cut,ari11:ari(labels,fit(11).labels),hand:silhouette(labels),wardARI:ari(clusters.map(c=>c.super),clusters.map(c=>cut.findIndex(g=>g.includes(c.id))))};
}
function ari(a,b){
  const pairs=x=>Object.values(x.reduce((m,k)=>(m[k]=(m[k]||0)+1,m),{})).reduce((s,n)=>s+n*(n-1)/2,0);
  const both=pairs(a.map((x,i)=>JSON.stringify([x,b[i]]))),u=pairs(a),v=pairs(b),exp=u*v/(a.length*(a.length-1)/2);
  return ((u+v)/2===exp)?1:(both-exp)/((u+v)/2-exp);
}
function betaSampler(){
  const r=random(9001);
  function gamma(a){
    const d=a-1/3,c=1/Math.sqrt(9*d);
    while(true){
      const x=Math.sqrt(-2*Math.log(r()))*Math.cos(2*Math.PI*r()),v=(1+c*x)**3;
      if(v<=0)continue;
      const u=r();
      if(u<1-.0331*x**4||Math.log(u)<x*x/2+d*(1-v+Math.log(v)))return d*v;
    }
  }
  return (n,k)=>{const a=gamma(1+k);return a/(a+gamma(1+n-k))};
}
// Pairwise ballots sample one preference probability. Abstentions carry no direction.
export function preferenceProbability(a,b){
  if(a===b)return .5;
  const beta=betaSampler();
  let above=0;
  for(let i=0;i<10000;i++)if(beta(a+b,b)>.5)above++;
  return above/10000;
}
export function posterior(na,ra,nb,rb){
  const beta=betaSampler(),bins=[Array(48).fill(0),Array(48).fill(0)],lift=[];
  for(let i=0;i<20000;i++){
    const a=beta(na,ra),b=beta(nb,rb);lift.push(b-a);
    [a,b].forEach((v,j)=>bins[j][Math.min(47,Math.floor(v*48))]++);
  }
  lift.sort((a,b)=>a-b);
  return {p:lift.filter(x=>x>0).length/lift.length,lo:lift[500],hi:lift[19499],bins};
}
