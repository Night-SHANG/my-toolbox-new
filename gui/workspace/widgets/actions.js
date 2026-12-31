import {node,button} from '../dom.js';

export function actions(box,s,p){
    const bar=node('div',box,'tools');
    const invoke=item=>p.dispatch(item.action,null,item.confirm,item.action);
    if(s.type==='buttonGroup'||s.type==='breadcrumb'){
        for(const item of s.items){
            if(bar.childElementCount&&s.type==='breadcrumb')node('span',bar,'','›');
            if(item.action)button(bar,item.label,()=>invoke(item),item.primary?'primary':'');
            else node('span',bar,'',item.label);
        }
        return;
    }
    const split=s.type==='splitButton';
    if(split)button(bar,s.label,()=>invoke(s),'primary');
    const menu=node('div',bar,'option-menu');
    menu.popover='auto';
    const open=(x,y)=>{
        menu.showPopover();
        menu.style.left=Math.max(4,Math.min(x,innerWidth-menu.offsetWidth-6))+'px';
        menu.style.top=Math.max(4,Math.min(y,innerHeight-menu.offsetHeight-6))+'px';
        menu.firstElementChild?.focus();
    };
    const trigger=button(bar,split?'▾':s.label+' ▾',()=>{
        const r=trigger.getBoundingClientRect();open(r.left,r.bottom+5);
    });
    trigger.setAttribute('aria-label',split?s.label+'的更多操作':s.label);
    if(s.type==='contextMenu')bar.oncontextmenu=e=>{e.preventDefault();open(e.clientX,e.clientY)};
    for(const item of s.items)button(menu,item.label,()=>{menu.hidePopover();trigger.focus();invoke(item)});
}

export function feedback(box,s){
    const target=node('div',box,'feedback '+s.type);
    if(s.type==='notification')target.setAttribute('role','status');
    if(s.type==='loading')node('progress',target).setAttribute('aria-label',s.label);
    const content=node('span',target);
    if(s.type==='tooltip'||s.type==='popover'){
        const tip=button(target,s.trigger||'?',()=>popover.togglePopover());
        tip.setAttribute('aria-label',s.label);
        const popover=node('div',target,'tip-text');
        popover.popover='auto';
        if(s.type==='tooltip'){
            tip.onmouseenter=()=>popover.showPopover();
            tip.onmouseleave=tip.onblur=()=>popover.hidePopover();
        }
        popover.ontoggle=()=>{
            const r=tip.getBoundingClientRect();
            popover.style.left=Math.max(8,Math.min(r.left,innerWidth-popover.offsetWidth-8))+'px';
            popover.style.top=Math.max(8,Math.min(r.bottom+4,innerHeight-popover.offsetHeight-8))+'px';
        };
        return {write:v=>popover.textContent=v};
    }
    return {write(v){
        if(['loading','skeleton'].includes(s.type))target.hidden=!v;
        else content.textContent=v??'';
    }};
}

export function description(box){
    const list=node('dl',box,'descriptions');
    return {write(v){
        list.replaceChildren();
        for(const [k,value] of Object.entries(v)){
            node('dt',list,'',k);node('dd',list,'',value);
        }
    }};
}
