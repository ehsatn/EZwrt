// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
'require baseclass';
'require rpc';

var list = rpc.declare({object:'luci.zirgozar_clients',method:'listModems',expect:{'':{}}});
var change = rpc.declare({object:'luci.zirgozar_clients',method:'modemAction',params:['target','operation','value'],expect:{'':{}},nobatch:true});
var statusRead = rpc.declare({object:'luci.zirgozar_clients',method:'modemStatus',params:['target'],expect:{'':{}}});

return baseclass.extend({
	render: function(t,tile) {
		var picker=E('select',{dir:'ltr','aria-label':t('انتخاب مودم','Select modem')});
		var message=E('output',{role:'status'});
		var metrics=E('div',{'class':'ez-health'});
		var links=E('div',{'class':'mk-row'});
		var devices=[];
		function button(label,fn) {
			return E('button',{type:'button','class':'mk-btn',click:fn},label);
		}
		var scan=button(t('تشخیص دستگاه‌ها','Detect devices'),discover);
		var refresh=button(t('خواندن وضعیت مودم','Read modem status'),update);
		refresh.classList.add('primary');
		function busy(active) {
			scan.disabled=active;
			refresh.disabled=picker.disabled=active || !devices.length;
			picker.hidden=refresh.hidden=!devices.length;
		}
		function reset() {
			metrics.replaceChildren();
			links.replaceChildren();
			message.textContent='';
		}
		function discover() {
			var current=picker.value;
			reset();
			devices=[];
			picker.replaceChildren();
			busy(true);
			message.textContent=t('در حال بررسی…','Checking…');
			return list().then(function(data){
				devices=data.devices || [];
				devices.forEach(function(dev){
					picker.appendChild(E('option',{value:dev.id},dev.host?'WAN · '+dev.host:'ModemManager · '+dev.id.slice(3)));
				});
				if(devices.some(function(dev){return dev.id===current;}))picker.value=current;
				message.textContent=devices.length?'':t('دروازهٔ خصوصی یا مودم تحت مدیریت ModemManager پیدا نشد.','No private gateway or ModemManager device found.');
			}).catch(function(){message.textContent=t('تشخیص ناموفق بود','Detection failed');}).finally(function(){busy(false);});
		}
		function controls(dev,d) {
			function submit(op,value,warning) {
				if(!window.confirm('ModemManager '+dev.id.slice(3)+' · '+value+'\n'+warning))return;
				busy(true);
				links.replaceChildren();
				message.textContent='…';
				change(dev.id,op,value).then(function(r){
					if(r.error || !r.result)throw Error();
					message.textContent=r.result;
					if(op==='band')metrics.replaceChildren();
				}).catch(function(){
					message.textContent=t('نتیجه تأیید نشد. پیش از تلاش دوباره وضعیت را بخوان.','Result unconfirmed. Refresh before retrying.');
				}).finally(function(){busy(false);});
			}
			var bands=(d.supported||'').trim().split(/\s+/).filter(Boolean);
			if(bands.length){
				var band=E('select',{dir:'ltr','aria-label':t('انتخاب باند','Band')},[
					E('option',{value:'any'},t('همهٔ باندها','All bands'))
				].concat(bands.map(function(b){return E('option',{value:b},b);})));
				if(bands.includes((d.current||'').trim()))band.value=d.current.trim();
				links.appendChild(band);
				links.appendChild(button(t('تغییر باند','Change band'),function(){
					submit('band',band.value,t('ممکن است اینترنت قطع شود. تغییر باند انجام شود؟','Internet may disconnect. Change bands?'));
				}));
			}
			if(d.modem_3gpp_ussd_status==='idle'){
				var code=E('input',{dir:'ltr',placeholder:'*…#','aria-label':'USSD',maxlength:31,autocomplete:'off'});
				links.appendChild(code);
				links.appendChild(button(t('ارسال USSD','Send USSD'),function(){
					if(!/^\*[0-9][0-9*]{0,28}#$/.test(code.value)){
						message.textContent=t('کد USSD معتبر وارد کن.','Enter a valid USSD code.');
						return;
					}
					submit('ussd',code.value,t('این درخواست ممکن است هزینه داشته باشد یا سرویس اپراتور را تغییر دهد. ارسال شود؟','This can incur charges or change carrier services. Send?'));
				}));
			}
		}
		function update() {
			var dev=devices[picker.selectedIndex];
			if(!dev)return;
			reset();
			busy(true);
			message.textContent='…';
			function add(fa,en,value,unit,detail) {
				if(value!=null && value!=='')metrics.appendChild(tile(t(fa,en),String(value)+(unit||''),detail||''));
			}
			function gb(v){return v==null?null:(Number(v)/1e9).toFixed(2);}
			function rate(v){return v==null?null:(Number(v)*8/1e6).toFixed(2);}
			function link(fa,en,path){
				links.appendChild(E('a',{'class':'mk-link zgz-client-back',href:'http://'+dev.host+'/'+path,target:'_blank',rel:'noreferrer noopener'},t(fa,en)));
			}
			return statusRead(dev.id).then(function(d){
				if(!d.driver)throw Error();
				message.textContent=d.driver+' · '+new Date().toLocaleTimeString();
				if(dev.host && /^(10[.]|192[.]168[.]|172[.](1[6-9]|2[0-9]|3[01])[.])/.test(dev.host) && /^[0-9.]+$/.test(dev.host) && !dev.sample)
					link('پنل دستگاه','Device panel','');
				if(d.driver==='ModemManager'){
					controls(dev,d);
					add('مدل','Model',d.modem_generic_model,'',d.modem_generic_manufacturer);
					add('اپراتور','Operator',d.modem_3gpp_operator_name,'',d.modem_generic_access_technologies_value1);
					add('وضعیت','State',d.modem_generic_state);
					add('کیفیت سیگنال','Signal quality',d.modem_generic_signal_quality_value,'%');
					add('وضعیت USSD','USSD state',d.modem_3gpp_ussd_status);
				} else if(d.driver==='HiLink'){
					add('سیگنال موبایل','Mobile signal',d.SignalIcon,' / 5',String(d.ConnectionStatus)==='901'?t('متصل','Connected'):'');
					add('سیگنال 5G','5G signal',d.SignalIconNr,' / 5');
					add('سرعت دانلود','Download rate',rate(d.CurrentDownloadRate),' Mbps');
					add('سرعت آپلود','Upload rate',rate(d.CurrentUploadRate),' Mbps');
					add('دانلود این اتصال','Session download',gb(d.CurrentDownload),' GB');
					add('آپلود این اتصال','Session upload',gb(d.CurrentUpload),' GB');
					add('پیامک خوانده‌نشده','Unread SMS',d.UnreadMessage);
					if(!dev.sample && d.UnreadMessage!=null)link('پیامک در پنل سازگار','SMS on compatible panels','#/sms');
				} else {
					add('دریافت رابط','Interface RX',gb(d.rx_bytes),' GB');
					add('ارسال رابط','Interface TX',gb(d.tx_bytes),' GB');
					message.textContent+=' · '+t('اطلاعات سیم‌کارت در دسترس نیست.','Cellular details unavailable.');
				}
			}).catch(function(){reset();message.textContent=t('دستگاه پاسخ نداد. دوباره تشخیص بده.','Device unavailable. Detect again.');})
				.finally(function(){busy(false);});
		}
		picker.addEventListener('change',reset);
		discover();
		return E('div',{},[
			E('p',{},t('دروازهٔ اینترنت یا مودم متصل به روتر را انتخاب کن. اطلاعات قابل نمایش به دستگاه و فریم‌ور بستگی دارد.','Choose an internet gateway or attached modem. Available readings depend on the device and firmware.')),
			E('div',{'class':'mk-row'},[picker,refresh,scan]),message,metrics,links
		]);
	}
});
