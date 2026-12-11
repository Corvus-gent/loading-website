// Final build stage. Hash the rewritten bytes so transitive changes invalidate importers.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {basename,dirname,extname,join,relative,resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../../kaoly/invite/",import.meta.url));
const dir=join(root,"immutable");mkdirSync(dir,{recursive:true});
const prefix="/kaoly/invite/", cache=new Map();
function rewrite(body,parent) {
  return body.replace(/(["'])([^"'\n]+?\.(?:css|js|woff2|gif|webp))\1/g,(whole,q,ref)=>{
    if(ref.startsWith(prefix+"immutable/")) return whole;
    const file=ref.startsWith(prefix)?resolve(root,ref.slice(prefix.length)):resolve(dirname(parent),ref);
    if(relative(root,file).startsWith("..") || !existsSync(file))return whole;
    return q+asset(file)+q;
  });
}
function asset(file){
  if(cache.has(file))return cache.get(file);
  const ext=extname(file), bytes=readFileSync(file);
  const output=[".js",".css"].includes(ext)?Buffer.from(rewrite(bytes.toString(),file)):bytes;
  const hash=createHash("sha256").update(output).digest("hex").slice(0,20);
  const name=basename(file,ext)+"."+hash+ext;
  writeFileSync(join(dir,name),output);const url=prefix+"immutable/"+name;cache.set(file,url);return url;
}
const page=join(root,"view/index.html");
writeFileSync(page,rewrite(readFileSync(page,"utf8"),page));
