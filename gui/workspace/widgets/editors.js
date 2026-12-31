import {node,button} from '../dom.js';
import {syntaxEditor} from '../advanced/editor.js';

export function editor(box,s,p){
    const rich=s.type==='richText';
    const bar=node('div',box,'tools');
    const area=node(rich?'div':'textarea',box,'text-editor'+(rich?'':' code'));
    area.setAttribute('aria-label',s.label||s.name);
    area.style.minHeight=(s.rows||6)*22+'px';
    const read=()=>rich?area.innerHTML:area.value;
    const syntax=!rich&&['python','py','json'].includes(s.language||'python')?syntaxEditor(area,s,p):null;
    if(s.readOnly)area.readOnly=true;
    let previous='';
    if(rich){
        const commit=()=>{
            const value=read();
            if(value===previous)return;
            previous=value;
            p.change(s);
        };
        area.contentEditable=String(!s.readOnly);
        area.setAttribute('role','textbox');
        area.setAttribute('aria-multiline','true');
        area.ondrop=e=>e.preventDefault();
        area.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))};
        for(const [label,op] of [['粗体','bold'],['斜体','italic'],['下划线','underline'],['列表','insertUnorderedList']]){
            const b=button(bar,label,()=>{area.focus();document.execCommand(op);commit()});
            b.onmousedown=e=>e.preventDefault();
        }
        area.onblur=commit;
    }else{
        area.spellcheck=false;
        area.onchange=()=>p.change(s);
        button(bar,'缩进',()=>{
            const pos=area.selectionStart;
            area.setRangeText('    ',pos,pos,'end');area.focus();syntax?.refresh();p.change(s);
        });
        if(s.language==='json')button(bar,'格式化 JSON',()=>{
            try{area.value=JSON.stringify(JSON.parse(area.value),null,2)}
            catch(e){p.message('JSON 格式有误，'+e.message);return}
            syntax?.refresh();
            p.change(s);
        });
        const pos=node('small',bar);
        area.onkeyup=area.onclick=()=>{
            const lines=area.value.slice(0,area.selectionStart).split('\n');
            pos.textContent='第 '+lines.length+' 行，第 '+(lines.at(-1).length+1)+' 列';
        };
    }
    if(s.readOnly)bar.inert=true;
    return {input:rich?undefined:area,read,redraw:syntax?.redraw,destroy:syntax?.destroy,write(value){
        if(!rich){area.value=value??'';syntax?.refresh();return}
        // 只还原工具栏支持的格式，外部内容不携带脚本或事件属性。
        const root=document.createElement('template');
        root.innerHTML=value??'';
        for(const el of root.content.querySelectorAll('*')){
            if(!['DIV','P','BR','B','I','STRONG','EM','U','UL','LI'].includes(el.tagName))el.replaceWith(...el.childNodes);
            else for(const attr of [...el.attributes])el.removeAttribute(attr.name);
        }
        area.replaceChildren(root.content);
        previous=read();
    },valid:()=>!s.required||!!(rich?area.textContent:area.value).trim()};
}
