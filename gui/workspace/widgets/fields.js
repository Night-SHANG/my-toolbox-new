import {node,button,options} from '../dom.js';

function entry(parent,spec,type,label){
    const el=node('input',parent);
    el.type=type;
    el.setAttribute('aria-label',label||spec.label||spec.name);
    for(const k of ['min','max','step','required','placeholder','pattern','maxLength','readOnly'])
        if(spec[k]!=null)el[k]=spec[k];
    return el;
}

export function textField(box,s,p){
    const field=node('div',box,'field');
    if(s.prefix)node('span',field,'',s.prefix);
    const input=entry(field,s,s.type==='unit'?'number':'text');
    const read=()=>input.value;
    const write=v=>{input.value=v??''};
    if(s.unit)node('span',field,'',s.unit);
    if(s.type==='mask'){
        const mask=s.mask;
        input.placeholder ||= mask;
        input.maxLength=mask.length;
        input.inputMode='numeric';
        input.oninput=()=>{
            const digits=input.value.replace(/\D/g,'');
            let i=0,formatted='';
            for(const c of mask){
                if(i>=digits.length)break;
                formatted+=c==='#'?digits[i++]:c;
            }
            write(formatted);
        };
    }
    if(s.type==='unit'&&s.step==null)input.step='any';
    input.onchange=()=>p.change(s);
    if(s.type!=='autocomplete')
        return {input,read,write,valid:()=>s.type!=='mask'||!read()||read().length===s.mask.length};
    const list=node('datalist',box);
    list.id='choices-'+p.key+'-'+s.name;
    input.setAttribute('list',list.id);
    const choices=items=>{
        list.replaceChildren();
        for(const item of items)list.append(new Option(item.label??item.value??item,item.value??item));
    };
    choices(s.choices||[]);
    return {input,read,write,choices};
}

export function tags(box,s,p){
    const list=node('div',box,'field choices');
    const input=entry(list,{...s,required:false},'text');
    input.placeholder ||= '输入后按回车';
    let values=[];
    const write=v=>{
        values=[...new Set(v||[])];
        list.querySelectorAll('button').forEach(b=>b.remove());
        for(const item of values){
            const b=button(null,item+'　×',()=>{write(values.filter(t=>t!==item));p.change(s)});
            b.setAttribute('aria-label','移除 '+item);
            input.before(b);
        }
    };
    const commit=()=>{
        const value=input.value.trim();
        if(!value)return;
        input.value='';
        write([...values,value]);p.change(s);
    };
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commit()}};
    input.onblur=commit;
    return {input,write,read:()=>values,valid:()=>!s.required||values.length>0};
}

export function range(box,s,p){
    const field=node('div',box,'field');
    const type=({dateRange:'date',timeRange:'time'})[s.type]||'number';
    const a=entry(field,s,type,s.label+'起点');
    node('span',field,'','至');
    const b=entry(field,s,type,s.label+'终点');
    if(s.unit)node('span',field,'',s.unit);
    if(type==='number'&&s.step==null)a.step=b.step='any';
    const read=()=>[a,b].map(el=>el.value===''?null:type==='number'?el.valueAsNumber:el.value);
    a.onchange=b.onchange=()=>p.change(s);
    return {read,write(v){[a.value,b.value]=v??['','']},
        valid(){const [x,y]=read();return a.checkValidity()&&b.checkValidity()&&(x==null||y==null||x<=y)}};
}

export function buttons(box,s,p){
    const bar=node('div',box,'tools segments');
    let value;
    function write(v){
        value=v;
        Array.from(bar.children).forEach((b,i)=>{
            const on=s.type==='rating'?i<value:b.value===String(v);
            b.classList.toggle('primary',on);
            b.setAttribute('aria-pressed',String(on));
        });
    }
    const choices=items=>{
        bar.replaceChildren();
        for(const item of items){
            const v=item.value??item;
            const b=button(bar,s.type==='rating'?'★':item.label??v,()=>{
                if(value===v)return;
                write(v);p.change(s);
            });
            b.value=v;
            if(s.type==='rating')b.setAttribute('aria-label',v+' 星');
        }
        write(items.some(i=>(i.value??i)===value)?value:undefined);
    };
    choices(s.type==='rating'?Array.from({length:s.max||5},(_,i)=>i+1):s.choices||[]);
    return {write,choices,read:()=>value,valid:()=>!s.required||value!=null};
}

export function cascade(box,s,p){
    const line=node('div',box,'field choices');
    let items=s.choices||[];
    const read=()=>Array.from(line.children,e=>e.value).filter(Boolean);
    function write(path=[]){
        line.replaceChildren();
        let list=items,level=0;
        while(list?.length){
            const sel=node('select',line);
            sel.setAttribute('aria-label',s.label+' 第 '+(level+1)+' 级');
            options(sel,[{label:'请选择',value:''},...list],path[level++]??'');
            if(sel.selectedIndex<0)sel.value='';
            sel.onchange=()=>{write(read().slice(0,Array.from(line.children).indexOf(sel)+1));p.change(s)};
            list=list.find(x=>String(x.value??x)===sel.value)?.children;
        }
    }
    write();
    return {read,write,choices:v=>{items=v;write(read())},valid:()=>!s.required||!!line.lastChild?.value};
}

export function transfer(box,s,p){
    const area=node('div',box,'field');
    const left=node('select',area);
    const actions=node('div',area,'stack');
    const right=node('select',area);
    let items=s.choices||[];
    const read=()=>Array.from(right.options,o=>o.value);
    function write(v){
        const selected=new Set(v.map(String));
        const byId=new Map(items.map(item=>[String(item.value??item),item]));
        options(left,items.filter(k=>!selected.has(String(k.value??k))));
        options(right,[...selected].filter(k=>byId.has(k)).map(k=>byId.get(k)));
    }
    for(const el of [left,right]){
        el.multiple=true;el.size=6;
        el.setAttribute('aria-label',s.label+(el===left?' 可选':' 已选'));
        const move=()=>{
            if(!el.selectedOptions.length)return;
            for(const item of [...el.selectedOptions])(el===left?right:left).add(item);
            p.change(s);
        };
        el.ondblclick=move;
        button(actions,el===left?'添加 →':'← 移除',move);
    }
    write([]);
    return {read,write,choices:v=>{items=v;write(read())},valid:()=>!s.required||read().length>0};
}

export function repeat(box,s,p){
    const cols=s.type==='keyValue'?[{key:'key',label:'键',required:true},{key:'value',label:'值'}]:s.columns;
    const list=node('div',box,'stack');
    const rows=()=>Array.from(list.children);
    function add(v={}){
        const row=node('div',list,'field');
        for(const c of cols){
            const el=entry(row,{placeholder:c.label,...c},c.type||'text',c.label);
            if(el.type==='checkbox')el.checked=!!v[c.key];
            else el.value=v[c.key]??'';
            el.onchange=()=>p.change(s);
        }
        button(row,'上移',()=>{if(row.previousElementSibling){row.previousElementSibling.before(row);p.change(s)}});
        button(row,'移除',()=>{row.remove();p.change(s)});
    }
    button(box,'＋ 添加',()=>{add();list.lastChild.firstChild.focus();p.change(s)});
    return {write(items){list.replaceChildren();items.forEach(add)},
        read:()=>rows().map(row=>Object.fromEntries(cols.map((c,i)=>[c.key,c.type==='checkbox'?row.children[i].checked:row.children[i].value]))),
        valid:()=>!(s.required&&!list.childElementCount)&&!list.querySelector(':invalid')};
}

export function treeChoice(box,s,p){
    const multiple=!!s.multiple;
    const pop=s.type==='treeSelect';
    const root=node(pop?'details':'div',box,'choice-tree');
    const caption=pop?node('summary',root):null;
    const content=node('div',root);
    const selected=()=>Array.from(content.querySelectorAll('input:checked'));
    const read=()=>multiple?selected().map(el=>el.value):selected()[0]?.value??'';
    const show=()=>{
        if(caption)caption.textContent=selected().map(x=>x.parentElement.textContent).join('、')||'请选择';
    };
    function write(value){
        const ids=new Set([].concat(value).map(String));
        for(const item of content.querySelectorAll('input'))item.checked=ids.has(item.value);
        show();
    }
    function build(host,items,open,path=[]){
        for(const item of items){
            if(item.children){
                const group=node('details',host);
                node('summary',group,'',item.label??item.value);
                const branch=[...path,item.value??item.label];
                group.dataset.branch=JSON.stringify(branch);
                group.open=open.get(group.dataset.branch)??!!s.expanded;
                build(group,item.children,open,branch);
            }else{
                const label=node('label',host,'field');
                const input=node('input',label);
                input.type=multiple?'checkbox':'radio';input.name=p.key+'-'+s.name;
                input.value=item.value??item;
                label.append(item.label??input.value);
                input.onchange=()=>{show();if(pop&&!multiple)root.open=false;p.change(s)};
            }
        }
    }
    const choices=items=>{
        const old=read();
        const open=new Map(Array.from(content.querySelectorAll('details'),g=>[g.dataset.branch,g.open]));
        content.replaceChildren();build(content,items,open);write(old);
    };
    choices(s.choices||[]);
    return {read,write,choices,valid:()=>!s.required||selected().length>0};
}
