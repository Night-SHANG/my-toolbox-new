import {api,node,button} from './dom.js';
import {setup} from './wizard.js';
import {renderControls} from './controls.js';

import {ask} from './navigation/dialogs.js';

export class Panel {
    constructor(script,tab,page,key=script.id){
        this.key=key;
        Object.assign(this,{script,tab,page,revision:0,controls:new Map(),rules:[],state:{},busy:false});
        const body=node('div',page,'work-body');
        const scroll=node('div',body,'work-scroll');
        const head=node('div',scroll,'split');
        node('h2',head,'',script.title || script.name);
        this.envButton=button(head,'运行环境',()=>this.configure(true));
        const card=node('div',scroll,'work-card');
        this.setupBox=node('div',card,'wizard');
        this.form=node('div',card);
        this.lockTargets=[this.form];
        this.actions=node('div',card,'tools main-actions');
        if(script.kind!=='interactive'){
            const service=script.kind==='service';
            this.run=button(this.actions,script.runLabel || (service?'启动服务':script.kind==='app'?'打开应用':'运行'),
                ()=>this.dispatch('run',null,script.confirm),'primary');
            if(service){
                this.restart=button(this.actions,'重启',async()=>{
                    if(script.confirm && !await ask('重启服务？',script.confirm,'重启',{risk:true}))return;
                    if(!this.busy || await this.stop())await this.dispatch('run');
                });
            }
        }
        this.notice=node('div',card,'tip');
        this.notice.setAttribute('role','status');
        const bar=node('div',body,'split log-head');
        node('h3',bar,'','运行日志');
        this.meter=node('progress',bar);
        this.meter.max=100;
        this.meter.value=0;
        this.meter.hidden=true;
        this.meter.setAttribute('aria-label','运行进度');
        this.status=node('output',bar,'task-state','就绪');
        const tools=node('div',bar,'tools');
        this.cancel=button(tools,'停止',async()=>{
            const token=this.token;
            if(await ask('确定要终止当前正在运行的任务吗？','','终止',{risk:true})
                && this.token===token)await this.stop(true);
        },'stop');
        this.cancel.disabled=true;
        button(tools,'复制',async()=>{
            try{await navigator.clipboard.writeText(this.log.textContent)}
            catch{const r=document.createRange();r.selectNodeContents(this.log);
                const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);document.execCommand('copy')}
        });
        button(tools,'清空',()=>this.log.replaceChildren());
        this.log=node('pre',body,'task-log');
        this.log.setAttribute('role','log');
    }
    configure(manual,check){
        if(check)return setup(this,manual,'',check);
        if(!manual && this.script.ready)return this.activate(this.script.environment);
        return setup(this,manual);
    }
    markReady(value){
        this.script.ready=value;
        const current=window.scriptToolbox?.scripts.find(s=>s.id===this.script.id);
        if(current)current.ready=value;
    }
    setEnvironment(name){
        this.envButton.textContent='运行环境　'+name;
        this.script.environment=name;
        const app=window.scriptToolbox;
        const current=app?.scripts.find(s=>s.id===this.script.id);
        if(current)current.environment=name;
        for(const other of app.desk.tabs.values()){
            if(other.script.id!==this.script.id || other.script.environment===name)continue;
            other.script.environment=name;
            other.envButton.textContent=this.envButton.textContent;
            if(!other.setupBox.hidden)other.selectEnvironment?.(name);
        }
    }
    activate(name){
        this.envButton.disabled=false;
        this.setEnvironment(name);
        this.form.hidden=false;
        this.actions.hidden=!this.run;
        this.setupBox.hidden=true;
        if(!this.started){
            try{renderControls(this)}catch(e){
                for(const control of this.controls.values())control.destroy?.();
                this.controls.clear();
                this.rules.length=0;
                this.form.replaceChildren();
                this.message('无法创建控件 · '+e.message);
                this.actions.hidden=true;
                return;
            }
            // 侧栏在执行时仍可切页，只锁住表单项和操作。
            if(this.form.querySelector('.side-nav'))this.lockTargets=this.form.querySelectorAll('.unit');
            this.rulesByField=new Map();
            for(const rule of this.rules){
                const {showWhen,enableWhen,requiresSelection}=rule.spec;
                const keys=new Set([...Object.keys(showWhen||{}),...Object.keys(enableWhen||{})]);
                if(requiresSelection)keys.add(requiresSelection);
                for(const key of keys){
                    if(!this.rulesByField.has(key))this.rulesByField.set(key,[]);
                    this.rulesByField.get(key).push(rule);
                }
            }
            this.started=true;
            if(this.script.onOpen)Promise.all([...this.controls.values()].map(c=>c.built))
                .then(()=>this.dispatch(this.script.onOpen));
        }
        this.refresh();
        this.redraw();
        if(this.script.refreshMs && this.script.onOpen){
            this.timer=setInterval(()=>{
                if(!this.page.hidden && !this.busy)this.dispatch(this.script.onOpen);
            },Math.max(1000,this.script.refreshMs));
        }
    }
    redraw(){
        if(this.frame)return;
        this.frame=requestAnimationFrame(()=>{
            this.frame=null;
            if(!this.page.hidden)for(const c of this.controls.values())c.redraw?.();
        });
    }
    destroy(){
        this.closed=true;
        cancelAnimationFrame(this.frame);
        clearInterval(this.timer);
        for(const c of this.controls.values())c.destroy?.();
    }
    append(...lines){
        const top=this.log.scrollHeight-this.log.scrollTop-this.log.clientHeight;
        this.log.append(lines.join('\n')+'\n');
        if(top<48 || this.page.hidden)this.log.scrollTop=this.log.scrollHeight;
    }
    message(line){this.notice.textContent=line;this.append(line)}
    refresh(field){
        if(!this.started || !this.rules.length)return;
        const rules=field?this.rulesByField.get(field):this.rules;
        if(!rules)return;
        const match=rule=>!rule || Object.entries(rule).every(([key,v])=>{
            const value=this.controls.get(key)?.read?.();
            const allowed=[].concat(v).map(String);
            return allowed.includes(String(value)) || (Array.isArray(value)&&value.some(x=>allowed.includes(String(x))));
        });
        for(const {box,spec} of rules){
            const hidden=!match(spec.showWhen);
            if(box.hidden&&!hidden)this.redraw();
            if(box.hidden!==hidden)box.hidden=hidden;
            const requires=spec.requiresSelection;
            const disabled=spec.disabled || !match(spec.enableWhen) ||
                (requires && !this.controls.get(requires)?.selected?.().length);
            box.inert=!!disabled || (this.busy && box.classList.contains('unit'));
            box.classList.toggle('inactive',!!disabled);
            if(spec.type==='button')box.firstChild.disabled=!!disabled || this.busy;
        }
    }
    change(spec,row){
        this.refresh(spec.name);
        if(spec.onChange && !this.busy && this.started)this.dispatch(spec.onChange,row,null,spec.name);
    }
    async dispatch(action,row=null,confirmation,event){
        if(this.busy || this.closed || !this.setupBox.hidden)return;
        this.form.querySelector('.field-error')?.remove();
        const values={},selected={};
        const command=this.script.actions?.[action];
        const validate=command?.validate!==false;
        // 命令只读取参数模板和 stdin 引用的控件。回调继续接收完整表单。
        const callback=typeof command==='string' || command?.handler;
        const launch=['app','service'].includes(this.script.kind)?this.script.command:null;
        const args=(command?.args??launch)?.join('\n');
        const parameters=!callback && args==null?new Set(this.script.parameters?.map(p=>p.name)):null;
        for(const [key,c] of this.controls){
            if(validate && !c.box.closest('[inert],[hidden],dialog:not([open])') &&
                (c.valid?.()===false || c.input?.checkValidity()===false ||
                 (c.input?.readOnly && c.input.required && !c.input.value))){
                const reason=c.input?.validationMessage||c.spec.errorMessage||'请检查「'+(c.spec.label||key)+'」';
                const error=node('small',c.box,'field-error',reason);
                error.setAttribute('role','alert');
                for(let el=c.box;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
                c.box.scrollIntoView({block:'nearest'});
                c.input?.focus();
                return;
            }
            if(c.read && (callback || parameters?.has(key) || command?.stdin==='*' || command?.stdin===key ||
                args?.includes('{field:'+key+'}') || args?.includes('{flag:'+key+'}')))values[key]=c.read();
            if(c.selected && (callback || args?.includes('{selected:'+key+'.')))selected[key]=c.selected();
        }
        if(confirmation && !await ask(this.script.title || this.script.name,confirmation,'确认'))return;
        const payload={values,selected,row,event:event||action,state:this.state};
        this.task=this.execute(()=>api().run_tool(this.script.id,action,payload),'运行',command?.progress ?? this.script.progress);
        return this.task;
    }
    async stop(report=false){
        if(!this.busy)return false;
        if(!this.token && this.starting)await this.starting.catch(()=>{});
        if(!this.token)return false;
        this.cancel.disabled=true;
        try{
            const sent=await api().stop_task(this.script.id,this.token);
            if(report)this.append(sent?'终止信号已发送！请稍候查看输出结果。':'没有正在运行的脚本任务。');
            await this.task;
            return true;
        }catch(e){this.message('发送终止信号失败: '+e.message);this.cancel.disabled=!this.busy;return false}
    }
    readImage(path){
        if(!this.busy)return api().read_media(this.script.id,path);
        this.images??=new Map();
        if(!this.images.has(path))this.images.set(path,api().read_media(this.script.id,path));
        return this.images.get(path);
    }
    async handle(kind,value){
        if(kind==='repair'){
            this.markReady(false);
            clearInterval(this.timer);
            this.envButton.textContent='修复运行环境';
            this.message(value);
        }else if(kind==='state')this.state=value;
        else if(kind==='notice')this.message(value);
        else if(kind==='choices'){
            const [key,items]=value;
            const c=this.controls.get(key);
            if(!c?.choices)throw Error('找不到选择框 '+key);
            c.choices(items);
            return true;
        }else if(kind==='set' || kind==='rows'){
            const [key,data,mode]=value;
            const c=this.controls.get(key);
            if(!c?.write)throw Error('找不到控件 '+key);
            await c.write(data,mode);
            return true;
        }
    }
    async execute(start,label,progressEnabled=false){
        if(this.busy)return false;
        this.busy=true;
        this.tab.classList.add('running');
        this.setupBox.inert=this.envButton.disabled=true;
        for(const target of this.lockTargets)target.inert=true;
        if(this.run)this.run.disabled=true;
        if(this.restart)this.restart.disabled=!this.setupBox.hidden;
        this.notice.textContent='';
        this.log.replaceChildren();
        this.status.className='task-state';
        this.meter.hidden=!progressEnabled;
        this.meter.value=0;
        this.status.textContent=label+'中';
        this.append('› '+label+'  '+new Date().toLocaleTimeString('zh-CN'));
        const t=performance.now();
        let state='failed', error=false;
        try{
            this.starting=start();
            const result=await this.starting;
            if(!result.id)throw Error(result.error || '任务启动失败');
            this.token=result.id;
            this.cancel.disabled=false;
            let seq=0;
            do{
                const reply=await api().task_events(this.script.id,result.id,seq);
                this.images=null;
                const lines=[];
                let changed=false, progress;
                for(const [,type,value] of reply.events){
                    if(type==='log'){lines.push(value);continue}
                    if(type==='progress'){progress=value;continue}
                    if(lines.length)this.append(lines.splice(0).join('\n'));
                    try{if(await this.handle(type,value))changed=true}
                    catch(e){error=true;this.message(e.message)}
                }
                if(lines.length)this.append(lines.join('\n'));
                if(progress!==undefined){
                    this.meter.hidden=false;
                    this.meter.value=Number(progress);
                    this.status.textContent=Math.round(this.meter.value)+'%';
                }
                seq=reply.seq;
                state=reply.state;
                if(changed && state==='running')this.refresh();
            }while(state==='running');
            if(error && state==='done')state='failed';
        }catch(e){state='failed';this.message(label==='运行'?'执行脚本时发生错误: '+e.message:e.message)}
        finally{
            this.cancel.disabled=true;
            this.starting=null;
            this.token=null;
            this.images=null;
            this.busy=this.setupBox.inert=this.envButton.disabled=false;
            for(const target of this.lockTargets)target.inert=false;
            if(this.run)this.run.disabled=false;
            if(this.restart)this.restart.disabled=false;
            this.tab.classList.remove('running');
            const ok=state==='done';
            this.meter.value=ok?100:this.meter.value;
            const text=ok?'已完成':state==='cancelled'?'已停止':'失败';
            this.status.textContent=text;
            if(state!=='cancelled')this.status.classList.add(ok?'ok':'bad');
            const outcome=label==='运行' && ok?'... 脚本执行成功 ...':text;
            this.append(outcome+'  '+((performance.now()-t)/1000).toFixed(1)+' 秒');
            this.refresh();
        }
        return state==='done';
    }
}

