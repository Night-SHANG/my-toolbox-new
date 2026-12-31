import {node,api} from '../dom.js';

export function syntaxEditor(area,s,p){
    const shell=node('div',area.parentNode,'editor-shell');
    const mirror=node('pre',shell,'syntax');
    mirror.setAttribute('aria-hidden','true');
    shell.append(area);
    area.wrap='off';
    const list=node('select',shell,'completions');
    list.hidden=true;list.tabIndex=-1;
    list.setAttribute('aria-label','补全建议');
    const sync=()=>{
        mirror.scrollTop=area.scrollTop;
        mirror.scrollLeft=area.scrollLeft;
    };
    area.onscroll=sync;
    let timer,dirty=true,words=s.completions||[];
    let rows=[],names={},pending=-1;
    function refresh(){
        clearTimeout(timer);
        const text=area.value, next=text.split('\n');
        let first=0,end=rows.length,tail=next.length;
        while(first<end && rows[first]===next[first])first++;
        while(end>first && tail>first && rows[end-1]===next[tail-1]){end--;tail--}
        if(first!==end || first!==tail){
            // 跨行字符串、续行或多行修改需要保留完整分词上下文。
            const multiline=/(?:'''|"""|\\\n)/;
            const single=end===first+1 && tail===end && (!dirty || pending===first)
                && !multiline.test(text) && !multiline.test(rows[first]+'\n');
            pending=single?first:-1;
            for(let i=first;i<end;i++)mirror.children[first].remove();
            const fragment=document.createDocumentFragment();
            for(let i=first;i<tail;i++)node('span',fragment,'',next[i]+'\n');
            mirror.insertBefore(fragment,mirror.children[first]||null);
            rows=next;
            dirty=true;
        }
        sync();
        if(!dirty || area.closest('[hidden],dialog:not([open]),details:not([open])'))return;
        timer=setTimeout(async()=>{
            if(!area.offsetWidth)return;
            const line=pending;
            const data=await api().code_tokens(line<0?text:rows[line],s.language||'python');
            if(p.closed || area.value!==text)return;
            if(line<0)names=data.names;
            else names[line]=data.names[0]||[];
            words=[...new Set([...(s.completions||[]),...data.words,...Object.values(names).flat()])];
            let i=Math.max(0,line);
            let fragment=document.createDocumentFragment();
            for(const [type,part] of data.parts){
                const pieces=part.split('\n');
                for(let j=0;j<pieces.length;j++){
                    if(j){
                        mirror.children[i++].replaceChildren(fragment,'\n');
                        fragment=document.createDocumentFragment();
                    }
                    if(!pieces[j])continue;
                    if(type)node('span',fragment,'tok-'+type,pieces[j]);
                    else fragment.append(pieces[j]);
                }
            }
            mirror.children[i].replaceChildren(fragment,'\n');
            dirty=false;
            sync();
        },120);
    }
    const prefix=()=>area.value.slice(0,area.selectionStart).match(/[\p{L}\d_]+$/u)?.[0]||'';
    function suggest(force){
        const start=prefix();
        const matches=force||start.length>=2?words.filter(w=>w!==start&&w.startsWith(start)).slice(0,40):[];
        list.hidden=!matches.length;
        if(!matches.length)return;
        list.replaceChildren(...matches.map(w=>new Option(w,w)));
        list.selectedIndex=0;
        list.size=Math.min(6,Math.max(2,matches.length));
        const lines=area.value.slice(0,area.selectionStart).split('\n');
        list.style.left=Math.max(0,Math.min(area.clientWidth-list.offsetWidth,10+lines.at(-1).length*8-area.scrollLeft))+'px';
        const y=10+lines.length*22-area.scrollTop;
        list.style.top=(y+list.offsetHeight>area.clientHeight&&y>list.offsetHeight+22?y-list.offsetHeight-22:y)+'px';
    }
    function accept(){
        area.setRangeText(list.value,area.selectionStart-prefix().length,area.selectionEnd,'end');
        list.hidden=true;refresh();p.refresh(s.name);
    }
    list.onmousedown=e=>e.preventDefault();
    list.onclick=e=>{if(e.target.tagName==='OPTION'){list.value=e.target.value;accept()}};
    area.oninput=e=>{refresh();p.refresh(s.name);if(!e.isComposing)suggest(false)};
    area.onblur=area.onpointerdown=()=>list.hidden=true;
    area.onkeydown=e=>{
        if(e.isComposing||area.readOnly)return;
        if(e.ctrlKey&&e.code==='Space'){e.preventDefault();suggest(true);return}
        if(list.hidden)return;
        if(['ArrowDown','ArrowUp'].includes(e.key)){
            e.preventDefault();
            list.selectedIndex=(list.selectedIndex+(e.key==='ArrowUp'?-1:1)+list.length)%list.length;
        }else if(['Tab','Enter'].includes(e.key)){e.preventDefault();accept()}
        else if(['Escape','ArrowLeft','ArrowRight','Home','End'].includes(e.key))list.hidden=true;
    };
    return {refresh,redraw(){if(dirty&&area.offsetWidth)refresh()},destroy:()=>clearTimeout(timer)};
}
