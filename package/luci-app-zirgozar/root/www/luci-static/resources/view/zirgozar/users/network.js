// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
'require zirgozar.clients as clientUI';
'require zirgozar.i18n as i18n';
'require rpc';

function method(name,params,expect) {
	return rpc.declare({object:'luci.zirgozar_clients',method:name,params:params,expect:expect||{'':{}},nobatch:true});
}
var features=method('networkFeatures',[]);
var clients=method('getClients',[],{clients:[]});
var priority=method('gamePriority',['action','mac','ip','up','down']);
var guest=method('guestNetwork',['action','radio','ssid','key']);
var tower=method('cellLock',['action','port','freq','pci']);
return clientUI.view('network',{
	load:function(){return Promise.all([features(),clients()]);},
	render:function(data){
		function t(fa,en){return i18n.get()==='fa'?fa:en;}
		var state=data[0], online=data[1].filter(function(c){return c.connected!==false && c.mac && c.ip;});
		var main=E('div',{'class':'zgz-client-subpage'});
		var output=E('output',{role:'status',style:'display:block;overflow-wrap:anywhere;padding-block:10px'});
		var cards=E('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:16px;align-items:start'});
		function input(type,value,attrs){
			return E('input',Object.assign({type:type,dir:'ltr',value:value,required:true,style:'width:100%;min-width:0'},attrs||{}));
		}
		function select(values){
			return E('select',{dir:'ltr',style:'width:100%;min-width:0'},values.map(function(v){return E('option',{},v);}));
		}
		function field(label,control){
			return E('label',{style:'display:grid;gap:6px;min-width:0'},[label,control]);
		}
		function button(title,fn,disabled){
			var el=E('button',{type:'button','class':'mk-btn primary',click:fn},title);
			el.disabled=!!disabled;
			return el;
		}
		function panel(title,description,content){
			return E('section',{'class':'cbi-section',style:'display:grid;min-width:0;gap:14px;margin:0'},[
				E('h3',{'class':'zgz-client-section-title'},title),E('p',{},description)
			].concat(content));
		}
		var pending=false;
		function run(job,warning,control){
			if(pending || (warning && !window.confirm(warning)))return;
			pending=true;
			output.textContent=t('در حال بررسی…','Working…');
			if(control)control.disabled=true;
			Promise.resolve().then(job).then(function(r){
				if(!r.success)throw Error(r.error||t('نتیجه تأیید نشد','Unconfirmed result'));
				if(r.cell){
					var parts=r.cell.split(',');
					output.textContent=parts[0]==='0'?t('قفل غیرفعال است','Unlocked'):
						'EARFCN '+parts[1]+(parts[0]==='2'?' · PCI '+parts[2]:'');
					return;
				}
				output.textContent=t('انجام شد','Done');
				return Promise.all([features(),clients()]).then(function(values){
					state=values[0];
					online=values[1].filter(function(c){return c.connected!==false && c.mac && c.ip;});
					draw();
				});
			}).catch(function(e){output.textContent=t('وضعیت را دوباره بررسی کن · ','Check status · ')+e.message;})
				.finally(function(){pending=false;if(control)control.disabled=false;output.scrollIntoView({block:'nearest'});});
		}
		function draw(){
			var device=select(online.map(function(c){return (c.hostname||c.mac)+' · '+c.ip;}));
			var down=input('number','',{min:256,max:1000000,placeholder:'45000'});
			var up=input('number','',{min:256,max:1000000,placeholder:'9000'});
			var gamePanel=panel(t('اولویت بازی','Gaming priority'),
				t('برای ترافیک مستقیم IPv4 تا ری‌استارت روتر. حدود ۹۰٪ سرعت پایدار را وارد کن. به tc-full و HTB و fq_codel نیاز دارد.','Direct IPv4 until router restart. Use about 90% of sustained rates. Requires tc-full, HTB and fq_codel.'),
				state.game?[
					E('bdi',{dir:'ltr'},state.game+' · '+state.rates),
					E('strong',{},state.active?t('صف‌ها فعال‌اند','Queues active'):t('صف ناقص است، ابتدا متوقف کن','Incomplete, stop first')),
					button(t('توقف اولویت','Stop priority'),function(){run(function(){return priority('off','','','','');});})
				]:[
					field(t('دستگاه آنلاین','Online device'),device),
					field(t('دانلود (Kbps)','Download (Kbps)'),down),
					field(t('آپلود (Kbps)','Upload (Kbps)'),up),
					button(t('فعال‌سازی اولویت','Enable priority'),function(e){
						if(!down.reportValidity()||!up.reportValidity())return;
						var c=online[device.selectedIndex];
						run(function(){return priority('on',c.mac,c.ip,up.value,down.value);},
							t('سقف سرعت روی کل رابط‌ها اعمال می‌شود. ادامه بدهم؟','Limit both interfaces?')+' '+c.ip+' · '+down.value+'/'+up.value+' Kbps',e.currentTarget);
					},!online.length)
				]);
			var radios=state.radios||[], radio=select(radios);
			var ssid=input('text','EasyWRT Guest',{maxlength:32,dir:'auto'});
			var pass=input('password','',{autocomplete:'new-password',minlength:12,maxlength:63});
			var guestPanel=panel(t('شبکهٔ مهمان','Guest Wi-Fi'),
				t('شبکهٔ مجزا با WPA2 و دسترسی اینترنت. تغییرات ماندگارند و ممکن است وای‌فای لحظه‌ای قطع شود.','Separate WPA2 network with internet access. Changes persist and may interrupt Wi-Fi.'),
				state.guest?[
					E('bdi',{dir:'ltr'},state.guest+' · '+state.address),
					button(t('حذف شبکهٔ مهمان','Remove guest network'),function(e){
						run(function(){return guest('off','','','');},t('شبکه مهمان و تنظیماتش حذف شود؟','Remove guest network and settings?'),e.currentTarget);
					})
				]:radios.length?[
					field(t('رادیوی وای‌فای','Wi-Fi radio'),radio),
					field(t('نام شبکه','Network name'),ssid),
					field(t('رمز ۱۲ تا ۶۳ نویسهٔ لاتین','12–63 printable ASCII characters'),pass),
					button(t('ساخت شبکهٔ مهمان','Create guest network'),function(e){
						if(!ssid.reportValidity()||!pass.reportValidity())return;
						run(function(){var request=guest('on',radio.value,ssid.value,pass.value);pass.value='';return request;},
							t('شبکهٔ مهمان ساخته و وای‌فای بازنشانی شود؟','Create guest network and reload Wi-Fi?')+' '+ssid.value,e.currentTarget);
					})
				]:[t('رادیوی فعالی پیدا نشد.','No active radio.')]);
			var ports=state.ports||[],port=select(ports);
			var freq=input('number','',{min:0,max:262143}),pci=input('number','',{min:0,max:503});
			function cell(action){
				return function(e){
					if(action==='lock' && (!freq.reportValidity()||!pci.reportValidity()))return;
					run(function(){return tower(action,port.value,freq.value,pci.value);},action==='read'?null:
						t('ممکن است اینترنت قطع شود و مودم نیاز به راه‌اندازی مجدد داشته باشد. ادامه بدهم؟','This can disconnect internet and require a modem restart. Continue?')+
						' '+port.value+(action==='lock'?' · '+freq.value+' / '+pci.value:''),e.currentTarget);
				};
			}
			var cellPanel=panel(t('قفل دکل LTE','LTE cell lock'),
				t('فقط پورت AT اختصاصی Quectel با common/lte و حالت LTE-only. قفل موقت است.','Dedicated Quectel AT port supporting common/lte in LTE-only mode. Temporary lock.'),
				ports.length?[
					field(t('پورت AT آزاد','Dedicated AT port'),port),
					button(t('خواندن قفل','Read cell lock'),cell('read')),
					field('EARFCN',freq),field('PCI',pci),
					button(t('قفل روی سلول','Lock cell'),cell('lock')),
					button(t('آزادسازی دکل','Unlock cell'),cell('unlock'))
				]:[t('پورت سازگار پیدا نشد. اتصال USB، atinout و timeout را بررسی کن. این روش برای مودم اترنت نیست.','No compatible port. Check USB, atinout and timeout. Ethernet modems require a different driver.')]);
			cards.replaceChildren(gamePanel,guestPanel,cellPanel);
		}
		draw();
		main.appendChild(E('div',{'class':'mk-row'},[E('h2',{},t('مدیریت شبکه','Network management')),
			button(t('تازه‌سازی','Refresh'),function(){run(function(){return {success:true};});})]));
		main.appendChild(output);
		main.appendChild(cards);
		return main;
	},
	handleSave:null,handleSaveApply:null,handleReset:null
});
