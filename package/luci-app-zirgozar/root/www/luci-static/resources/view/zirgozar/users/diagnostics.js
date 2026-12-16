// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
'require zirgozar.clients as clientUI';
'require zirgozar.i18n as i18n';
'require rpc';

var read = rpc.declare({object:'luci.zirgozar_clients',method:'getStatus',expect:{'':{}}});
var modem = rpc.declare({object:'luci.zirgozar_clients',method:'modemStatus',expect:{'':{}}});
var speed = rpc.declare({object:'luci.zirgozar_clients',method:'speedTest',expect:{'':{}}});
var check = rpc.declare({object:'luci.zirgozar',method:'check',params:['url'],expect:{'':{}}});

return clientUI.view('diagnostics', {
	load: function() { return read().catch(function(){ return {}; }); },
	render: function(initial) {
		function t(fa,en) { return i18n.get()==='fa'?fa:en; }
		var metrics=E('div',{'class':'ez-health'});
		function tile(title,value,sub) {
			return E('div',{},[E('span',{},title),E('bdi',{dir:'ltr'},value),E('small',{},sub)]);
		}
		function paint(d) {
			var used=d.mem_total_mb-d.mem_free_mb;
			metrics.replaceChildren(
				tile(t('رم مصرفی','Memory used'), d.mem_total_mb>0 && used>=0 ? Math.round(100*used/d.mem_total_mb)+'%' : '—',
					d.mem_total_mb>0 && used>=0 ? used+' / '+d.mem_total_mb+' MB' : ''),
				tile(t('دمای حسگر','Temperature'),d.temperature ? d.temperature+' °C':'—', d.sensor||''),
				tile(t('بار سیستم','System load'),d.load1||'—',t('میانگین یک دقیقه','1 minute average'))
			);
		}
		paint(initial);
		var cellular=E('div',{'class':'ez-health'});
		function modemRead() {
			return modem().then(function(d){
				function rate(v){ return v==null?'—':(Number(v)*8/1000000).toFixed(2)+' Mbps'; }
				function bars(v){ return v==null?'—':v+' / 5'; }
				cellular.replaceChildren(
					tile(t('سیگنال موبایل','Mobile signal'),bars(d.SignalIcon),d.ConnectionStatus==='901'?t('متصل','Connected'):''),
					tile(t('سیگنال 5G','5G signal'),bars(d.SignalIconNr),'NR'),
					tile(t('دانلود فعلی','Download rate'),rate(d.CurrentDownloadRate),''),
					tile(t('آپلود فعلی','Upload rate'),rate(d.CurrentUploadRate),''),
					tile(t('پیامک خوانده نشده','Unread SMS'),d.UnreadMessage==null?'—':String(d.UnreadMessage),'')
				);
				if(!Object.keys(d).length)throw Error();
				return new Date().toLocaleTimeString();
			}).catch(function(e){ cellular.replaceChildren(); throw e; });
		}
		function action(label,job) {
			var output=E('output',{role:'status'});
			var button=E('button',{type:'button','class':'mk-btn primary',click:function(){
				button.disabled=true;
				output.textContent='…';
				Promise.resolve().then(job).then(function(result){
					output.textContent=result;
				}).catch(function(){output.textContent=t('اندازه‌گیری انجام نشد','Measurement unavailable');})
					.finally(function(){button.disabled=false;});
			}},label);
			return E('div',{'class':'mk-row'},[button,output]);
		}
		return E('section',{'class':'mk-card'},[
			E('h3',{},clientUI.tr('Diagnostics')),metrics,
			action(t('تازه‌سازی','Refresh'),function(){return read().then(function(d){paint(d);return new Date().toLocaleTimeString();});}),
			E('p',{},t('تست دانلود تقریبی با دریافت ۲ مگابایت از Cloudflare از مسیر خود روتر انجام می‌شود.','Estimate download speed with a 2 MB Cloudflare request from the router.')),
			action(t('تست دانلود','Test download'),function(){return speed().then(function(d){if(!d.mbps)throw Error();return d.mbps+' Mbps';});}),
			E('p',{},t('کیفیت تونل با سه درخواست HTTPS به Cloudflare و زمان دریافت اولین بایت سنجیده می‌شود.','Three HTTPS requests measure tunnel time to first byte via Cloudflare.')),
			action(t('بررسی کیفیت تونل','Test tunnel'),function(){
				var times=[],chain=Promise.resolve();
				for(var i=0;i<3;i++) chain=chain.then(function(){
					return check('https://www.cloudflare.com/cdn-cgi/trace').then(function(d){
						if(d.ttfb_ms>0 && d.http_code>=200 && d.http_code<400)times.push(+d.ttfb_ms);
					}).catch(function(){});
				});
				return chain.then(function(){
					var summary=times.length+'/3 '+t('موفق','successful');
					if(!times.length)return summary;
					return summary+' · '+t('میانگین','Mean')+' '+Math.round(times.reduce(function(a,b){return a+b;},0)/times.length)+' ms'+
						(times.length>1?' · '+t('دامنه تغییر','Spread')+' '+(Math.max.apply(null,times)-Math.min.apply(null,times))+' ms':'');
				});
			}),
			E('hr'),E('h3',{dir:'ltr'},'Huawei H155-381'),
			E('p',{},t('خواندن وضعیت عمومی مودم در 192.168.8.1 بدون ذخیره رمز','Read public modem counters at 192.168.8.1 without storing passwords.')),
			action(t('خواندن وضعیت مودم','Read modem status'),modemRead),cellular,
			E('a',{'class':'mk-link',href:'http://192.168.8.1/',target:'_blank',rel:'noreferrer noopener'},t('مدیریت مودم و پیامک','Open modem and SMS management'))
		]);
	},
	handleSave:null,handleSaveApply:null,handleReset:null
});
