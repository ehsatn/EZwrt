// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
'require zirgozar.clients as clientUI';
'require zirgozar.i18n as i18n';
'require zirgozar.qr as qr';
'require rpc';
'require zirgozar.ui as frame';
var list=rpc.declare({object:'luci.zirgozar_clients',method:'moduleList',expect:{'':{}}});
var call=rpc.declare({object:'luci.zirgozar_clients',method:'moduleRun',params:['module','op','a','b','c'],expect:{'':{}},nobatch:true});
var devices=rpc.declare({object:'luci.zirgozar_clients',method:'getClients',expect:{clients:[]}});
return clientUI.view('center',{
	load:function(){return Promise.all([list(),devices(),rpc.declare({object:'luci.zirgozar_clients',method:'getWifiInterfaces',expect:{interfaces:[]}})()]);},
	render:function(values){
		var enabled=values[0], clients=values[1];
		function t(f,e){return i18n.get()==='fa'?f:e;}
		var root=E('div',{'class':'ez-center'});
		var grid=E('div',{'class':'ec-content'});
		var rail=E('div',{'class':'ec-rail',role:'group','aria-label':t('انتخاب ماژول','Choose module')});
		var count=node('span','');
		var icons={quality:'pulse',gaming:'game',routing:'layers',family:'users',modem:'sim',safety:'shield',home:'grid'};
		var labels={quality:t('کیفیت اینترنت','Quality'),gaming:t('بازی','Gaming'),routing:t('مسیریابی','Routing'),family:t('خانواده','Family'),modem:t('مودم','Modem'),safety:t('نگهداری','Maintenance'),home:t('داشبورد','Dashboard')};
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
		function chartFor(data){
			var chart=E('div',{'class':'ec-graph',dir:'ltr'});
			var canvas=E('canvas',{role:'img','aria-label':t('تغییرات پینگ در ۲۴ ساعت اخیر','Latency in the past 24 hours')});
			var detail=E('output',{dir:'ltr'});
			var time=i=>new Date(data[i][0]*1000).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
			var valid=data.filter(r=>r[1]>=0);
			var top=Math.max(20,Math.ceil(Math.max(0,...valid.map(r=>r[1]))/20)*20);
			var draw=function(index){
				var w=canvas.clientWidth,h=canvas.clientHeight;
				if(!w||!h)return;
				var ratio=Math.min(3,window.devicePixelRatio||1);
				canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
				var ctx=canvas.getContext('2d');
				ctx.scale(ratio,ratio);
				var style=getComputedStyle(chart),accent=style.color;
				ctx.font='11px Arial';ctx.textAlign='right';
				var x=i=>36+(w-49)*i/Math.max(1,data.length-1);
				var y=v=>9+(h-35)*(1-v/top);
				for(var n=0;n<5;n++){
					var v=n*top/4;
					ctx.fillStyle=style.getPropertyValue('--muted');ctx.fillText(String(v),25,y(v)+3);
					ctx.strokeStyle=style.getPropertyValue('--line');ctx.lineWidth=1;
					ctx.beginPath();ctx.moveTo(36,y(v));ctx.lineTo(w-10,y(v));ctx.stroke();
				}
				var gradient=ctx.createLinearGradient(0,0,0,h);
				gradient.addColorStop(0,'rgba(49,120,255,.28)');gradient.addColorStop(1,'rgba(49,120,255,.01)');
				ctx.lineWidth=2.3;ctx.lineJoin='round';ctx.strokeStyle=accent;
				var start=0;
				data.forEach(function(r,i){
					if(r[1]<0){start=i+1;return;}
					if(i===start){ctx.beginPath();ctx.moveTo(x(i),y(r[1]));}
					else ctx.lineTo(x(i),y(r[1]));
					if(!data[i+1]||data[i+1][1]<0){
						ctx.stroke();ctx.lineTo(x(i),y(0));ctx.lineTo(x(start),y(0));ctx.closePath();
						ctx.fillStyle=gradient;ctx.fill();
					}
				});
				var ticks=Math.min(data.length,w>400?6:3);
				for(var j=0;j<ticks;j++){
					var i=Math.round((data.length-1)*j/Math.max(1,ticks-1));
					ctx.textAlign=j===0?'left':j===ticks-1?'right':'center';
					ctx.fillStyle=style.getPropertyValue('--muted');ctx.fillText(time(i),x(i),h-4);
				}
				var selected=data[index];
				detail.textContent=time(index)+'  ·  '+(selected[1]<0?'—':selected[1]+' ms')+'  ·  '+selected[3]+'% '+t('اتلاف','loss');
				if(selected[1]>=0){
					ctx.fillStyle=accent;ctx.beginPath();ctx.arc(x(index),y(selected[1]),4.5,0,2*Math.PI);
					ctx.strokeStyle=style.getPropertyValue('--panel');ctx.fill();ctx.stroke();
				}
			};
			chart.append(canvas,detail);
			var last=data.length-1;
			canvas.onpointermove=e=>draw(Math.max(0,Math.min(last,Math.round((e.offsetX-36)*last/Math.max(1,canvas.clientWidth-49)))));
			canvas.onpointerleave=()=>draw(last);
			var theme=new MutationObserver(()=>draw(last));
			var observer=new ResizeObserver(()=>{
				if(!chart.isConnected){observer.disconnect();theme.disconnect();return;}
				var shell=chart.closest('.mk');
				if(shell)theme.observe(shell,{attributes:true,attributeFilter:['class']});
				draw(last);
			});
			observer.observe(canvas);
			return chart;
		}
		function panel(id){
			var box=E('section',{'class':'ec-panel','data-module':id});
			var out=E('div',{role:'status',style:'overflow-wrap:anywhere;white-space:pre-wrap;max-height:370px;overflow:auto'});
			var body=E('div',{'class':'ec-body'});
			var group=body;
			function section(label,icon){
				group=E('div',{'class':'ec-section'},[E('h4',{},[frame.icon(icon),label])]);
				body.appendChild(group);
			}
			out.className='ec-result';
			function btn(label,fn,primary,ariaLabel){
				return E('button',{type:'button','aria-label':ariaLabel || null,'class':'ec-btn'+(primary?' ec-primary':''),click:fn,style:'margin:0'},label);
			}
			function row(...items){group.appendChild(E('div',{'class':'ec-actions'},items));}
			function hint(v){group.appendChild(node('small',v));}
			function field(label,type,value,opts){
				var attr={style:'min-width:0;width:100%;margin:0',dir:'auto','aria-label':label};
				var input=opts?E('select',attr,opts.map(x=>E('option',{value:x[0]},x[1]))):E('input',Object.assign(attr,{type:type,value:value||'',autocomplete:'off'}));
				group.appendChild(E('label',{style:'display:grid;gap:5px'},[label,input]));
				return input;
			}
			function send(op,args,paint,warning){
				if(box.getAttribute('aria-busy')==='true'||(warning&&!window.confirm(warning)))return;
				box.setAttribute('aria-busy','true');
				out.textContent=t('در حال بررسی…','Working…');
				delete out.dataset.live;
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
			var toggle=btn(enabled[id]?t('فعال','On'):t('خاموش','Off'),function(){
				send(enabled[id]?'disable':'enable',[],function(){enabled[id]=!enabled[id];if(id==='home'&&!enabled[id])localStorage.removeItem('easyCards');selectModule(id);},
					!enabled[id] && id==='quality'?t('هر پنج دقیقه چند پینگ به 1.1.1.1 ارسال شود؟','Ping 1.1.1.1 every five minutes?'):null);
			},!enabled[id]);
			toggle.className='ec-toggle';
			toggle.setAttribute('role','switch');
			toggle.setAttribute('aria-checked',String(!!enabled[id]));
			toggle.setAttribute('aria-label',names[id]);
			box.appendChild(E('div',{'class':'ec-top'},[E('h3',{},[frame.icon(icons[id]),names[id]]),toggle]));
			function ping(text){
				var [ms,jitter,loss]=text.split(' ').map(Number);
				var score=Math.max(0,Math.round(100-loss-0.15*Math.max(0,ms-30)-Math.max(0,jitter)));
				out.appendChild(tiles([metric(t('پینگ','Ping'),ms<0?'—':ms+' ms'),metric(t('نوسان','Jitter'),jitter<0?'—':jitter+' ms'),metric(t('اتلاف','Loss'),loss+'%'),metric(t('امتیاز تقریبی','Estimate'),ms<0?'—':score+'/100')]));
			}
			var overview=E('div',{'class':'ec-overview'});
			function history(text){
				var data=text.trim().split('\n').map(l=>l.split(' ').map(Number)).filter(r=>r.length===4 && r[0]*1000>Date.now()-86400000);
				if(!data.length){overview.textContent=t('پایش هر پنج دقیقه انجام می‌شود. در انتظار اولین نمونه…','Waiting for the first five-minute sample…');return;}
				var good=data.filter(r=>r[1]>=0),jitter=good.filter(r=>r[2]>=0);
				var mean=(arr,i)=>arr.length?(arr.reduce((sum,r)=>sum+r[i],0)/arr.length).toFixed(1):'—';
				overview.replaceChildren(tiles([
					metric(t('میانگین پینگ','Avg. latency'),mean(good,1)+' ms'),
					metric(t('نوسان','Jitter'),mean(jitter,2)+' ms'),
					metric(t('اتلاف بسته','Packet loss'),mean(data,3)+'%')
				]),chartFor(data));
			}
			function usage(text){
				if(!text)return empty();
				text.split('\n').forEach(l=>{
					var [mac,rx,tx]=l.split(' '),device=clients.find(c=>c.mac.toUpperCase()===mac);
					out.appendChild(metric(device&&device.hostname||mac,bytes(+rx)+' ↓  '+bytes(+tx)+' ↑'));
				});
			}
			if(id==='quality'){
				section(t('آزمون و مصرف','Connection tests'),'speed');
				hint(t('پینگ هر پنج دقیقه ثبت می‌شود. مصرف امروز از شروع پایش و مصرف دوره از nlbwmon محاسبه می‌شود.','Five-minute RAM samples. Daily deltas since monitoring began and nlbwmon billing totals.'));
				row(action(t('تست خط','Ping'),'ping',ping),action(t('دانلود و آپلود','Speed'),'speed',null,t('۱۰ مگابایت دریافت و ۲ مگابایت دادهٔ آزمایشی به Cloudflare ارسال شود؟','Download 10 MB and upload 2 MB of synthetic data to Cloudflare?')));
				row(action(t('عیب‌یابی مسیر','Path check'),'diagnose',null,t('دروازه، 1.1.1.1، DNS و Cloudflare بررسی شوند؟','Check gateway, ICMP, DNS and Cloudflare?')),action(t('پایداری ماه','30 days'),'stability',v=>{
					if(!v)return empty();
					var [n,ok,events]=v.split(' ').map(Number);
					out.appendChild(tiles([metric(t('پاسخ','Replies'),(ok/n*100).toFixed(1)+'%'),metric(t('نمونه','Samples'),String(n)),metric(t('دورهٔ بی‌پاسخ','Outages'),String(events))]));
				}));
				row(action(t('مصرف امروز','Today'),'daily',usage),action(t('مصرف دوره','Billing period'),'month',usage));
				var graphBox=E('div',{'class':'ec-section ec-trend'},[
					E('h4',{},[frame.icon('chart'),t('پینگ در ۲۴ ساعت اخیر','Latency over 24 hours'),action(t('تازه‌سازی','Refresh'),'history',history)]),overview
				]);
				body.prepend(graphBox);
				if(enabled[id])call(id,'history','','','').then(r=>history(r.text||'')).catch(()=>{overview.textContent=t('داده در دسترس نیست','Unavailable');});
			}
			if(id==='gaming'){
				section(t('کیفیت بازی','Game diagnostics'),'pulse');
				hint(t('تشخیص تقریبی مسیر IPv4، مستقل از NAT Type کنسول. آزمون بار حدود ۱۰ مگابایت مصرف دارد.','IPv4 topology estimate, not console NAT type. Load test uses 10 MB.'));
				row(action('NAT','nat',null,t('آدرس خروجی از ipify بررسی شود؟','Check exit address with ipify?')),action('UPnP','upnp'),
					action('Bufferbloat','buffer',function(text){
						var v=text.split(' ').map(Number),delta=Math.round(v[3]-v[0]);
						if(v[0]<0||v[3]<0||v[6]>20)return out.textContent=t('نمونهٔ کافی زیر بار ثبت نشد','Insufficient samples under load');
						var grade=delta<=5?'A+':delta<=30?'A':delta<=60?'B':delta<=200?'C':delta<=400?'D':'F';
						out.appendChild(tiles([metric(t('پایه','Idle'),v[0]+' ms'),metric(t('زیر بار','Loaded'),v[3]+' ms'),metric(t('تخمینی','Estimate'),grade)]));
					},t('تست دانلود از Cloudflare شروع شود؟','Run Cloudflare download?')));
				section(t('اولویت دستگاه','Device priority'),'sliders');
				hint(t('ابتدا اولویت را از زبانه شبکه فعال کن. فقط دستگاه اصلی پس از راه‌اندازی دوباره بازیابی می‌شود.','Start priority in Network first. Only the main device is restored at boot.'));
				var consoleDevice=field(t('دستگاه دوم','Extra client'),'','',clients.filter(c=>c.connected!==false&&c.ip).map(c=>[c.mac,c.hostname||c.ip]));
				row(btn(t('افزودن به صف بازی','Prioritize'),()=>{var c=clients.find(c=>c.mac===consoleDevice.value);if(c)send('extra',[c.mac,c.ip],null,t('دستگاه به صف فعال اضافه شود؟','Add to active queue?'));}),
					action(t('حفظ اولویت اصلی','Remember priority'),'save',null,t('اولویت اصلی بعد از ری‌استارت فعال شود؟','Reapply primary priority after reboot?')));
				row(...['start','stop'].map(x=>btn(x==='start'?t('شروع SQM','Start SQM'):t('توقف SQM','Stop SQM'),()=>send('sqm',[x],null,t('وضعیت SQM تغییر کند؟','Change configured SQM service?')))));
			}
			if(id==='routing'){
				section(t('رتبه‌بندی سرورها','Ranking'),'layers');
				hint(t('در انتخاب خودکار بعدی، تأخیر فعلی، میانگین، نوسان و شکست‌های قبلی لحاظ می‌شوند. آمار تا ری‌استارت می‌ماند.','Next automatic probe scores latency, variability and recent failures until reboot.'));
				row(action(t('میانگین، نوسان و خطا','History'),'ranking',v=>{if(v)out.textContent=v;else empty();}));
				section(t('چند اینترنت','Multi-WAN'),'globe');
				row(action(t('وضعیت چند اینترنت','Multi-WAN'),'wan'),action(t('اجرای سیاست mwan3','Start configured mwan3'),'failover',null,t('سیاست‌های فعلی mwan3 اجرا شوند؟ احتمال تغییر مسیر و قطع ارتباط وجود دارد.','Start existing mwan3 policies? Connections may drop.')));
			}
			if(id==='family'){
				section(t('اعضا و سهمیه','Members & quota'),'users');
				hint(t('نام مشترک برای گروه‌بندی دستگاه‌ها. سهمیه برای هر دستگاه جداست. صفر یعنی بدون سقف.','Use a shared group name. Each device has its own quota. Zero means unlimited.'));
				row(action(t('دستگاه‌های جدید و هشدار مصرف','New devices and quota alerts'),'events',v=>{out.textContent=v||t('هشدار جدیدی نیست','No new alerts');}));
				var member=field(t('عضو','Member'),'','',clients.map(c=>[c.mac,c.hostname||c.mac]));
				var group=field(t('نام گروه','Group'),'text','');
				var quota=field(t('سقف دوره (GB)','Quota (GB)'),'number','0');
				row(btn(t('ثبت عضو','Assign'),()=>send('group',[member.value,quota.value,group.value],null,t('بعد از مصرف سهمیه، ترافیک عبوری دستگاه بسته می‌شود. ثبت شود؟','Block forwarding after quota is used?'))),action(t('اعضا','Members'),'people'));
				var aps=values[2];
				if(aps.length){
					section(t('شبکهٔ بی‌سیم','Wireless'),'wifi');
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
					section(t('زمان‌بندی','Schedule'),'calendar');
					hint(t('زمان محلی روتر، دقت حدود پنج دقیقه. برای حفظ دسترسی با کابل متصل باش.','Router time, roughly five-minute accuracy. Keep Ethernet access.'));
					var from=field(t('خاموشی','Off'),'time','23:00'),to=field(t('روشن شدن','On'),'time','07:00');
					row(btn(t('برنامهٔ شبانه','Night timer'),()=>send('night',[aps[ap.selectedIndex].device,from.value,to.value],null,t('کل این رادیو زمان‌بندی شود؟','Schedule this entire radio?'))),btn(t('لغو برنامه','Cancel timer'),()=>send('night',['off'])));
				}
				var hours=field(t('انقضای مهمان (ساعت، صفر برای لغو)','Guest hours, 0 to cancel'),'number','4');
				row(btn(t('تنظیم انقضا','Set expiry'),()=>send('guestTimer',[hours.value],null,t('شبکه مهمان بعد از پایان زمان حذف شود؟','Delete guest network on expiry?'))));
			}
			if(id==='modem'){
				section(t('مودم و پیام‌ها','Modem & SMS'),'server');
				hint(t('شناسهٔ ModemManager را از عیب‌یابی بردار. پیامک فقط با درخواست خودت نمایش داده می‌شود.','Use the ModemManager ID from Diagnostics. SMS contents are displayed on demand.'));
				var mid=field('ModemManager ID','number','0');
				row(btn(t('سیگنال','Signal'),()=>send('signal',[mid.value])),btn(t('تاریخچه','History'),()=>send('signals',[mid.value])),btn(t('شناسهٔ پیام‌ها','Inbox IDs'),()=>send('inbox',[mid.value])));
				var sms=field('SMS ID','number');
				row(btn(t('خواندن پیام','Read SMS'),()=>send('sms',[mid.value,sms.value],null,t('متن پیام روی این صفحه نمایش داده شود؟','Show SMS content on screen?'))),btn(t('پاک کردن نمایش','Clear display'),()=>out.replaceChildren()));
				section(t('دکل‌های اطراف','Nearby cells'),'signal');
				var port=field('Quectel AT','text','ttyUSB2');
				row(btn(t('مقایسه سلول‌های مجاور','Compare cells'),()=>send('neighbors',[port.value])));
				hint(t('مرتب‌شده بر اساس RSRP، بدون تغییر اتصال. فقط برای پورت آزاد USB.','Ordered by RSRP without switching. Use only a free USB AT port.'));
			}
			if(id==='safety'){
				section(t('بکاپ تنظیمات','Settings backup'),'shield');
				hint(t('با فعال‌سازی، پیش از به‌روزرسانی داخلی تنظیمات زیرگذر روی روتر ذخیره می‌شوند. نسخهٔ قبلی بکاپ جایگزین می‌شود.','Back up Zirgozar settings before in-app updates. Only the latest snapshot is retained.'));
				row(action(t('بررسی سازگاری','Check router'),'report',v=>{
					var file=URL.createObjectURL(new Blob([v],{type:'text/plain'}));
					out.append(node('pre',v),E('a',{href:file,download:'EasyWRT-report.txt'},t('دانلود گزارش','Download report')));
					setTimeout(()=>URL.revokeObjectURL(file),120000);
				}),action(t('بکاپ','Backup'),'backup',null,t('بکاپ محلی جایگزین شود؟','Replace the local snapshot?')),
					action(t('بازیابی','Restore'),'restore',null,t('تنظیمات فعلی بازنویسی و سرویس مجدداً راه‌اندازی شود؟','Replace current settings and restart the service?')));
			}
			if(id==='home'){
				section(t('ترتیب کارت‌ها','Card order'),'grid');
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
							E('label',{},[check,' '+labels[i]]),btn(frame.icon('up'),()=>{var n=order.indexOf(i);if(n>0){order.splice(n,1);order.splice(n-1,0,i);renderOrder();}},false,t('انتقال به بالا','Move up')+' '+labels[i])
						]));
					});
					localStorage.easyCards=JSON.stringify(order);
				}
				if(enabled[id])renderOrder();group.appendChild(holder);
				row(btn(t('حالت ساده','Simple'),()=>{order=[0,2,4];renderOrder();}),btn(t('همه کارت‌ها','All cards'),()=>{order=[0,1,2,3,4,5];renderOrder();}));
				section(t('شبکهٔ محلی','Local network'),'router');
				row(btn(t('سرعت زنده','Live speed'),()=>{
					if(out.dataset.live){delete out.dataset.live;out.textContent='';return;}
					out.dataset.live='1';var before,stamp;
					async function update(){
						if(!out.isConnected||!out.dataset.live)return;
						try{
							var result=await call(id,'rates','','','');
							if(!out.isConnected||!out.dataset.live)return;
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

			if(!enabled[id])body.replaceChildren(node('small',t('برای دسترسی به ابزارهای این بخش، ماژول را روشن کن.','Enable this module to access its tools.')));
			box.appendChild(body);box.appendChild(out);
			return box;
		}
		var keys=Object.keys(names).filter(k=>k in enabled);
		var controls={};
		function selectModule(id){
			if(!keys.includes(id))return;
			if(grid.querySelector('[aria-busy=true]') && controls[id].getAttribute('aria-pressed')!=='true')return;
			keys.forEach(function(k){
				controls[k].setAttribute('aria-pressed',String(k===id));
				controls[k].dataset.enabled=String(!!enabled[k]);
			});
			count.textContent=keys.filter(k=>enabled[k]).length+' '+t('از','of')+' '+keys.length+' '+t('فعال','active');
			grid.replaceChildren(panel(id));
			try{sessionStorage.setItem('ec-tab',id);}catch(e){}
		}
		keys.forEach(function(k){
			controls[k]=E('button',{type:'button',click:()=>{if(controls[k].getAttribute('aria-pressed')!=='true')selectModule(k);}},[frame.icon(icons[k]),node('span',labels[k])]);
			rail.appendChild(controls[k]);
		});
		root.appendChild(E('link',{rel:'stylesheet',href:L.resource('zirgozar/center.css')+'?v=2'}));
		root.appendChild(E('div',{'class':'ec-title'},[node('h2',t('مرکز ماژول‌ها','Module center')),count]));
		root.appendChild(rail);
		root.appendChild(grid);
		var initial;
		try{initial=sessionStorage.getItem('ec-tab');}catch(e){}
		selectModule(keys.includes(initial)?initial:keys[0]);
		return root;
	},
	handleSave:null,handleSaveApply:null,handleReset:null
});
