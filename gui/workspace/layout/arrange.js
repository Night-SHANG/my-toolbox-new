import {node,button} from '../dom.js';

const length=value=>typeof value==='number'?value+'px':value;
const tracks=v=>Array.isArray(v)?v.map(x=>typeof x==='number'?'minmax(0,'+x+'fr)':x).join(' '):
    typeof v==='number'?'repeat('+v+',minmax(0,1fr))':v;

export function arrange(box,spec){
    const l=spec.layout || {};
    const s=box.style;
    for(const k of ['width','height','minWidth','maxWidth','minHeight','maxHeight','margin','padding','flexBasis']){
        if(l[k]!=null)s[k]=length(l[k]);
    }
    for(const k of ['alignSelf','justifySelf','aspectRatio','overflow','flexGrow','flexShrink','flex']){
        if(l[k]!=null)s[k]=l[k];
    }
    if(l.span || l.col)s.gridColumn=(l.col || 'auto')+' / span '+(l.span || 1);
    if(l.rowSpan || l.row)s.gridRow=(l.row || 'auto')+' / span '+(l.rowSpan || 1);
    if(l.labelWidth!=null){
        box.classList.add('side-label');
        s.setProperty('--label-width',length(l.labelWidth));
    }
}

export function flow(el,l={}){
    const s=el.style;
    if(l.collapse===false)el.classList.add('keep-grid');
    if(l.columns || l.minColumn){
        s.setProperty('--tracks',l.columns?tracks(l.columns):
            'repeat(auto-fit,minmax(min(100%,'+length(l.minColumn)+'),1fr))');
        el.classList.add('custom-grid');
    }
    if(l.rows)s.gridTemplateRows=tracks(l.rows);
    if(l.autoRows)s.gridAutoRows=length(l.autoRows);
    if(l.flow)s.gridAutoFlow=l.flow;
    for(const k of ['gap','columnGap','rowGap'])if(l[k]!=null)s[k]=length(l[k]);
    for(const k of ['alignItems','justifyContent','alignContent','justifyItems','flexDirection']){
        if(l[k]!=null)s[k]=l[k];
    }
    if(l.wrap!=null)s.flexWrap=l.wrap?'wrap':'nowrap';
}

export function container(parent,spec,panel,render){
    const type=spec.type;
    const dialog=type==='dialog'||type==='drawer';
    const box=node(type==='details'?'details':'div',parent,spec.wide===false?'unit':'wide');
    arrange(box,spec);
    if(spec.showWhen || spec.enableWhen || spec.requiresSelection || spec.disabled)panel.rules.push({box,spec});
    let host=box;
    if(dialog){
        const pop=node('dialog',box,'plugin-modal'+(type==='drawer'?' drawer':''));
        pop.setAttribute('aria-label',spec.label);
        button(box,spec.label,()=>{pop.showModal();panel.redraw()});
        const head=node('div',pop,'split');
        node('h3',head,'',spec.label);
        button(head,'关闭',()=>pop.close());
        host=pop;
    }else if(spec.label)node(type==='details'?'summary':'h3',box,'',spec.label);
    if(type==='details'){
        box.open=!!spec.open;
        box.ontoggle=()=>panel.redraw();
    }
    if(type==='scroll'){box.style.overflow='auto';box.style.maxHeight ||= '280px'}
    if(type==='split'){
        const vertical=spec.direction==='vertical';
        const pair=node('div',box,'split-panes'+(vertical?' vertical':''));
        const [first,last]=spec.items;
        render(pair,first,panel);
        const divider=node('input',pair);
        divider.type='range';divider.min=spec.min??15;divider.max=spec.max??85;
        divider.value=spec.position??50;
        divider.setAttribute('aria-label',spec.label || '调整分栏比例');
        divider.oninput=()=>pair.style.setProperty('--portion',divider.value+'%');
        divider.oninput();
        // 分界线只在拖动和键盘操作时改变位置。
        divider.onpointerdown=e=>{
            e.preventDefault();
            divider.focus();
            divider.setPointerCapture(e.pointerId);
        };
        divider.onpointermove=e=>{
            if(!divider.hasPointerCapture(e.pointerId))return;
            const r=pair.getBoundingClientRect();
            divider.value=100*(vertical?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width);
            divider.oninput();
        };
        divider.onchange=divider.onpointerup=()=>panel.redraw();
        render(pair,last,panel);
        return;
    }
    const inner=node('div',host,({row:'tools',toolbar:'tools',column:'stack',overlay:'layers'})[type]||'fields');
    flow(inner,spec.layout);
    for(const child of spec.items)render(inner,child,panel);
}
