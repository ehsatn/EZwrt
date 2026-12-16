// Concept controls only. Never send these values to LuCI or the modem.
export function lab(E,ui,clients,lang){
    const t=(fa,en)=>lang==='fa'?fa:en;
    function select(options){
        return E('select',{},options.map(label=>E('option',{},label)));
    }
    const auto=t('خودکار','Automatic'), off=t('خاموش','Off');
    const device=select([off,...clients.filter(c=>c.connected).map(c=>c.hostname)]);
    const profile=select([t('بازی آنلاین','Gaming'),t('تماس ویدیویی','Video calls')]);
    const cell=select([auto,'PCI 132 · B3 · −87 dBm','PCI 419 · B7 · −96 dBm','PCI 207 · B20 · −101 dBm']);
    const band=select([auto,'B3','B7','B20']);
    const name=E('input',{value:'EasyWRT Guest',maxlength:32,required:true,dir:'auto'});
    const duration=select([off,t('یک ساعت','1 hour'),t('چهار ساعت','4 hours'),t('یک روز','1 day')]);
    function panel(id,title,icon,fields,summary){
        const values=JSON.parse(sessionStorage.getItem('lab-'+id)||'null');
        const output=E('output',{'aria-live':'polite'});
        const labels=fields.map(([label,field],i)=>{
            if(values) field.value=values[i];
            return E('label',{},[label,field]);
        });
        output.textContent=summary();
        const form=E('form',{submit:e=>{
            e.preventDefault();
            sessionStorage.setItem('lab-'+id,JSON.stringify(fields.map(([,field])=>field.value)));
            output.textContent=t('ذخیره شد · ','Saved · ')+summary();
        }},[...labels,E('button',{type:'submit',class:'mk-btn primary'},t('ذخیره در پیش‌نمایش','Save in preview')),output]);
        return ui.card(title,icon,null,form);
    }
    const modem=panel('modem',t('مودم سیم‌کارتی','Cellular modem'),'server',[
        [t('باند','Band'),band],[t('دکل','Cell'),cell]
    ],()=>cell.value===auto?band.value:cell.value);
    band.onchange=()=>{
        for(const opt of cell.options) opt.disabled=band.value!==auto && opt.value!==auto && !opt.value.includes(' '+band.value+' ');
        if(cell.selectedOptions[0].disabled) cell.value=auto;
    };
    band.onchange();
    return [
        E('h2',{},t('شبیه‌سازی تنظیمات شبکه','Network simulation')),
        E('p',{},t('مقادیر نمونه‌اند. انتخاب‌ها فقط تا بستن این تب می‌مانند و روی روتر اعمال نمی‌شوند.','Sample data. Choices stay in this tab and never reach a router.')),
        E('div',{class:'lab'},[
            panel('priority',t('اولویت ترافیک','Traffic priority'),'pulse',[
                [t('دستگاه','Device'),device],[t('نوع استفاده','Profile'),profile]
            ],()=>device.value===off?off:device.value+' · '+profile.value),
            modem,
            panel('guest',t('شبکه مهمان','Guest network'),'users',[
                [t('نام شبکه','Network name'),name],[t('مدت دسترسی','Access duration'),duration]
            ],()=>duration.value===off?off:name.value+' · '+duration.value)
        ])
    ];
}
