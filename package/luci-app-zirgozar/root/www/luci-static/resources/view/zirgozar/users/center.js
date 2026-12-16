// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
'require zirgozar.clients as clientUI';
'require zirgozar.i18n as i18n';
'require zirgozar.qr as qr';
'require rpc';
var list=rpc.declare({object:'luci.zirgozar_clients',method:'moduleList',expect:{'':{}}});
var call=rpc.declare({object:'luci.zirgozar_clients',method:'moduleRun',params:['module','op','a','b','c'],expect:{'':{}},nobatch:true});
var devices=rpc.declare({object:'luci.zirgozar_clients',method:'getClients',expect:{clients:[]}});
return clientUI.view('center',{
	load:function(){return Promise.all([list(),devices(),rpc.declare({object:'luci.zirgozar_clients',method:'getWifiInterfaces',expect:{interfaces:[]}})()]);},
	render:function(values){
		var enabled=values[0], clients=values[1];
		function t(f,e){return i18n.get()==='fa'?f:e;}
		var root=E('div',{'class':'zgz-client-subpage'});
		var grid=E('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:16px;align-items:start'});
		var names={
			quality:t('کیفیت و مصرف','Quality & usage'),
			gaming:t('مرکز بازی','Gaming'),
			routing:t('انتخاب هوشمند مسیر','Smart routing'),
			family:t('خانواده و وای‌فای','Family & Wi-Fi'),
			modem:t('سیگنال و سیم‌کارت','Mobile network'),
			safety:t('نگهداری و بازیابی','Maintenance'),
			home:t('داشبورد شخصی','My dashboard')
		};
		function node(tag,text){return E(tag,{},String(text));}
		function bytes(n){return n>1e9?(n/1e9).toFixed(2)+' GB':(n/1e6).toFixed(2)+' MB';}
		function metric(label,value){return E('div',{style:'padding:10px 12px;border-radius:12px;background:var(--soft);display:grid;gap:4px'},[node('small',label),E('bdi',{dir:'ltr',style:'font-size:18px;font-weight:700;color:var(--zgz-accent)'},value)]);}
		function tiles(items){return E('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:7px'},items);}
		function plot(data){
			var chart=E('div',{dir:'ltr',style:'height:90px;display:flex;align-items:end;gap:1px;margin-block:12px'});
			var max=Math.max(1,...data.map(r=>r[1]));
			data.forEach(function(r){
				var label=new Date(r[0]*1000).toLocaleTimeString()+' · '+(r[1]<0?'—':r[1]+' ms')+' · '+r[3]+'%';
				chart.appendChild(E('div',{title:label,style:'flex:1;min-width:0;border-radius:3px;height:'+Math.max(4,r[1]<0?100:100*r[1]/max)+'%;background:'+(r[3]>0?'#e78236':'var(--zgz-accent)')}));
			});
			return chart;
		}
		function panel(id){
			var box=E('section',{'class':'cbi-section',style:'display:grid;min-width:0;gap:12px;padding:18px;margin:0'});
			var out=E('div',{role:'status',style:'overflow-wrap:anywhere;white-space:pre-wrap;max-height:370px;overflow:auto'});
			var body=E('div',{style:'display:grid;gap:12px;min-width:0'});
			function btn(label,fn,primary){
				return E('button',{type:'button','class':'mk-btn'+(primary?' primary':''),click:fn,style:'margin:0'},label);
			}
			function row(...items){body.appendChild(E('div',{'class':'mk-row',style:'flex-wrap:wrap;gap:8px'},items));}
			function hint(v){body.appendChild(node('small',v));}
			function field(label,type,value,opts){
				var attr={style:'min-width:0;width:100%;margin:0',dir:'auto','aria-label':label};
				var input=opts?E('select',attr,opts.map(x=>E('option',{value:x[0]},x[1]))):E('input',Object.assign(attr,{type:type,value:value||'',autocomplete:'off'}));
				body.appendChild(E('label',{style:'display:grid;gap:5px'},[label,input]));
				return input;
			}
			function send(op,args,paint,warning){
				if(box.getAttribute('aria-busy')==='true'||(warning&&!window.confirm(warning)))return;
				box.setAttribute('aria-busy','true');
				out.textContent=t('در حال بررسی…','Working…');
				var a=args||[];
				return call(id,op,a[0]||'',a[1]||'',a[2]||'').then(function(r){
					if(r.error||(!r.success && r.text==null))throw Error(r.error||'RPC');
					out.textContent='';
					if(paint)paint(r.text||'');
					else out.textContent=r.text||t('انجام شد','Done');
				}).catch(function(e){out.textContent=t('بررسی ناموفق · ','Unavailable · ')+e.message;}).finally(function(){box.removeAttribute('aria-busy');});
			}
			function action(label,op,paint,warning){return btn(label,()=>send(op,[],paint,warning));}
			function empty(){out.textContent=t('هنوز داده‌ای ثبت نشده','No measurements yet');}
			var toggle=btn(enabled[id]?t('غیرفعال‌سازی','Disable'):t('فعال‌سازی','Enable'),function(){
				send(enabled[id]?'disable':'enable',[],function(){enabled[id]=!enabled[id];if(id==='home'&&!enabled[id])localStorage.removeItem('easyCards');box.replaceWith(panel(id));},
					!enabled[id] && id==='quality'?t('هر پنج دقیقه چند پینگ به 1.1.1.1 ارسال شود؟','Ping 1.1.1.1 every five minutes?'):null);
			},!enabled[id]);
			box.appendChild(E('div',{'class':'mk-row',style:'justify-content:space-between;gap:8px'},[node('h3',names[id]),toggle]));
			function ping(text){
				var [ms,jitter,loss]=text.split(' ').map(Number);
				var score=Math.max(0,Math.round(100-loss-0.15*Math.max(0,ms-30)-Math.max(0,jitter)));
				out.appendChild(tiles([metric(t('پینگ','Ping'),ms<0?'—':ms+' ms'),metric(t('نوسان','Jitter'),jitter<0?'—':jitter+' ms'),metric(t('اتلاف','Loss'),loss+'%'),metric(t('امتیاز تقریبی','Estimate'),ms<0?'—':score+'/100')]));
			}
			function history(text){
				if(!text)return empty();
				var data=text.trim().split('\n').map(l=>l.split(' ').map(Number)).filter(r=>r[0]*1000>Date.now()-86400000);
				if(!data.length)return empty();
				out.appendChild(plot(data));
				out.appendChild(node('small',t('نمونه‌های پاسخ‌دار','Samples with replies')+' · '+data.filter(r=>r[3]<100).length+'/'+data.length));
			}
			function usage(text){
				if(!text)return empty();
				text.split('\n').forEach(l=>{
					var [mac,rx,tx]=l.split(' '),device=clients.find(c=>c.mac.toUpperCase()===mac);
					out.appendChild(metric(device&&device.hostname||mac,bytes(+rx)+' ↓  '+bytes(+tx)+' ↑'));
				});
			}
			if(id==='quality'){
				hint(t('پایش پنج‌دقیقه‌ای در حافظهٔ موقت. گزارش روزانه از شروع پایش و دورهٔ حسابداری از nlbwmon خوانده می‌شود.','Five-minute RAM samples. Daily deltas since monitoring began and nlbwmon billing totals.'));
				row(action(t('تست خط','Ping'),'ping',ping),action(t('دانلود و آپلود','Speed'),'speed',null,t('۱۰ مگابایت دریافت و ۲ مگابایت دادهٔ آزمایشی به Cloudflare ارسال شود؟','Download 10 MB and upload 2 MB of synthetic data to Cloudflare?')));
				row(action(t('عیب‌یابی مسیر','Path check'),'diagnose',null,t('دروازه، 1.1.1.1، DNS و Cloudflare بررسی شوند؟','Check gateway, ICMP, DNS and Cloudflare?')),action(t('پایداری ماه','30 days'),'stability',v=>{
					if(!v)return empty();
					var [n,ok,events]=v.split(' ').map(Number);
					out.appendChild(tiles([metric(t('پاسخ','Replies'),(ok/n*100).toFixed(1)+'%'),metric(t('نمونه','Samples'),String(n)),metric(t('دورهٔ بی‌پاسخ','Outages'),String(events))]));
				}));
				row(action(t('۲۴ ساعت','24 hours'),'history',history),action(t('امروز','Today'),'daily',usage),action(t('دورهٔ مصرف','Billing period'),'month',usage));
			}
			if(id==='gaming'){
				hint(t('تشخیص تقریبی مسیر IPv4، مستقل از NAT Type کنسول. آزمون بار حدود ۱۰ مگابایت مصرف دارد.','IPv4 topology estimate, not console NAT type. Load test uses 10 MB.'));
				row(action('NAT','nat',null,t('آدرس خروجی از ipify بررسی شود؟','Check exit address with ipify?')),action('UPnP','upnp'),
					action('Bufferbloat','buffer',function(text){
						var v=text.split(' ').map(Number),delta=Math.round(v[3]-v[0]);
						if(v[0]<0||v[3]<0||v[6]>20)return out.textContent=t('نمونهٔ کافی زیر بار ثبت نشد','Insufficient samples under load');
						var grade=delta<=5?'A+':delta<=30?'A':delta<=60?'B':delta<=200?'C':delta<=400?'D':'F';
						out.appendChild(tiles([metric(t('پایه','Idle'),v[0]+' ms'),metric(t('زیر بار','Loaded'),v[3]+' ms'),metric(t('تخمینی','Estimate'),grade)]));
					},t('تست دانلود از Cloudflare شروع شود؟','Run Cloudflare download?')));
				hint(t('ابتدا اولویت را از زبانه شبکه فعال کن. فقط دستگاه اصلی پس از راه‌اندازی دوباره بازیابی می‌شود.','Start priority in Network first. Only the main device is restored at boot.'));
				var consoleDevice=field(t('دستگاه دوم','Extra client'),'','',clients.filter(c=>c.connected!==false&&c.ip).map(c=>[c.mac,c.hostname||c.ip]));
				row(btn(t('افزودن به صف بازی','Prioritize'),()=>{var c=clients.find(c=>c.mac===consoleDevice.value);if(c)send('extra',[c.mac,c.ip],null,t('دستگاه به صف فعال اضافه شود؟','Add to active queue?'));}),
					action(t('حفظ اولویت اصلی','Remember priority'),'save',null,t('اولویت اصلی بعد از ری‌استارت فعال شود؟','Reapply primary priority after reboot?')));
				row(...['start','stop'].map(x=>btn('SQM · '+x,()=>send('sqm',[x],null,t('وضعیت SQM تغییر کند؟','Change configured SQM service?')))));
			}
			if(id==='routing'){
				hint(t('در انتخاب خودکار بعدی، تأخیر فعلی، میانگین، نوسان و شکست‌های قبلی لحاظ می‌شوند. آمار تا ری‌استارت می‌ماند.','Next automatic probe scores latency, variability and recent failures until reboot.'));
				row(action(t('میانگین، نوسان و خطا','History'),'ranking',v=>{if(v)out.textContent=v;else empty();}),action(t('وضعیت چند اینترنت','Multi-WAN'),'wan'));
				row(action(t('اجرای سیاست mwan3','Start configured mwan3'),'failover',null,t('سیاست‌های فعلی mwan3 اجرا شوند؟ احتمال تغییر مسیر و قطع ارتباط وجود دارد.','Start existing mwan3 policies? Connections may drop.')));
			}
			if(id==='family'){
				hint(t('نام مشترک برای گروه‌بندی دستگاه‌ها. سهمیه برای هر دستگاه جداست. صفر یعنی بدون سقف.','Use a shared group name. Each device has its own quota. Zero means unlimited.'));
				var member=field(t('عضو','Member'),'','',clients.map(c=>[c.mac,c.hostname||c.mac]));
				var group=field(t('نام گروه','Group'),'text','');
				var quota=field(t('سقف دوره (GB)','Quota (GB)'),'number','0');
				row(btn(t('ثبت عضو','Assign'),()=>send('group',[member.value,quota.value,group.value],null,t('بعد از مصرف سهمیه، ترافیک عبوری دستگاه بسته می‌شود. ثبت شود؟','Block forwarding after quota is used?'))),action(t('اعضا','Members'),'people'));
				var aps=values[2];
				if(aps.length){
					var ap=field(t('نقطهٔ دسترسی','Access point'),'','',aps.map(a=>[a.section,a.ssid+' · '+a.device]));
					var ssid=field(t('نام وای‌فای','SSID'),'text',aps[0].ssid);
					ap.onchange=()=>{ssid.value=aps[ap.selectedIndex].ssid;key.value='';};
					var key=field(t('رمز جدید یا رمز QR','New password or QR password'),'password');
					row(btn(t('تغییر وای‌فای','Change Wi-Fi'),()=>{
						if(send('wifi',[ap.value,ssid.value,key.value],null,t('وای‌فای مجدد راه‌اندازی می‌شود. با کابل وصل باش. ادامه؟','Wi-Fi will reload. Use Ethernet. Continue?')))key.value='';
					}),btn('QR',()=>{
						var esc=s=>s.replace(/([\\;,":])/g,'\\$1');
						if(!ssid.value||!key.value)return empty();
						out.replaceChildren(qr.svg('WIFI:T:WPA;S:'+esc(ssid.value)+';P:'+esc(key.value)+';;',190));
						key.value='';
					}));
					hint(t('زمان محلی روتر، دقت حدود پنج دقیقه. برای حفظ دسترسی با کابل متصل باش.','Router time, roughly five-minute accuracy. Keep Ethernet access.'));
					var from=field(t('خاموشی','Off'),'time','23:00'),to=field(t('روشن شدن','On'),'time','07:00');
					row(btn(t('برنامهٔ شبانه','Night timer'),()=>send('night',[aps[ap.selectedIndex].device,from.value,to.value],null,t('کل این رادیو زمان‌بندی شود؟','Schedule this entire radio?'))),btn(t('لغو برنامه','Cancel timer'),()=>send('night',['off'])));
				}
				var hours=field(t('انقضای مهمان (ساعت، صفر برای لغو)','Guest hours, 0 to cancel'),'number','4');
				row(btn(t('تنظیم انقضا','Set expiry'),()=>send('guestTimer',[hours.value],null,t('شبکه مهمان بعد از پایان زمان حذف شود؟','Delete guest network on expiry?'))));
			}
			if(id==='modem'){
				hint(t('شناسهٔ ModemManager را از عیب‌یابی بردار. پیامک فقط با درخواست خودت نمایش داده می‌شود.','Use the ModemManager ID from Diagnostics. SMS contents are displayed on demand.'));
				var mid=field('ModemManager ID','number','0');
				row(btn(t('سیگنال','Signal'),()=>send('signal',[mid.value])),btn(t('تاریخچه','History'),()=>send('signals',[mid.value])),btn(t('شناسهٔ پیام‌ها','Inbox IDs'),()=>send('inbox',[mid.value])));
				var sms=field('SMS ID','number');
				row(btn(t('خواندن پیام','Read SMS'),()=>send('sms',[mid.value,sms.value],null,t('متن پیام روی این صفحه نمایش داده شود؟','Show SMS content on screen?'))),btn(t('پاک کردن نمایش','Clear display'),()=>out.replaceChildren()));
				var port=field('Quectel AT','text','ttyUSB2');
				row(btn(t('مقایسه سلول‌های مجاور','Compare cells'),()=>send('neighbors',[port.value])));
				hint(t('مرتب‌شده بر اساس RSRP، بدون تغییر اتصال. فقط برای پورت آزاد USB.','Ordered by RSRP without switching. Use only a free USB AT port.'));
			}
			if(id==='safety'){
				hint(t('با فعال‌سازی، پیش از به‌روزرسانی داخلی تنظیمات زیرگذر روی روتر ذخیره می‌شوند. نسخهٔ قبلی بکاپ جایگزین می‌شود.','Back up Zirgozar settings before in-app updates. Only the latest snapshot is retained.'));
				row(action(t('بررسی سازگاری','Check router'),'report',v=>{
					var file=URL.createObjectURL(new Blob([v],{type:'text/plain'}));
					out.append(node('pre',v),E('a',{href:file,download:'EasyWRT-report.txt'},t('دانلود گزارش','Download report')));
					setTimeout(()=>URL.revokeObjectURL(file),120000);
				}),action(t('بکاپ','Backup'),'backup',null,t('بکاپ محلی جایگزین شود؟','Replace the local snapshot?')),
					action(t('بازیابی','Restore'),'restore',null,t('تنظیمات فعلی بازنویسی و سرویس مجدداً راه‌اندازی شود؟','Replace current settings and restart the service?')));
			}
			if(id==='home'){
				var prefs=['Connection','Checks','Usage','Daily','Devices','Core'],labels=t(['اتصال','بررسی اتصال','مصرف','نمودار','دستگاه‌ها','هسته'],prefs);
				var order;
				try{order=JSON.parse(localStorage.easyCards);}catch(e){}
				if(!Array.isArray(order))order=[0,1,2,3,4,5];
				var holder=E('div',{style:'display:grid;gap:6px'});
				function renderOrder(){
					holder.replaceChildren();
					order.concat(prefs.map((_,i)=>i).filter(i=>!order.includes(i))).forEach(i=>{
						var check=E('input',{type:'checkbox','aria-label':labels[i]});
						check.checked=order.includes(i);
						check.onchange=()=>{if(check.checked)order.push(i);else if(order.length>1)order=order.filter(x=>x!==i);renderOrder();};
						holder.appendChild(E('div',{'class':'mk-row',style:'justify-content:space-between'},[
							E('label',{},[check,' '+labels[i]]),btn('↑',()=>{var n=order.indexOf(i);if(n>0){order.splice(n,1);order.splice(n-1,0,i);renderOrder();}})
						]));
					});
					localStorage.easyCards=JSON.stringify(order);
				}
				if(enabled[id])renderOrder();body.appendChild(holder);
				row(btn(t('حالت ساده','Simple'),()=>{order=[0,2,4];renderOrder();}),btn(t('همه کارت‌ها','All cards'),()=>{order=[0,1,2,3,4,5];renderOrder();}));
				row(btn(t('سرعت زنده','Live speed'),()=>{
					if(out.dataset.live){delete out.dataset.live;out.textContent='';return;}
					out.dataset.live='1';var before,stamp;
					async function update(){
						if(!out.isConnected||!out.dataset.live)return;
						try{
							var result=await call(id,'rates','','','');
							if(!result.text)throw Error();
							var now=performance.now(),next=result.text.split(' ').map(Number);
							if(before)out.replaceChildren(tiles(next.map((v,i)=>metric(i?'↑':'↓',(Math.max(0,v-before[i])*0.008/(now-stamp)).toFixed(2)+' Mbps'))));
							else out.textContent='…';
							stamp=now;before=next;
							setTimeout(update,2500);
						}catch(e){delete out.dataset.live;out.textContent='WAN unavailable';}
					}
					update();
				}),btn(t('نقشهٔ شبکه','Map'),()=>{delete out.dataset.live;out.textContent='Router\n'+clients.filter(c=>c.connected!==false).map(c=>' └ '+(c.wireless?'Wi-Fi':'LAN')+' · '+(c.hostname||c.mac)+' · '+c.ip).join('\n');}));
			}

			if(!enabled[id])body.replaceChildren(node('small',t('این ماژول خاموش است.','This module is off.')));
			box.appendChild(body);box.appendChild(out);
			return box;
		}
		root.appendChild(node('h2',t('ماژول‌های EasyWRT','EasyWRT modules')));
		Object.keys(names).filter(k=>k in enabled).forEach(k=>grid.appendChild(panel(k)));
		root.appendChild(grid);
		return root;
	},
	handleSave:null,handleSaveApply:null,handleReset:null
});
