import {node,button} from '../dom.js';

// Desk 持有打开的面板，标签栏只管理可见范围、悬浮和关闭时的位置。
export function createTabStrip(desk){
    const rail=document.querySelector('#rail'),home=document.querySelector('#home');
    const more=document.querySelector('#more'),picker=document.querySelector('#picker');
    const icons=desk.app.iconManager;
    let start=0;
    icons.loadImageIcon(home.firstElementChild,'toolbox.ico','');
    home.onclick=()=>desk.switchTo(null);
    const hoverCard=document.querySelector('#hover-card');
    let hoverTimer,lastExit=-Infinity;
    function hideCard(leaving=false){
        clearTimeout(hoverTimer);
        if(!leaving)lastExit=-Infinity;
        else if(!hoverCard.hidden)lastExit=performance.now();
        hoverCard.hidden=true;
    }
    function previewTab(el,name){
        if(!picker.hidden)return;
        const rect=el.getBoundingClientRect();
        const show=()=>{
            hoverCard.textContent=name;
            hoverCard.hidden=false;
            hoverCard.style.left=Math.max(8,Math.min(rect.left-10,innerWidth-hoverCard.offsetWidth-8))+'px';
        };
        if(performance.now()-lastExit<300){show();return}
        // Chromium GetShowDelay 的宽度曲线，按工具箱的纯图标和标准宽度换算。
        const min=62,standard=home.offsetWidth,w=rect.width;
        const delay=w<=min?300:w>=standard?1300:300+500*Math.log1p(w-min)/Math.log1p(standard-min);
        hoverTimer=setTimeout(show,delay);
    }

    function menu(open){
        hideCard();
        picker.hidden=!open;
        more.setAttribute('aria-expanded',String(open));
        const list=picker.firstElementChild;
        list.replaceChildren();
        if(!open)return;
        releaseTabs(false);
        for(const panel of [null,...desk.tabs.values()]){
            const tab=panel?.tab || home;
            const name=panel?tab.querySelector('.tab-label').textContent:'全部工具';
            const row=node('div',list);
            const choose=button(row,name,()=>{
                desk.switchTo(panel);
                (panel?.tab.firstElementChild||home).focus({preventScroll:true});
            });
            choose.prepend(tab.querySelector('.tab-icon').cloneNode(true));
            choose.setAttribute('aria-pressed',String(tab.classList.contains('chosen')));
            if(panel){
                const close=button(row,'×',async()=>{
                    if(await desk.close(panel))menu(true);
                });
                close.setAttribute('aria-label','关闭 '+name);
            }
        }
        list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    }
    more.onclick=()=>menu(picker.hidden);
    document.addEventListener('pointerdown',e=>{
        if(!picker.hidden&&!picker.contains(e.target)&&!more.contains(e.target))menu(false);
    });
    document.addEventListener('keydown',e=>{
        if(e.key!=='Escape'||e.isComposing)return;
        hideCard();
        if(!picker.hidden){e.preventDefault();menu(false);more.focus()}
    });
    const reset=()=>{hideCard();releaseTabs(false)};
    window.addEventListener('blur',reset);
    window.addEventListener('resize',reset);

    // Chromium 159 TabContainer / MouseWatcher：连续关闭时保留右侧空位，移出后再分配。
    let expandTimer;
    const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
    function releaseTabs(animate=true){
        clearTimeout(expandTimer);
        expandTimer=undefined;
        const held=rail.style.paddingRight;
        if(!held)return;
        rail.style.paddingRight='';
        fit();
        if(animate&&!reduceMotion.matches){
            rail.animate([{paddingRight:held},{paddingRight:'10px'}],{duration:200,easing:'ease-out'});
        }
    }
    function watchExit(e){
        if(!rail.style.paddingRight)return;
        if(e.type!=='mouseleave'&&e.clientY<rail.getBoundingClientRect().bottom+40){
            clearTimeout(expandTimer);
            expandTimer=undefined;
        }else if(e.type==='pointerdown')releaseTabs(false);
        else if(expandTimer===undefined)expandTimer=setTimeout(releaseTabs,300);
    }
    document.addEventListener('mousemove',watchExit);
    document.addEventListener('mouseleave',watchExit);
    document.addEventListener('pointerdown',watchExit);
    function fit(){
        const room=Math.max(1,Math.floor((rail.clientWidth-10)/22));
        const tabs=Array.from(rail.children);
        const current=tabs.findIndex(tab=>tab.classList.contains('chosen'));
        if(!rail.style.paddingRight)start=Math.max(0,Math.min(start,tabs.length-room));
        if(current>=0)start=Math.max(current-room+1,Math.min(current,start));
        tabs.forEach((tab,i)=>tab.hidden=i<start||i>=start+room);
    }
    new ResizeObserver(fit).observe(rail);

    function update(panel,script){
        const title=panel.tab.firstElementChild;
        const name=script.title||script.name;
        title.querySelector('.tab-label').textContent=name;
        title.setAttribute('aria-label',name);
        panel.tab.lastElementChild.setAttribute('aria-label','关闭 '+name);
        icons.setIcon(title.querySelector('.tab-icon'),script);
        panel.page.querySelector('h2').textContent=name;
    }
    function attach(panel){
        releaseTabs(false);
        const el=panel.tab;
        const title=button(el,'',()=>desk.switchTo(panel),'tab-title');
        node('span',title,'tab-icon').setAttribute('aria-hidden','true');
        const label=node('span',title,'tab-label');
        el.onmouseenter=()=>previewTab(el,label.textContent);
        el.onmouseleave=()=>hideCard(true);
        button(el,'',e=>desk.close(panel,e.detail>0),'close-tool');
        el.onauxclick=e=>{if(e.button===1)desk.close(panel,true)};
        rail.append(el);
        update(panel,panel.script);
    }
    function select(target){
        menu(false);
        home.classList.toggle('chosen',!target);
        home.setAttribute('aria-pressed',String(!target));
        for(const panel of desk.tabs.values()){
            panel.tab.classList.toggle('chosen',panel===target);
            panel.tab.firstElementChild.setAttribute('aria-pressed',String(panel===target));
        }
        fit();
    }
    function detach(el,fromStrip){
        hideCard();
        const next=el.nextElementSibling;
        const width=el.getBoundingClientRect().width;
        if(!fromStrip||rail.childElementCount===1)releaseTabs(false);
        else if(next&&width<home.offsetWidth&&!rail.lastElementChild.hidden){
            // 有隐藏的后续标签时直接补位，只有最右端出现空位时才保留它。
            const space=parseFloat(rail.style.paddingRight)||10;
            rail.style.paddingRight=(space+(rail.clientWidth-space)/(rail.childElementCount-start))+'px';
        }
        el.remove();
        fit();
        if(fromStrip&&next&&!reduceMotion.matches){
            // 鼠标下的按钮立即接管下一次点击，其余标签向左补位。
            for(let t=next;t&&!t.hidden;t=t.nextElementSibling){
                for(const animation of t.getAnimations())animation.cancel();
                if(t===next)continue;
                t.animate([{transform:'translateX('+width+'px)'},{transform:'none'}],{duration:200,easing:'ease-out'});
            }
        }
    }
    return {attach,update,select,detach,menu};
}
