// Local LuCI adapter. All RPC responses stay in this browser.
import {db,panel,sync,fastest} from './panel.js';
let revision;
if(location.hostname==='127.0.0.1')
setInterval(async () => {
    const next = await fetch('/revision').then(r => r.text());
    if (revision && revision !== next) location.reload();
    revision = next;
}, 1200);
const lang = localStorage.previewLang || 'fa';
document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
document.documentElement.lang = lang;
const pages=['nodes','subscribe','other','appearance','update','traffic','geoview','server','acl','log','users','lab'];
const page=pages.find(k=>new URLSearchParams(location.search).has(k))||'settings';
const current=page==='users'?'/?users':location.pathname+location.search;
for(const a of document.querySelectorAll('body>aside a'))
    if(a.getAttribute('href')===current) a.setAttribute('aria-current','page');
const online = location.search !== '?offline';
const state = {enabled:true, connected:online, running:online, status:online?'ready':'failed',
    server:'Frankfurt 03', host:'edge.example.org', protocol:'VLESS', exit_cc:'',
    latency_ms:online?64:0, route_ir:true, geo_ready:true, core_name:'xray',
    core_running:online, core_version:'26.3.27', uptime:145082, wan_isp:'Shatel'};
sync(state);
const clients = ['Pixel 9','Living Room TV','PS5','MacBook Air','iPad','Office PC'].map((hostname,i) =>
    ({hostname, mac:'02:00:00:00:00:0'+i, ip:'192.168.1.'+(15+i), wireless:i%3!==2,
      connected:i!==4, signal:-41-i*5, interface:i%3!==2?'wlan0':'lan', ssid:'Home'}));
const days = Array.from({length:30},(_,i)=>({d:new Date(Date.now()-(29-i)*86400000).toISOString().slice(0,10),
    up:Math.round((1+Math.cos(i)*0.6)*1e9), down:Math.round((5+Math.sin(i*2)*3+i%4)*1e9)}));
const traffic = {days,today:days.at(-1),week:days.slice(-7).reduce((a,d)=>({up:a.up+d.up,down:a.down+d.down}),{up:0,down:0})};
const responses = {state,traffic,getClients:clients,getSpeedLimits:[],getStatus:{mem_total_mb:484,mem_free_mb:296,temperature:'48.2',sensor:'SoC',load1:'0.24'},modemStatus:{SignalIcon:4,SignalIconNr:3,CurrentDownloadRate:3300000,CurrentUploadRate:50000,UnreadMessage:0,ConnectionStatus:'901'},speedTest:{mbps:38.62},check:{ttfb_ms:82,http_code:200}};
const model=JSON.parse(sessionStorage.devices||'{"limits":{},"blocked":{},"wifi":{}}');
function saved(){sessionStorage.devices=JSON.stringify(model);return {success:true}}
const rpc = {declare:({method,expect})=>async (name,arg,start,end,up,unit)=>{
    if(method==='moduleList'||method==='moduleRun'){
        const {simulate}=await import('/lab.js');
        return simulate(method,name,arg,start,end,up);
    }
    if(method==='networkFeatures')return {ports:['ttyUSB2'],radios:['radio0','radio1'],...model.network};
    if(method==='gamePriority'){
        model.network={...model.network,game:name==='on'?arg:null,rates:start+' · '+up+' / '+end+' Kbps',active:name==='on'};
        return saved();
    }
    if(method==='guestNetwork'){
        model.network={...model.network,guest:name==='on'?start:null,address:'192.168.73.1'};
        return saved();
    }
    if(method==='cellLock'){
        if(name==='lock')model.cell='2,'+start+','+end+',0';
        if(name==='unlock')model.cell='0,0,0,0';
        saved();
        return {success:true,cell:model.cell||'0,0,0,0'};
    }
    if(method==='modemAction'){
        if(arg==='band'){model.band=start;saved();return {result:'Demo · '+start}}
        return {result:'Demo USSD · OK'};
    }
    if(method==='listModems') return {devices:[
        {id:'wan:192.168.8.1',host:'192.168.8.1',sample:true},
        {id:'mm:0',sample:true},{id:'wan:192.168.0.1',host:'192.168.0.1',sample:true}
    ]};
    if(method==='modemStatus'){
        if(name==='mm:0')return {driver:'ModemManager',modem_generic_model:'USB LTE',modem_generic_state:'connected',
            modem_generic_signal_quality_value:76,modem_3gpp_operator_name:'Demo LTE',modem_3gpp_ussd_status:'idle',supported:'eutran-3 eutran-7 eutran-20',current:model.band||'eutran-3'};
        if(name==='wan:192.168.0.1')return {driver:'WAN',rx_bytes:4387000000,tx_bytes:622000000};
        return {driver:'HiLink',CurrentDownload:8432100000,CurrentUpload:441000000,...responses.modemStatus};
    }
    if(method==='getBandwidth') return clients.map(({ip},i)=>({ip,rx:12492150*(i+1),tx:789242*(i+3)}));
    if(method==='getSpeedLimits') return Object.values(model.limits);
    if(method==='setSpeedLimit'){
        model.limits[name]={mac:name,ip:arg,download_val:start,download_unit:end,upload_val:up,upload_unit:unit};
        return saved();
    }
    if(method==='deleteSpeedLimit'){delete model.limits[name];return saved()}
    if(method==='getWifiInterfaces') return ['Home','Guest'].map((ssid,i)=>({
        device:'radio'+i,ssid,section:ssid,macfilter:'deny',maclist:model.wifi[ssid]||[]
    }));
    if(method==='setMacFilter'){
        const macs=new Set(model.wifi[name]||[]);
        if(start==='add') macs.add(arg);else macs.delete(arg);
        model.wifi[name]=[...macs];
        return saved();
    }
    if(method==='setFirewallRule'){model.blocked[name]=arg==='block';return saved()}
    const rules=Object.keys(model.blocked).filter(mac=>model.blocked[mac]).map(src_mac=>({src_mac,target:'REJECT'}));
    if(method==='getClientDetail') return clients.find(c=>c.mac===name) || {};
    const schedules=JSON.parse(sessionStorage.schedules || '{}');
    if(method==='getFirewallRules') return expect.rules ? rules : {rules,schedules:Object.values(schedules)};
    if(method==='setSchedule'){
        if(arg==='delete') delete schedules[name];
        else schedules[name]={mac:name,start,end};
        sessionStorage.schedules=JSON.stringify(schedules);
        return {success:true};
    }
    if(method==='action' && name==='reselect') fastest();
    if(/^(set|delete)/.test(method)) return {error:'این تنظیم به روتر نیاز دارد'};
    if(name==='set_lang') localStorage.previewLang=arg;
    return responses[method] || {};
}};
const L = {env:{dispatchpath:[,,,page]},resource:s=>'/'+s,url:(...args)=>'/'+args.join('/')};
function E(tag, attrs, children){
    const fragment = Array.isArray(tag);
    const el = fragment ? document.createDocumentFragment() : document.createElement(tag);
    if(fragment) children = attrs || tag;
    else for(const [k,v] of Object.entries(attrs||{})){
        if(typeof v==='function') el.addEventListener(k,v);
        else if(v!=null) el.setAttribute(k,v);
    }
    for(const child of [children].flat(Infinity)) if(child!=null) el.append(child);
    return el;
}
String.prototype.format=function(...args){return this.replace(/%[sd]/g,()=>args.shift())};
const baseclass={extend:x=>x};
let timeout;
function notice(text){
    const toast=document.querySelector('body>aside span');
    toast.textContent=text;
    clearTimeout(timeout);
    timeout=setTimeout(()=>toast.textContent='',3500);
}
function showModal(title,content){
    const dlg=E('dialog',{},[E('h3',{},title),...content]);
    dlg.onclose=()=>dlg.remove();
    document.querySelector('.mk').append(dlg);
    dlg.showModal();
}
const env={baseclass,view:baseclass,dom:{content:(el,n)=>el.replaceChildren(...[n].flat())},L,E,rpc,
    poll:{add(){}},ui:{showModal,hideModal:()=>document.querySelector('dialog')?.close(),addNotification:(_,el)=>notice(el.textContent),createHandlerFn:(ctx,fn)=>fn.bind(ctx)},uci:{load:async()=>{},get:(a,b,k)=>k==='lang'?lang:
        k==='connection_check_sites'?['ig','reddit','x'].filter((id,i)=>db.options['check'+['Instagram','Reddit','X'][i]]!==false):undefined},navigation:{}};
async function load(file){
    const src=await fetch('/'+file+'.js').then(r=>r.text());
    return Function(...Object.keys(env),src+'\n//# sourceURL='+file+'.js')(...Object.values(env));
}
for(const [key,file] of Object.entries({zh:'lang_zh',ru:'lang_ru',i18n:'i18n',pui:'ui',checksites:'connectionchecks',status:'status'}))
    env[key]=await load('zirgozar/'+file);
env.i18n.setLang(lang);
env.frame=env.pui;
const view=document.querySelector('#view');
if(page==='users'||page==='lab'){
    env.qr=await load('zirgozar/qr');
    env.modemUI=await load('view/zirgozar/users/modems');
    env.clientUI=await load('zirgozar/clients');
    const details=new URLSearchParams(location.search).has('mac');
    const tab=page==='lab'?'network':new URLSearchParams(location.search).get('tab');
    const dashboard=await load('view/zirgozar/users/'+(details?'details':['wifi','bandwidth','firewall','network','center','diagnostics'].includes(tab)?tab:'dashboard'));
    view.append(await dashboard.render(await dashboard.load()));
}else if(page!=='settings'){
    const links=await load('zirgozar/nodelink'),qr=await load('zirgozar/qr');
    view.append(env.pui.page([panel(page,E,env.pui,links,qr,notice)]));
}else view.append(env.pui.page(env.status.render([state,traffic]).top));
window.addEventListener('hashchange',()=>{
    if(page==='appearance'||page==='other')location.reload();
});
for(const a of document.querySelectorAll('a[href^="/admin/services/zirgozar/"]')){
    const name=a.pathname.split('/').pop();
    if(pages.includes(name))a.href='/?'+name+a.hash;
    if(name==='settings')a.href=a.hash.includes('node')?'/?nodes':'/';
}
document.addEventListener('click',e=>{
    const row=e.target.closest('tr[data-mac]');
    if(row && !e.target.closest('button,input,select')){
        e.preventDefault();
        e.stopPropagation();
        location.href='/?users&mac='+encodeURIComponent(row.dataset.mac);
        return;
    }
    const a=e.target.closest('a');
    if(!a || !a.pathname.startsWith('/admin/')) return;
    e.preventDefault();
    if(a.pathname.endsWith('/users')) location.href='/?users';
    else if(a.pathname.endsWith('/settings')) location.href='/';
    else if(/\/users\/(wifi|bandwidth|firewall|network|center|diagnostics)$/.test(a.pathname)) location.href='/?users&tab='+a.pathname.split('/').pop();
    else if(a.pathname.endsWith('/details')) location.href='/?users&'+a.search.slice(1);
    else if(pages.includes(a.pathname.split('/').pop()))location.href='/?'+a.pathname.split('/').pop();
},true);
