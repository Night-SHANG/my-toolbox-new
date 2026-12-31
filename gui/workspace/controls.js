import {node,button,options,api} from './dom.js';
import {createGrid} from './grid.js';
import {arrange,container,flow} from './layout/arrange.js';
import {widgets} from './widgets/index.js';

function gallery(parent,spec,panel){
    const type=spec.type==='image'?'img':spec.type;
    const media=node(type,parent,'preview');
    if(type==='img') media.alt=spec.label || '预览';
    else media.controls=true;
    media.hidden=true;
    function clear(){
        media.pause?.();
        media.hidden=true;
        media.removeAttribute('src');
        media.load?.();
    }
    return {async loadMedia(value,current){
        if(!value){clear();return}
        const src=await (type==='img'?panel.readImage(value):api().read_media(panel.script.id,value));
        if(!current())return;
        media.src=src;
        media.hidden=false;
    },destroy:clear};
}

function inputs(box,spec,panel) {
    const kind=spec.type;
    const field=node('div',box,'field');
    if(kind==='radio'||kind==='checks'){
        field.classList.add('choices');
        let items=[];
        const read=()=>kind==='radio'?items.find(x=>x.checked)?.value:items.filter(x=>x.checked).map(x=>x.value);
        const write=value=>{
            const selected=new Set([].concat(value).map(String));
            for(const item of items)item.checked=selected.has(item.value);
        };
        const choices=list=>{
            const old=read();
            field.replaceChildren();
            items=list.map(option=>{
                const label=node('label',field);
                const el=node('input',label);
                el.type=kind==='radio'?'radio':'checkbox';
                el.name=panel.key+'-'+spec.name;
                el.value=option.value??option;
                label.append(option.label??el.value);
                el.onchange=()=>panel.change(spec);
                return el;
            });
            write(old);
        };
        choices(spec.choices || []);
        return {read,write,choices,valid:()=>!spec.required||items.some(x=>x.checked)};
    }

    const type=({boolean:'checkbox',switch:'checkbox',slider:'range',folder:'text',file:'text',
        files:'text',saveFile:'text',path:'text',datetime:'datetime-local'})[kind] || kind;
    let input;
    if(['choice','multiselect'].includes(kind)){
        input=node('select',field);
        input.multiple=kind==='multiselect';
        options(input,spec.choices || []);
    } else if(kind==='textarea'||kind==='code'){
        input=node('textarea',field,kind==='code'?'code':'');
        input.rows=spec.rows || 3;
    } else {
        input=node('input',field);
        input.type=type;
    }
    if(type==='checkbox'){
        input.className=kind==='switch'?'toggle':'';
        box.classList.add('flag');
        box.prepend(field);
    }
    input.setAttribute('aria-label',spec.label || spec.name);
    input.dataset.field=spec.name;
    input.autocomplete='off';
    input.placeholder=spec.placeholder || '';
    for(const attr of ['min','max','step','pattern','maxLength','readOnly']){
        if(spec[attr]!==undefined)input[attr]=spec[attr];
    }
    if(kind==='number' && spec.step==null)input.step='any';
    input.required=!!spec.required;
    const output=type==='range'?node('output',field):null;
    let files=[];
    if(kind==='files')input.readOnly=true;
    const write=value=>{
        if(type==='checkbox')input.checked=!!value;
        else if(input.multiple){
            const selected=new Set((value||[]).map(String));
            for(const opt of input.options)opt.selected=selected.has(opt.value);
        }else if(kind==='files'){
            files=Array.isArray(value)?value:[];
            input.value=files.join('  ·  ');
        }else input.value=value??'';
        if(output)output.textContent=input.value;
    };
    const read=()=>{
        if(input.multiple)return Array.from(input.selectedOptions,o=>o.value);
        if(kind==='files')return files;
        if(type==='checkbox')return input.checked;
        return input.value;
    };
    if(output)output.textContent=input.value;
    input.oninput=()=>{if(output)output.textContent=input.value;panel.refresh(spec.name)};
    input.onchange=()=>panel.change(spec);
    if(['file','folder','files','saveFile'].includes(kind)){
        button(field,'浏览...',async()=>{
            const result=await api().show_file_dialog({dialog_type:kind==='folder'?20:kind==='saveFile'?30:10,
                allow_multiple:kind==='files',...(spec.fileTypes?{file_types:spec.fileTypes}:{})});
            if(result.error)return panel.message(result.error);
            if(result.files?.length){
                const data=[].concat(result.files);
                if(kind==='files' && data.length===files.length && data.every((v,i)=>v===files[i]))return;
                if((kind==='file'||kind==='folder') && input.value===data[0])return;
                write(kind==='files'?data:data[0]);
                panel.change(spec);
            }
        });
        const save=button(field,'保存',async()=>{
            const value=read();
            save.disabled=true;
            let ok;
            try{ok=await api().save_parameter_default(panel.script.id,spec.name,value)}
            catch(e){save.disabled=false;return panel.message('保存失败: '+e.message)}
            if(ok){
                const current=window.scriptToolbox.scripts.find(script=>script.id===panel.script.id);
                if(current) (current.savedDefaults??={})[spec.name]=value;
                spec.defaultValue=value;
                save.textContent='已保存!';setTimeout(()=>{save.textContent='保存';save.disabled=false},1500);
            }
            else{save.disabled=false;panel.message('保存失败')}
        });
    }
    return {input,read,write,valid:()=>kind!=='files'||!spec.required||files.length>0,
        choices:input.tagName==='SELECT'?items=>{
        const old=read();
        options(input,items);
        if(input.multiple || Array.from(input.options).some(opt=>opt.value===old))write(old);
    }:null};
}

function* navigation(bar,items){
    for(const item of items){
        if(item.type!=='section'){yield [bar,item];continue}
        const branch=node('details',bar);
        branch.open=item.open!==false;
        node('summary',branch,'',item.label);
        yield* navigation(branch,item.items);
    }
}

function render(parent,spec,panel){
    const type=spec.type;
    const saved=panel.script.savedDefaults;
    if(saved && Object.hasOwn(saved,spec.name))spec={...spec,defaultValue:saved[spec.name]};
    if(['tabs','sidebar','steps'].includes(type)){
        const vertical=type==='sidebar';
        const group=node('div',parent,vertical?'wide side-pages':'wide');
        arrange(group,spec);
        if(spec.showWhen||spec.enableWhen||spec.disabled||spec.requiresSelection)panel.rules.push({box:group,spec});
        const bar=node('div',group,vertical?'side-nav':'subtabs');
        bar.setAttribute('role','group');
        bar.setAttribute('aria-label',spec.label || '页面导航');
        const views=[];
        const pages=[...navigation(bar,spec.items)];
        for(const [host,tab] of pages){
            const view=node('div',group,'fields');
            flow(view,tab.layout);
            const b=button(host,(type==='steps'?(views.length+1)+' · ':'')+tab.label,()=>{
                if(!view.hidden)return;
                // 在隐藏旧页前定位，表格重绘时容器高度会短暂变化。
                if(vertical && group.getBoundingClientRect().top<panel.page.getBoundingClientRect().top)
                    group.scrollIntoView({block:'start'});
                for(const [v,btn] of views){
                    v.hidden=v!==view;
                    btn.classList.toggle('chosen',v===view);
                    btn.setAttribute('aria-pressed',String(v===view));
                }
                panel.redraw();
            });
            views.push([view,b]);
            b.onkeydown=e=>{
                const keys=vertical?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
                if(!keys.includes(e.key))return;
                e.preventDefault();
                const available=views.map(v=>v[1]).filter(btn=>btn.offsetWidth);
                const next=available[(available.indexOf(b)+(e.key===keys[0]?-1:1)+available.length)%available.length];
                next.focus();next.click();
            };
            view.hidden=views.length>1;
            b.classList.toggle('chosen',views.length===1);
            b.setAttribute('aria-pressed',String(!view.hidden));
            for(const child of tab.items)render(view,child,panel);
            if(type==='steps'){
                const nav=node('div',view,'tools wide');
                const i=views.length-1;
                if(i)button(nav,'上一步',()=>views[i-1][1].click());
                if(i<pages.length-1)button(nav,'下一步',()=>views[i+1][1].click(),'primary');
            }
        }
        return;
    }
    if(['group','grid','row','column','details','scroll','split','overlay','toolbar','drawer','dialog'].includes(type))
        return container(parent,spec,panel,render);
    const wide=['table','list','tree','textarea','code','codeEditor','fileExplorer','log','divider','heading','image','video','audio','chart','progress','files'].includes(type);
    const box=node('div',parent,'unit'+((spec.wide??wide)?' wide':''));
    arrange(box,spec);
    if(spec.tooltip)box.title=spec.tooltip;
    if(spec.showWhen || spec.enableWhen || spec.requiresSelection || spec.disabled)
        panel.rules.push({box,spec});
    if(type==='button'){
        const btn=button(box,spec.label,()=>panel.dispatch(spec.action,null,spec.confirm),spec.primary?'primary':'');
        btn.dataset.action=spec.action;
        if(spec.shortcut){
            btn.dataset.shortcut=spec.shortcut.toLowerCase().replaceAll(' ','');
            btn.setAttribute('aria-keyshortcuts',spec.shortcut.replace(/ctrl/i,'Control'));
            node('kbd',btn,'',spec.shortcut).setAttribute('aria-hidden','true');
        }
        return;
    }
    if(type==='divider'){node('hr',box);return}
    if(type==='heading'){node('h3',box,'',spec.label);return}
    if(type==='spacer'){box.style.flexGrow ||= '1';return}
    const label=node('label',box,'caption',spec.label || spec.name);
    let control;
    if(Object.hasOwn(widgets,type)){
        control=widgets[type](box,spec,panel);
        if(!control){label.remove();return}
    }
    else if(['table','tree','list'].includes(type))control=createGrid(box,{
        columns:[{key:'label',label:spec.label || '名称'}],...spec},panel);
    else if(['image','audio','video'].includes(type))control=gallery(box,spec,panel);
    else if(['label','status','output','log','progress','chart'].includes(type)){
        const target=node(({log:'pre',progress:'progress',chart:'div'})[type]||'output',box,type);
        if(type==='progress'){
            target.max=100;
            target.value=0;
            target.setAttribute('aria-label',spec.label || spec.name);
        }
        control={write(value){
            if(type==='progress')target.value=Number(value);
            else if(type==='chart'){
                target.replaceChildren();
                const max=Math.max(1,...value.map(r=>r.value));
                for(const r of value){
                    const line=node('div',target,'tools');
                    node('span',line,'',r.label);
                    const meter=node('progress',line);
                    meter.max=max;meter.value=r.value;
                    node('output',line,'',r.value);
                }
            }else target.textContent=String(value??'');
        }};
    }else if(type==='fileBrowser')control=inputs(box,{...spec,type:'file'},panel);
    else if(type==='duration')control=widgets.unit(box,{min:0,unit:'秒',...spec,type:'unit'},panel);
    else control=inputs(box,spec,panel);
    if(!spec.name || panel.controls.has(spec.name)){
        control.destroy?.();
        throw Error('控件名称缺失或重复：'+spec.name);
    }
    if(control.loadMedia){
        let pending,revision=0;
        const visible=()=>panel.started && !box.closest('[hidden],dialog:not([open]),details:not([open])');
        control.write=value=>{
            const id=++revision;
            control.hasMedia=Array.isArray(value)?value.length>0:!!value;
            const load=()=>control.loadMedia(value,()=>!panel.closed && revision===id);
            pending=control.hasMedia && !visible()?load:null;
            if(!pending)return load();
        };
        control.redraw=()=>{
            if(!pending || !visible())return;
            const run=pending;
            pending=null;
            run().catch(e=>panel.message(e.message));
        };
    }
    panel.controls.set(spec.name,Object.assign(control,{box,spec}));
    if(control.input){
        control.input.id='ctrl-'+panel.key+'-'+spec.name;
        label.htmlFor=control.input.id;
    }
    if(!control.built && spec.defaultValue!==undefined){
        Promise.resolve(control.write(spec.defaultValue)).catch(e=>panel.message(e.message));
    }
    if(spec.help)node('small',box,'',spec.help);
}

export function renderControls(panel){
    const params=panel.script.parameters || [];
    const fields=node('div',panel.form,'fields');
    flow(fields,panel.script.layout);
    for(const p of params) render(fields,{...p,wide:p.wide??['textarea','file','text'].includes(p.type)},panel);
    for(const spec of panel.script.ui || [])render(fields,spec,panel);
}

