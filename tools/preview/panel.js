// Standalone preview. No LuCI calls or subscription downloads on page load.
const schemes=['l2tp','pptp','openvpn','vless','vmess','trojan','ss','ssr','hysteria','hysteria2','hy2','tuic','socks','socks5','http','https','wireguard','wg','anytls','ssh'];
const demo=(host,name,scheme='vless')=>scheme+'://00000000-0000-4000-8000-000000000001@'+host+'.example.org:443?security=tls#'+encodeURIComponent(name);
const seed={nodes:[
 {id:1,name:'Frankfurt 03',uri:demo('fra','Frankfurt 03'),ms:64},
 {id:2,name:'Amsterdam 02',uri:demo('ams','Amsterdam 02','trojan'),ms:78,sub:1},
 {id:3,name:'Helsinki 01',uri:demo('hel','Helsinki 01'),ms:105,sub:1}],
 subs:[{id:1,name:'Europe',url:'https://example.org/demo',period:'24',enabled:true}],
 active:1,events:['پنل آزمایشی آماده است'],options:{},rules:[],acl:[],server:[]};
export const db=JSON.parse(sessionStorage.ezwrtPanel||'null')||seed;
function save(msg){
 db.events.unshift(new Date().toLocaleTimeString('fa-IR')+'  '+msg);
 db.events.length=Math.min(100,db.events.length);
 sessionStorage.ezwrtPanel=JSON.stringify(db);
}
function proto(uri){
 if(/^remote\s+/im.test(uri))return 'openvpn';
 if(/^\[Interface\]/im.test(uri))return 'wireguard';
 return uri.split(':')[0].toLowerCase();
}
function preferred(a,b){return (a.priority||1000)-(b.priority||1000)||(a.ms||Infinity)-(b.ms||Infinity)}
export function sync(state){
 const node=db.nodes.find(n=>n.id===db.active);
 if(node) Object.assign(state,{server:node.name,protocol:proto(node.uri).toUpperCase()+(node.exit?' → VLESS':''),host:host(node.uri),latency_ms:node.ms||0});
 else Object.assign(state,{server:'',host:'',protocol:'',latency_ms:0});
 state.route_ir=db.options.direct!==false;
 state.stats_enabled=db.options.stats!==false;
 if(!node||db.options.enabled===false) Object.assign(state,{enabled:false,running:false,connected:false,status:'idle'});
}
function host(uri){
 const file=uri.match(/^(?:remote\s+|Endpoint\s*=\s*)([^\s:]+)/im);
 if(file)return file[1];
 try{return new URL(uri).hostname||'—'}catch{return '—'}}
export function fastest(){
 const n=db.nodes.filter(x=>x.ms).sort(preferred)[0];
 if(n){db.active=n.id;save('انتخاب سریع‌ترین کانفیگ');location.reload()}
}
export function panel(page,E,ui,links,qr,notice){
 const el=(tag,cls,kids)=>E(tag,{class:cls},kids);
 const btn=(title,click,cls='')=>{
  const glyph={'افزودن':'plus','افزودن کانفیگ':'plus','افزودن اشتراک':'plus','تست':'pulse','تست گروهی':'pulse','ویرایش':'pencil','حذف':'trash','بررسی نسخه':'refresh','به‌روزرسانی':'refresh','ورود محتوا':'file-plus','QR و کپی':'qr','کانفیگ‌ها':'layers','فعال':'check'}[title];
  return E('button',{type:'button',class:cls,click},glyph?[ui.icon(glyph),title]:title);
 };
 const actions=(...items)=>el('div','pv-actions',items);
 const bar=(...items)=>el('div','pv-bar',items);
 const field=(title,input)=>E('label',{},[title,input]);
 const input=(value='',type='text',placeholder='')=>E('input',{type,value,placeholder,dir:'auto'});
 const select=(pairs,value)=>{const s=E('select',{},pairs.map(([v,t])=>E('option',{value:v},t)));s.value=String(value);return s};
 const text=t=>E('p',{},t);
 const root=el('div','pv',[]);
 const symbols={nodes:'layers',subscribe:'rss',traffic:'shield',geoview:'globe',server:'server',acl:'lock',update:'download',log:'book'};
 const card=(title,...body)=>ui.card(title,symbols[page]||'grid',null,el('div','ew-list',body));
 const row=(name,detail,buttons,active=false)=>el('div','pv-row'+(active?' selected':''),[ui.icon(symbols[page]||'grid'),E('div',{},[E('b',{dir:'auto'},name),E('small',{},String(detail).split(' · ').filter(Boolean).map(part=>E('bdi',{},part)))]),buttons]);
 const go=(href,label)=>E('a',{href},label);
 let search='',filter='all',sort='original';
 function commit(msg){save(msg);render();notice(msg)}
 function modal(title,fields,submit,label='ذخیره'){
  const error=E('div',{role:'alert'});
  const dlg=el('dialog','pv-dialog',[]);
  const ok=E('button',{type:'submit',class:'main'},label);
  const close=()=>dlg.close();
  const form=E('form',{submit:async e=>{
   e.preventDefault();ok.disabled=true;
   try{await submit();close()}catch(err){error.textContent=err.message;ok.disabled=false}
  }},[bar(E('h3',{},title),btn('بستن',close)),...fields,error,submit?actions(ok,btn('انصراف',close)):'']);
  dlg.append(form);dlg.onclose=()=>dlg.remove();document.querySelector('.mk').append(dlg);dlg.showModal();
 }
 function remove(title,fn){modal('تایید حذف',[text(title)],()=>{fn();commit('حذف شد')},'حذف')}
 function read(raw,sub){
  let data=raw.trim();
  if(/^(?:remote\s+|\[Interface\])/im.test(data)){
   if(host(data)==='—')throw Error('آدرس سرور در فایل پیدا نشد');
   return [{id:cryptoId(),uri:data,sub,name:host(data)}];
  }
  if(!data.includes('://')){
   try{data=new TextDecoder().decode(Uint8Array.from(atob(data.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)))}catch{}
  }
  return data.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((uri,i)=>{
   const scheme=uri.split('://')[0].toLowerCase();
   if(!schemes.includes(scheme)||!/^[-\w]+:\/\/[^#\s]+/.test(uri)||(!['vmess','ss','ssr'].includes(scheme)&&host(uri)==='—'))
    throw Error('لینک سطر '+(i+1)+' معتبر نیست');
   return {id:cryptoId(),uri,sub,name:links.nameFromLink(uri)||host(uri)};
  });
 }
 function cryptoId(){return Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-')}
 function editor(node,sub){
  const name=input(node?.name||'');
  const box=E('textarea',{dir:'ltr',placeholder:'vless://…\ntrojan://…',spellcheck:'false'},node?.uri||'');
  const file=E('input',{type:'file',accept:'.txt,.conf,.list,.ovpn',change:async()=>{if(file.files[0])box.value=await file.files[0].text()}});
  const priority=input(node?.priority||'','number','خودکار');
  priority.min=1;priority.max=999;
  const color=select([['','پیش‌فرض'],['blue','آبی'],['green','سبز'],['yellow','زرد'],['orange','نارنجی'],['red','قرمز'],['purple','بنفش']],node?.color||'');
  const exit=select([['','بدون مرحله دوم'],...db.nodes.filter(n=>n!==node&&proto(n.uri)==='vless').map(n=>[n.id,n.name])],node?.exit||'');
  modal(node?'ویرایش کانفیگ':sub?'ورود محتوای اشتراک':'افزودن کانفیگ',[
   field('نام اختیاری',name),field('لینک، متن Base64 یا فایل OpenVPN و WireGuard',box),file,
   bar(field('اولویت اتصال',priority),field('رنگ کانفیگ',color)),
   field('خروجی VLESS برای ورودی OpenVPN',exit),
   btn('نمونه',()=>box.value=demo('par','Paris 04')+'\n'+demo('lon','London 05','trojan')),
   text('محتوا در همین تب می‌ماند. برای آزمایش از لینک نمونه استفاده کن.')],()=>{
    const items=read(box.value,sub?.id);
    if(!items.length||node&&items.length!==1)throw Error('تعداد لینک‌ها را بررسی کن');
    const seen=new Set(db.nodes.filter(n=>n!==node).map(n=>n.uri));
    const unique=items.filter(n=>!seen.has(n.uri)&&seen.add(n.uri));
    if(!unique.length)throw Error('این کانفیگ از قبل وجود دارد');
    if(name.value.trim())unique.forEach((n,i)=>n.name=name.value.trim()+(unique.length>1?' '+(i+1):''));
    if(exit.value&&unique.some(n=>proto(n.uri)!=='openvpn'))throw Error('برای اتصال دومرحله‌ای ورودی OpenVPN انتخاب کن');
    if(node&&proto(unique[0].uri)!=='vless'&&db.nodes.some(n=>n.exit===String(node.id)))throw Error('ابتدا این خروجی را از زنجیره جدا کن');
    unique.forEach(n=>Object.assign(n,{priority:Number(priority.value)||null,color:color.value,exit:exit.value}));
    if(node)Object.assign(node,{...unique[0],id:node.id,sub:node.sub,ms:null});
    else db.nodes.push(...unique);
    if(sub)sub.updated=Date.now();
    commit(node?'کانفیگ ویرایش شد':unique.length+' کانفیگ اضافه شد');
   });
 }
 function share(node){
  const box=E('textarea',{dir:'ltr',readonly:''},node.uri);
  const code=qr.svg(node.uri,220);
  modal('اشتراک‌گذاری',[code||text('لینک برای QR طولانی است'),box,btn('کپی لینک',async()=>{
   try{await navigator.clipboard.writeText(node.uri)}catch{box.select();if(!document.execCommand('copy'))return notice('لینک را دستی کپی کن')}
   notice('کپی شد');
  },'main')]);
 }
 function ping(n){n.ms=38+Math.floor(Math.random()*148)}
 function nodes(){
  const q=input(search,'search','جست‌وجوی نام، سرور یا پروتکل');
  const group=select([['all','همه منابع'],['manual','دستی'],...db.subs.map(s=>[s.id,s.name])],filter);
  const order=select([['original','ترتیب ورود'],['priority','اولویت اتصال'],['ms','کمترین تاخیر'],['name','نام']],sort);
  const list=E('div'),count=E('small');
  const visible=()=>db.nodes.filter(n=>(filter==='all'||filter===String(n.sub||'manual'))&&[n.name,host(n.uri),n.uri.split(':')[0]].join(' ').toLowerCase().includes(search.toLowerCase())).sort((a,b)=>sort==='priority'?preferred(a,b):sort==='ms'?(a.ms||Infinity)-(b.ms||Infinity):sort==='name'?a.name.localeCompare(b.name):0);
  function draw(){
   const items=visible();count.textContent=items.length+' از '+db.nodes.length+' کانفیگ';
   list.replaceChildren(...items.map(n=>{
    const active=n.id===db.active;
    return row(ui.profileBadge(n.name,n.color,n.priority),[proto(n.uri).toUpperCase(),n.exit?'خروجی '+(db.nodes.find(x=>String(x.id)===n.exit)?.name||'ناموجود'):'',host(n.uri),db.subs.find(s=>s.id===n.sub)?.name||'دستی',n.ms?n.ms+' ms':'—'].join(' · '),
     actions(btn(active?'فعال':'انتخاب',()=>{db.active=active?null:n.id;commit(active?'انتخاب لغو شد':'سرور فعال تغییر کرد')},active?'main':''),
     btn('تست',()=>{ping(n);commit('تست نمونه انجام شد')}),btn('ویرایش',()=>editor(n)),btn('QR و کپی',()=>share(n)),
     btn('حذف',()=>remove(n.name,()=>{if(db.nodes.some(x=>x.exit===String(n.id)))throw Error('این کانفیگ خروجی یک زنجیره است');db.nodes=db.nodes.filter(x=>x!==n);if(active)db.active=null}),'danger')),active)
   }));
   if(!items.length)list.append(text('کانفیگی پیدا نشد'));
  }
  q.oninput=()=>{search=q.value;draw()};group.onchange=()=>{filter=group.value;draw()};order.onchange=()=>{sort=order.value;draw()};draw();
  return card('کانفیگ‌ها',bar(actions(btn('افزودن کانفیگ',()=>editor(),'main'),btn('انتخاب با اولویت',()=>{const n=db.nodes.filter(n=>n.ms&&(!n.exit||db.nodes.some(x=>String(x.id)===n.exit&&x.ms))).sort(preferred)[0];if(!n)return notice('ابتدا تست گروهی بگیر');db.active=n.id;commit(n.name+' انتخاب شد')}),btn('تست گروهی',()=>{visible().forEach(ping);commit('تاخیرها شبیه‌سازی شدند')}),go('/?subscribe','اشتراک‌ها')),count),bar(q,group,order),list,text('تاخیرها شبیه‌سازی شده‌اند. انتخاب سرور در صفحه خانه نمایش داده می‌شود.'));
 }
 function subscription(s){
  const name=input(s?.name),url=input(s?.url,'url','https://…'),period=select([['0','دستی'],['6','۶ ساعت'],['12','۱۲ ساعت'],['24','روزانه']],s?.period||'24');
  modal(s?'ویرایش اشتراک':'افزودن اشتراک',[field('نام',name),field('آدرس اشتراک',url),field('دوره به‌روزرسانی آزمایشی',period),
   btn('نمونه',()=>{name.value='Asia';url.value='https://example.org/asia'}),
   text('برای آدرس‌های دلخواه محتوای فایل را دستی وارد کن. این محیط درخواست شبکه نمی‌فرستد.')],()=>{
    const address=url.value.trim();
    if(!name.value.trim()||!/^https?:\/\/[^/]/i.test(address))throw Error('نام و لینک معتبر وارد کن');
    if(db.subs.some(x=>x!==s&&x.url===address))throw Error('اشتراک تکراری است');
    const data={name:name.value.trim(),url:address,period:period.value};
    if(s)Object.assign(s,data);else db.subs.push({...data,id:cryptoId(),enabled:true});
    commit('اشتراک ذخیره شد');
   });
 }
 function refresh(s){
  if(!s.enabled)return;
  if(new URL(s.url).hostname!=='example.org')return editor(null,s);
  const items=read(['tokyo','osaka'].map((h,i)=>demo(h+'-'+db.subs.indexOf(s),s.name+' '+(i+1))).join('\n'),s.id);
  db.nodes.push(...items.filter(n=>!db.nodes.some(x=>x.uri===n.uri)));s.updated=Date.now();commit('داده نمونه همگام شد');
 }
 function subs(){
  return card('اشتراک‌ها',bar(btn('افزودن اشتراک',()=>subscription(),'main'),go('/?nodes','کانفیگ‌ها')),
   text('به‌روزرسانی برای نمونه‌ها شبیه‌سازی می‌شود. برای سایر منابع از ورود فایل یا متن استفاده کن.'),
   ...db.subs.map(s=>row(s.name,[host(s.url),db.nodes.filter(n=>n.sub===s.id).length+' کانفیگ',s.period==='0'?'دستی':s.period+' ساعت',s.updated?new Date(s.updated).toLocaleString('fa-IR'):''].join(' · '),
    actions(btn(s.enabled?'فعال':'غیرفعال',()=>{s.enabled=!s.enabled;commit('وضعیت ذخیره شد')},s.enabled?'main':''),
    s.enabled?btn('به‌روزرسانی',()=>refresh(s)):'',btn('ورود محتوا',()=>editor(null,s)),
    btn('کانفیگ‌ها',()=>location.href='/?nodes&source='+s.id),btn('ویرایش',()=>subscription(s)),
    btn('حذف',()=>remove('اشتراک حذف و کانفیگ‌ها به بخش دستی منتقل شوند؟',()=>{
     db.subs=db.subs.filter(x=>x!==s);db.nodes.filter(n=>n.sub===s.id).forEach(n=>delete n.sub)
    }),'danger')))),db.subs.length?'':text('هنوز اشتراکی اضافه نشده است'));
 }
 const collections={traffic:['مدیریت قوانین','دامنه یا IP',['مستقیم','تونل','مسدود']],acl:['کنترل دسترسی','IP یا MAC دستگاه',['مجاز','مسدود','مستقیم']],server:['سمت سرور','پورت',['SOCKS','HTTP','Shadowsocks']]};
 function records(){
  const [title,label,choices]=collections[page],items=db[page==='traffic'?'rules':page];
  function edit(item){
   const value=input(item?.value),mode=select(choices.map(c=>[c,c]),item?.mode||choices[0]);
   modal(title,[field(label,value),field('نوع',mode)],()=>{
    const v=value.value.trim();
    if(!v||page==='server'&&(!/^\d+$/.test(v)||+v<1||+v>65535))throw Error('مقدار معتبر وارد کن');
    if(items.some(x=>x!==item&&x.value===v))throw Error('تکراری است');
    if(item)Object.assign(item,{value:v,mode:mode.value});else items.push({value:v,mode:mode.value,on:true});
    commit('ذخیره شد');
   });
  }
  return card(title,bar(btn('افزودن',()=>edit(),'main'),text('تنظیمات آزمایشی همین تب')), ...items.map(x=>row(x.value,x.mode,actions(
   btn(x.on?'فعال':'خاموش',()=>{x.on=!x.on;commit('وضعیت تغییر کرد')}),btn('ویرایش',()=>edit(x)),btn('حذف',()=>remove(x.value,()=>items.splice(items.indexOf(x),1)),'danger')))),items.length?'':text('فهرست خالی است'));
 }
 function settings(){
  function setting(key,title,detail,icon,initial=true){
   const sw=E('button',{type:'button',class:'ew-switch',role:'switch','aria-label':title,'aria-checked':String(db.options[key]??initial)});
   sw.onclick=()=>{db.options[key]=sw.getAttribute('aria-checked')!=='true';sw.setAttribute('aria-checked',String(db.options[key]));save(title+' تغییر کرد');notice('تنظیمات پیش‌نمایش ذخیره شد')};
   return el('div','ew-option',[ui.icon(icon),el('div','',[E('b',{},title),E('small',{},detail)]),sw]);
  }
  function block(group,title,icon,...content){
   const box=ui.card(title,icon,null,el('div','ew-body',content));
   box.dataset.pref=group;return box;
  }
  const source=select([['internet','اینترنت روتر'],['tunnel','تونل فعال']],db.options.ledSource||'internet');
  source.onchange=()=>{db.options.ledSource=source.value;save('مبنای چراغ تغییر کرد')};
  function shade(key,label,fallback){
   return el('div','ew-body',[E('b',{},label),ui.ledPalette(db.options[key]||fallback,label,false,value=>{
    db.options[key]=value;save('رنگ چراغ تغییر کرد');
   })]);
  }
  return ui.preferences([
   block('general','اتصال اینترنت','globe',setting('enabled','اتصال اصلی','فعال‌سازی کانفیگ انتخاب‌شده','power'),setting('direct','مسیر مستقیم ایران','اتصال به سایت‌های داخلی بدون تونل','router')),
   block('general','مصرف و حریم خصوصی','shield',setting('stats','آمار مصرف','ثبت حجم دانلود و آپلود دستگاه‌ها','chart'),setting('ads','مسدود کردن تبلیغات','فیلتر دامنه‌های تبلیغاتی','lock',false)),
   block('display','چیدمان منو','monitor',ui.layoutPicker(),setting('compact','نمای فشرده کانفیگ‌ها','نمایش ردیف‌های بیشتر در صفحه','list',false)),
   block('display','چراغ روتر','sun',setting('led','نمایش وضعیت اتصال','بررسی هر ۱۵ ثانیه','signal',false),
    field('مبنای اتصال',source),shade('led_connected','متصل','original'),shade('led_disconnected','قطع','burgundy')),
   block('network','بررسی اتصال','pulse',...['Instagram','Reddit','X'].map(site=>setting('check'+site,site,'نمایش در صفحه خانه','globe'))),
   block('network','مدیریت شبکه','router',go('/?lab','اولویت بازی و شبکه مهمان'),go('/?users&tab=center','کیفیت اینترنت و مسیریابی')),
   block('advanced','تنظیمات هسته','cpu',go('/?update','بررسی نسخه Xray و Sing-box'),go('/?users&tab=diagnostics','عیب‌یابی روتر'))
  ]);
 }
 function section(){
  if(collections[page])return records();
  if(page==='nodes')return nodes();
  if(page==='subscribe')return subs();
  if(page==='other'||page==='appearance')return settings();
  if(page==='update')return card('به‌روزرسانی آزمایشی',...['EasyWRT','Xray','Sing-box','GeoIP'].map(k=>row(k,db.options[k]||'بررسی نشده',btn('بررسی نسخه',()=>{db.options[k]='آخرین نسخه نمونه';commit('بررسی آزمایشی انجام شد')}))));
  if(page==='log'){
   const q=input('','search','جست‌وجو در گزارش‌ها'),out=E('div');
   q.oninput=()=>out.replaceChildren(...db.events.filter(e=>e.includes(q.value)).map(text));q.oninput();
   return card('گزارش فعالیت این تب',bar(q,btn('پاک کردن',()=>remove('همه گزارش‌ها پاک شوند؟',()=>db.events=[]))),out);
  }
  const q=input('','text','192.168.10.1'),out=E('output');
  return card('موقعیت‌یاب',field('IP',q),btn('بررسی',()=>{
   out.textContent=/^(192\.168\.|10\.|127\.|172\.(1[6-9]|2\d|3[01])\.)/.test(q.value)?'شبکه محلی':'داده مکانی در پیش‌نمایش موجود نیست'
  },'main'),out);
 }
 function render(){root.classList.toggle('compact',!!db.options.compact);root.replaceChildren(section())}
 filter=new URLSearchParams(location.search).get('source')||'all';
 render();return root;
}
