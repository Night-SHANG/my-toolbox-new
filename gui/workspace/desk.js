import {api,node,button} from './dom.js';
import {Panel} from './panel.js';
import {createTabStrip} from './navigation/tabs.js';

import {ask,notice} from './navigation/dialogs.js';

export class Desk {
    constructor(app){
        this.app=app;
        this.tabs=new Map();
        this.resetChecks=new Map();
        this.serial=0;
        this.strip=createTabStrip(this);
        document.addEventListener('keydown',e=>{
            if(e.defaultPrevented||e.repeat||e.isComposing||document.querySelector('dialog[open]'))return;
            if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&e.target.closest('input,textarea,select,[contenteditable]'))return;
            const keys=[e.ctrlKey&&'ctrl',e.altKey&&'alt',e.shiftKey&&'shift',e.metaKey&&'meta',e.key===' '?'space':e.key.toLowerCase()].filter(Boolean).sort().join('+');
            for(const btn of document.querySelectorAll('.tool-page:not([hidden]) button[data-shortcut]')){
                if(btn.dataset.shortcut.split('+').sort().join('+')!==keys||!btn.offsetWidth||btn.disabled||btn.closest('[inert]'))continue;
                e.preventDefault();
                btn.click();
                break;
            }
        });
        document.querySelector('#restore-btn').onclick=()=>this.restore();
    }
    async restore(){
        const hidden=await api().get_hidden_scripts();
        const dialog=node('dialog',document.body,'restore-dialog');
        dialog.onclose=()=>dialog.remove();
        const head=node('div',dialog,'split');
        node('h2',head,'','已隐藏的工具');
        button(head,'关闭',()=>dialog.close());
        for(const {id,name} of hidden){
            const row=node('div',dialog,'split');
            node('span',row,'',name);
            const restore=button(row,'恢复',async()=>{
                restore.disabled=true;
                const saved=await api().save_script_setting(id,'hidden',false);
                await this.app.scriptManager.reloadCatalog();
                if(!saved || !this.app.scripts.some(script=>script.id===id)){
                    dialog.close();
                    return notice('无法恢复插件',`请检查「${name}」的文件夹、main.py 和插件配置是否完整，然后刷新重试。`);
                }
                row.remove();
                if(dialog.children.length===1)dialog.close();
                else dialog.querySelector('button').focus();
            });
        }
        if(dialog.children.length===1)node('p',dialog,'','没有隐藏的工具');
        dialog.showModal();
    }
    switchTo(target, fresh=false, settings=false){
        document.querySelector('#app').hidden=!!target;
        this.strip.select(target);
        for(const panel of this.tabs.values())panel.page.hidden=panel!==target;
        if(!target)return;
        const id=target.script.id;
        if(this.resetChecks.has(id)){
            let check=this.resetChecks.get(id);
            if(!check){
                check=api().check_tool(id,'default').finally(()=>this.resetChecks.delete(id));
                this.resetChecks.set(id,check);
            }
            target.configure(settings,check);
        }else if(fresh || settings)target.configure(settings);
        else if(target.started)target.redraw();
    }
    open(script,settings=false,newTab=false){
        let panel;
        if(!newTab)for(const item of this.tabs.values()){
            if(item.script.id!==script.id)continue;
            panel=item;
            break;
        }
        const fresh=!panel;
        if(fresh){
            const tab=node('div',null,'tool-tab');
            const page=node('section',document.querySelector('#panes'),'tool-page');
            const key=this.tabs.has(script.id)?script.id+':'+(++this.serial):script.id;
            panel=new Panel(structuredClone(script),tab,page,key);
            this.tabs.set(key,panel);
            this.strip.attach(panel);
        }
        this.switchTo(panel,fresh,settings);
    }
    async close(panel,fromStrip=false){
        if(panel.busy){
            if(!await ask('停止任务并关闭插件？',`「${panel.script.title || panel.script.name}」正在运行。停止后，未完成的工作将中断。`,'停止并关闭',{risk:true}))return false;
            if(panel.busy)await panel.stop();
            if(panel.busy||panel.closed)return false;
        }
        const chosen=!panel.page.hidden;
        const panels=Array.from(this.tabs.values());
        const at=panels.indexOf(panel);
        panel.destroy();
        this.strip.detach(panel.tab,fromStrip);
        this.tabs.delete(panel.key);
        panel.page.remove();
        if(chosen)this.switchTo(panels[at+1]||panels[at-1]||null);
        return true;
    }
}

