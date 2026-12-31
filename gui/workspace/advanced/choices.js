import {node} from '../dom.js';

export function searchSelect(box,s,p){
    const field=node('div',box,'field filter-choice');
    const input=node('input',field);
    input.type='search';
    input.autocomplete='off';
    input.placeholder=s.placeholder||'搜索或选择';
    input.required=!!s.required;
    input.setAttribute('role','combobox');
    input.setAttribute('aria-expanded','false');
    const list=node('select',box,'filtered-options');
    list.id='options-'+p.key+'-'+s.name;
    list.setAttribute('aria-label',s.label||s.name);
    input.setAttribute('aria-controls',list.id);
    list.popover='manual';
    let items=[],value='';
    const close=()=>{list.hidePopover();input.setAttribute('aria-expanded','false')};
    const write=v=>{
        value=String(v??'');
        input.value=items.find(item=>item.value===value)?.label??value;
        close();
    };
    const choices=opts=>{
        items=opts.flatMap(o=>(o.options||[o]).map(t=>({
            label:String(t.label??t.value??t),value:String(t.value??t),group:o.options?o.label:t.group
        })));
        write(items.some(t=>t.value===value)?value:'');
    };
    function show(query){
        const match=query.trim().toLowerCase();
        list.replaceChildren();
        const groups=new Map();
        for(const opt of items){
            if(![opt.label,opt.value].some(t=>t.toLowerCase().includes(match)))continue;
            if(opt.group&&!groups.has(opt.group)){
                const g=node('optgroup',list);g.label=opt.group;groups.set(opt.group,g);
            }
            (groups.get(opt.group)||list).append(new Option(opt.label,opt.value));
        }
        if(!list.length)node('option',list,'','无匹配项').disabled=true;
        list.size=Math.max(2,Math.min(8,list.length+groups.size));
        list.selectedIndex=Math.max(0,Array.from(list.options).findIndex(o=>o.value===value));
        const r=input.getBoundingClientRect();
        list.style.width=r.width+'px';
        list.style.left=r.left+'px';
        list.showPopover();
        list.style.top=(r.bottom+list.offsetHeight+5<innerHeight?r.bottom+3:Math.max(0,r.top-list.offsetHeight-3))+'px';
        input.setAttribute('aria-expanded','true');
    }
    const commit=()=>{
        if(list.selectedOptions[0]?.disabled)return;
        const changed=list.value!==value;
        write(list.value);
        if(changed)p.change(s);
    };
    input.onfocus=()=>{input.select();show('')};
    input.onclick=()=>{if(!list.matches(':popover-open'))show('')};
    input.oninput=()=>show(input.value);
    list.onmousedown=e=>e.preventDefault();
    list.onclick=e=>{if(e.target.tagName==='OPTION'){list.value=e.target.value;commit()}};
    input.onkeydown=e=>{
        if(e.isComposing)return;
        if(e.key==='Escape'){write(value);return}
        if(['ArrowDown','ArrowUp'].includes(e.key)){
            e.preventDefault();
            if(!list.matches(':popover-open'))show('');
            else list.selectedIndex=Math.max(0,Math.min(list.length-1,list.selectedIndex+(e.key==='ArrowDown'?1:-1)));
            list.selectedOptions[0]?.scrollIntoView({block:'nearest'});
        }else if(e.key==='Enter'&&list.matches(':popover-open')){e.preventDefault();commit()}
    };
    input.onblur=()=>{
        const v=items.find(t=>t.label===input.value||t.value===input.value)?.value??(input.value?value:'');
        if(v!==value){write(v);p.change(s)}else write(value);
    };
    const scroller=box.closest('.work-scroll');
    const hide=()=>{if(list.matches(':popover-open'))input.blur()};
    scroller.addEventListener('scroll',hide);
    list.tabIndex=-1;
    choices(s.choices||[]);
    return {input,write,read:()=>value,choices,valid:()=>value?items.some(o=>o.value===value):!s.required,
        destroy:()=>scroller.removeEventListener('scroll',hide)};
}

export function rangeSlider(box,s,p){
    const min=s.min??0,max=s.max??100;
    const out=node('output',box,'range-value');
    const rail=node('div',box,'range-pair');
    const handles=['起点','终点'].map(label=>{
        const el=node('input',rail);
        Object.assign(el,{type:'range',min,max,step:s.step??1});
        el.setAttribute('aria-label',(s.label||s.name)+label);
        el.oninput=()=>update(el);
        el.onchange=()=>p.change(s);
        return el;
    });
    const [a,b]=handles;
    const read=()=>handles.map(el=>el.valueAsNumber);
    function update(changed){
        if(+a.value>+b.value)changed.value=changed===a?b.value:a.value;
        const [x,y]=read();
        a.style.zIndex=x===y&&y===+max?'2':'';
        rail.style.setProperty('--start',100*(x-min)/(max-min)+'%');
        rail.style.setProperty('--end',100*(y-min)/(max-min)+'%');
        out.value=x+' – '+y+(s.unit?' '+s.unit:'');
    }
    rail.onpointerdown=e=>{
        if(e.button!==0||e.target!==rail&&a.value!==b.value)return;
        e.preventDefault();
        const bounds=rail.getBoundingClientRect();
        const [start,end]=read();
        const origin=(start+end)/2;
        const overlap=a.value===b.value;
        let handle;
        rail.setPointerCapture(e.pointerId);
        rail.onpointermove=m=>{
            const x=(m.clientX-bounds.left-8)/(bounds.width-16)*(max-min)+Number(min);
            handle??=x<origin?a:b;
            handle.value=x;update(handle);
        };
        if(!overlap||e.target===rail)rail.onpointermove(e);
        rail.onlostpointercapture=()=>{
            rail.onpointermove=null;
            if(handle)handle.focus();
            if(start!==a.valueAsNumber || end!==b.valueAsNumber)p.change(s);
        };
    };
    const write=v=>{[a.value,b.value]=v??[min,max];update(a)};
    write();
    return {read,write};
}
