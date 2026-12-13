import {places} from './cn_places.js';

// Parse only on the first search. Match whole administrative components, never
// strip an unmatched province and then accept an unrelated city of the same name.
let index;
const aliases={
  '110000':['帝都','京','peking'],'310000':['魔都','沪'],'500000':['山城','渝'],
  '440300':['鹏城'],'440100':['羊城'],'510100':['蓉城'],'530100':['春城'],
  '810000':['hongkong'],'820000':['macao','macau'],'650100':['urumqi'],
  '530000':['滇'],'420000':['鄂'],'430000':['湘'],'440000':['粤'],'510000':['川','蜀'],
  '330000':['浙'],'350000':['闽'],'450000':['桂'],'320000':['苏'],'370000':['鲁'],
  '410000':['豫'],'340000':['皖'],'130000':['冀'],'360000':['赣'],'610000':['陕']
};
function directory(){
  if(index)return index;
  const byCode=new Map(),byName=new Map(),entries=[];
  for(const line of places.split('\n')){
    const [id,parent,name,n,py,lat,lon]=line.split('|');
    const short=name.slice(0,+n);
    const node={id,parent,name,short,py,lat:+lat/10000,lon:+lon/10000};
    byCode.set(id,node);
    entries.push(node);
    const keys=new Set([name,short,py,id,...(aliases[id]||[])]);
    if(name.endsWith('自治州'))keys.add(short+'州');
    if(name.endsWith('新区')&&name.length>3){keys.add(name.slice(0,-2));keys.add(py.replace(/xin$/,''))}
    const suffix=({市:'shi',区:'qu',县:'xian',省:'sheng'})[name.slice(-1)];
    if(suffix&&name.length===short.length+1)keys.add(py+suffix);
    for(const key of keys){
      if(!byName.has(key))byName.set(key,[]);
      byName.get(key).push(node);
    }
  }
  return index={byName,byCode,entries};
}
const normal=q=>String(q||'').trim().toLowerCase().normalize('NFD')
  .replace(/u\u0308/g,'v').replace(/[\u0300-\u036f\s，,·/.'’_-]/gu,'').replace(/^中国/,'');
const municipalities=new Set(['110000','120000','310000','500000','810000','820000']);
function asLocation(node){
  const {byCode}=directory();
  const p=byCode.get(node.parent),province=p&&byCode.get(p.parent);
  const admin=[province?.name,p?.name].filter(Boolean).join(' · ');
  const query=[province?.name,p?.name,node.name].filter(Boolean).join('');
  return {query,admin,name:node.name,lat:node.lat,lon:node.lon,country:'中国',timezone:
    node.id.startsWith('81')?'Asia/Hong_Kong':node.id.startsWith('82')?'Asia/Macau':'Asia/Shanghai'};
}
function isUnder(node,parent){
  if(!parent)return true;
  const {byCode}=directory();
  return node.parent===parent.id||byCode.get(node.parent)?.parent===parent.id;
}
const usable=node=>node.parent!=='100000'||municipalities.has(node.id);
// Allow one edit in a romanized name for suggestions only.
function nearRoman(a,b){
  if(Math.abs(a.length-b.length)>1)return false;
  if(a.length>b.length)return nearRoman(b,a);
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  if(a.length===b.length&&a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))return true;
  return a.slice(i+Number(a.length===b.length))===b.slice(i+1);
}
export function localPlaces(raw,partial=false){
  const term=normal(raw);
  if(!term||term.length>48)return [];
  const {byName,entries}=directory(),hits=new Map();
  const record=(node,score)=>{
    if(!usable(node)||score<=(hits.get(node)||0))return;
    hits.set(node,score);
  };
  function visit(text,parent,depth){
    if(depth>2)return;
    for(const node of byName.get(text)||[]){
      if(isUnder(node,parent))record(node,100+(node.name===text?1:0));
    }
    for(let i=1;i<text.length;i++){
      const parents=byName.get(text.slice(0,i));
      if(parents)for(const p of parents)if(isUnder(p,parent))visit(text.slice(i),p,depth+1);
    }
    if(!partial)return;
    if(!parent&&text.length<2&&/^[a-z]$/.test(text))return;
    for(const node of entries){
      if((node.name.startsWith(text)||node.py.startsWith(text))&&isUnder(node,parent))
        record(node,node.id.endsWith('00')?30:20);
    }
  }
  visit(term,null,0);
  // A province label alone is a filter, not its capital's coordinates.
  if(partial)for(const p of byName.get(term)||[]){
    if(!usable(p))for(const node of entries)if(node.parent===p.id)record(node,10);
  }
  if(partial&&!hits.size&&/^[a-z]{5,}$/.test(term)){
    for(const node of entries)if(nearRoman(term,node.py))record(node,node.id.endsWith('00')?8:4);
  }
  return [...hits].sort((a,b)=>b[1]-a[1]).slice(0,partial?7:32).map(([node])=>asLocation(node));
}
const choose=(candidates,error)=>({structuredContent:{ok:false,error,candidates}});
export async function weatherRequest(call,args,active){
  if(!args.query)return call(args);
  const matches=localPlaces(args.query);
  if(matches.length>1)return choose(matches,'有多个同名地区，请选择具体位置');
  if(matches.length===1){
    return call({location:matches[0],save:!!args.save,force:!!args.force});
  }
  const term=normal(args.query),{byName}=directory();
  const suggestions=localPlaces(term,true);
  if(byName.get(term)?.some(n=>!usable(n)))return choose(suggestions,'请补充城市或区县');
  // Keep international and unindexed names searchable. Do not save an
  // unconfirmed first hit, or pass a user's full street address to geocoding.
  if(/(?:街道|小区|弄|路\d|号楼|单元|室$)/.test(term))return choose([],'只需输入城市或区县，请勿填写详细地址');
  if(/[\u3400-\u9fff]/u.test(term)){
    if(suggestions.length)return choose(suggestions,'请确认要同步的地区');
    for(let i=2;i<term.length;i++){
      if(byName.get(term.slice(0,i))?.some(n=>n.parent==='100000'||n.id.endsWith('00')))
        return choose([],'本地未匹配到该行政区划，请核对上级地区或单独输入地名');
    }
  }
  const result=await call({query:args.query,save:false,force:!!args.force});
  if(!active())return;
  const sc=result?.structuredContent;
  if(sc?.candidates?.length>1)return choose(sc.candidates,'找到多个地区，请选择具体位置');
  if(!sc?.ok||!sc.location||!args.save){
    if(suggestions.length&&!sc?.ok)return choose(suggestions,'未找到精确匹配，请确认地区');
    return result;
  }
  return call({location:sc.location,save:true,force:false});
}
