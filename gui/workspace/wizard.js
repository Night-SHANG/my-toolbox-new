import {node,button,options,api} from './dom.js';

import {ask} from './navigation/dialogs.js';

export async function setup(panel,manual,retry='',check=null){
    if(panel.busy)return;
    const {script,form,setupBox:box,actions}=panel;
    const generation=++panel.revision;
    const stale=()=>panel.closed || generation!==panel.revision;
    const content=document.createDocumentFragment();
    clearInterval(panel.timer);
    panel.envButton.disabled=true;
    if(!panel.started)actions.hidden=true;
    box.parentElement.inert=true;
    node('h3',content,'','环境与依赖');
    try{
        const current=script.environment;
        let report;
        if(check){
            try{report=await check}
            catch(e){report={error:e.message}}
            if(stale())return;
            if(report.ready && !manual){
                box.parentElement.inert=false;
                return panel.activate(current);
            }
        }
        let envs=await api().get_venvs();
        if(stale())return;
        const label=node('label',content,'form-label','运行环境');
        const row=node('div',content,'tools');
        const picker=node('select',row,'form-select');
        label.htmlFor=picker.id='env-'+panel.key;
        const initial=retry || (envs[current] && (manual || current==='default' || envs[current].editable)?current:'');
        const name=node('input',row);
        name.setAttribute('aria-label','环境名称');
        const footer=node('div',content,'tools');
        const list=node('div',content,'packages');
        list.setAttribute('role','status');
        const summary=node('p',list);
        const results=node('div',list);
        let serial=0;
        const detect=button(footer,'检测依赖',async()=>{
            const selected=picker.value,stamp=++serial;
            detect.disabled=true;
            install.hidden=results.hidden=true;
            summary.className='';
            summary.textContent='正在检测...';
            let info;
            try{info=await api().check_tool(script.id,selected)}
            catch(e){info={error:e.message}}
            if(stamp!==serial || stale())return;
            detect.disabled=false;
            showReport(info,selected);
        },'btn btn-secondary');
        const showReport=(info,selected)=>{
            if(selected===script.environment && info.ready)panel.markReady(true);
            if(info.error){
                summary.className='bad';
                summary.textContent='检测失败: '+info.error;
                return;
            }
            const empty=!info.packages.length;
            summary.className=empty?'no-dependencies':'';
            summary.textContent=empty?'✅ 该脚本无需额外依赖。':'';
            results.replaceChildren();
            for(const p of info.packages){
                const icon=p.state==='已安装'?'✅':p.state==='未安装'?'❌':'⚠️';
                const line=node('div',results,'',icon+' '+p.spec+' ');
                node('span',line,'','(状态: '+p.state+', 当前: '+(p.version||'N/A')+')');
            }
            results.hidden=false;
            const editable=selected==='default'||envs[selected].editable;
            install.hidden=info.ready || !editable || info.packages.some(p=>p.state==='无效需求');
            if(!info.ready && !editable)node('p',results,'pending','请选择可编辑的插件环境或新建环境。');
        };
        const install=button(footer,'一键安装',async()=>{
            const selected=picker.value;
            if(!await ask(`确定要将依赖安装到虚拟环境「${selected}」吗？`,'','安装'))return;
            panel.task=panel.execute(()=>api().install_tool(script.id,selected),'安装依赖');
            if(await panel.task && !stale()){
                panel.markReady(true);
                install.hidden=true;
                results.replaceChildren();
                summary.className='no-dependencies';
                summary.textContent='✅ 操作完成。';
            }
        },'btn btn-primary');
        const create=button(footer,'创建虚拟环境',async()=>{
            const selected=name.value.trim();
            if(!selected){
                name.setAttribute('aria-invalid','true');
                summary.className='bad';
                summary.textContent='请输入环境名称。';
                return name.focus();
            }
            panel.task=panel.execute(()=>api().create_tool_env(script.id,selected),'创建环境');
            if(await panel.task && !stale())await setup(panel,true,selected);
        },'btn btn-primary');
        name.oninput=()=>{
            name.removeAttribute('aria-invalid');
            summary.className='';
            summary.textContent='';
        };
        button(footer,'返回',()=>{
            ++serial;
            panel.activate(script.environment);
        },'btn btn-secondary');
        const showSelection=()=>{
            ++serial;
            name.hidden=create.hidden=!!picker.value;
            detect.hidden=!picker.value;
            detect.disabled=false;
            install.hidden=true;
            name.removeAttribute('aria-invalid');
            results.replaceChildren();
            summary.className='';
            summary.textContent='';
        };
        picker.onchange=async()=>{
            showSelection();
            const selected=picker.value;
            if(!selected || selected===script.environment)return;
            box.inert=true;
            try{
                await api().bind_tool(script.id,selected);
                if(stale())return;
                panel.setEnvironment(selected);
                panel.markReady(true);
                panel.notice.textContent='';
            }catch(e){
                picker.value=script.environment;
                showSelection();
                panel.message(e.message);
            }finally{box.inert=false}
        };
        panel.selectEnvironment=value=>{
            if(Object.hasOwn(envs,value)){
                picker.value=value;
                showSelection();
            }
        };
        panel.syncEnvironments=(entries,changed,renamed)=>{
            envs=entries;
            const selected=changed===undefined?initial:picker.value;
            const target=renamed && selected===changed?renamed:
                changed===script.environment?script.environment:selected;
            options(picker,[{label:'新建虚拟环境',value:''},...Object.keys(entries)],Object.hasOwn(entries,target)?target:'');
            if(changed===undefined || selected===changed || selected!==picker.value)showSelection();
        };
        panel.syncEnvironments(envs);
        if(report)showReport(report,current);
        if(retry){
            await picker.onchange();
            if(stale())return;
            for(const other of window.scriptToolbox.desk.tabs.values()){
                if(other!==panel && !other.setupBox.hidden)other.syncEnvironments?.(envs,retry);
            }
        }
    }catch(e){
        if(stale())return;
        panel.message(e.message);
        content.replaceChildren();
        node('h3',content,'','加载环境失败');
        button(content,'重试',()=>setup(panel,true));
    }
    if(stale())return;
    box.parentElement.inert=false;
    box.replaceChildren(content);
    box.hidden=false;
    form.hidden=actions.hidden=panel.meter.hidden=true;
}

