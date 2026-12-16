// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
'require zirgozar.clients as clientUI';
'require zirgozar.i18n as i18n';
'require rpc';
'require view.zirgozar.users.modems as modemUI';

var read = rpc.declare({object:'luci.zirgozar_clients',method:'getStatus',expect:{'':{}}});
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
			E('hr'),E('h3',{},t('مودم و اتصال اینترنت','Modem and internet connection')),
			modemUI.render(t,tile)
		]);
	},
	handleSave:null,handleSaveApply:null,handleReset:null
});
