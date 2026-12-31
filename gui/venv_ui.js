import {api,button,node} from './workspace/dom.js';

import {ask,notice} from './workspace/navigation/dialogs.js';

const byId=id=>document.getElementById(id);
const overlay=byId('venv-modal-overlay');
const list=byId('venv-list');
const packages=byId('venv-packages-list');
const title=byId('venv-details-title');
const add=byId('add-dependency-btn');
const progress=byId('progress-modal-overlay');
const log=byId('progress-modal-log');
const host=byId('venv-modal');
let active, envs={}, revision=0;



async function reload(preferred=active,changed,renamed){
    const stamp=++revision;
    try{
        const entries=await api().get_venvs();
        if(stamp!==revision)return;
        envs=entries;
    }
    catch(e){
        if(stamp!==revision)return;
        list.textContent='加载失败: '+e.message;
        await select(null);
        return;
    }
    list.replaceChildren();
    if(changed!==undefined)for(const panel of window.scriptToolbox.desk.tabs.values()){
        if(!panel.setupBox.hidden)panel.syncEnvironments?.(envs,changed,renamed);
    }
    if(!Object.keys(envs).length)list.textContent='未找到环境';
    for(const [name,env] of Object.entries(envs)){
        const item=node('div',list,'venv-item');
        item.dataset.venvName=name;
        item.title=env.path;
        const selectButton=button(item,name,()=>select(name,true),'venv-item-name');
        selectButton.setAttribute('aria-label',name);
        item.onclick=e=>{if(e.target===item)selectButton.click()};
        if(env.editable){
            const tools=node('div',item,'venv-item-actions');
            button(tools,'✏️',async()=>{
                const next=await ask(`重命名环境 "${name}":`,'','保存',{label:'环境名称',value:name});
                if(!next || name===next)return;
                const response=await api().rename_venv(name,next);
                if(!response.success)return notice('重命名失败',response.error);
                for(const panel of window.scriptToolbox.desk.tabs.values()){
                    if(panel.script.environment===name)panel.setEnvironment(next);
                }
                await window.scriptToolbox.scriptManager.reloadCatalog();
                await reload(next,name,next);
                await notice('重命名成功！');
            },'rename-venv-btn').title='重命名';
            tools.append(' ');
            button(tools,'🗑️',async()=>{
                if(!await ask(`确定要删除环境 "${name}" 吗？`,'此操作将永久删除文件夹，且不可恢复！','确定',{risk:true}))return;
                const response=await api().delete_venv(name);
                if(!response.success)return notice('删除失败',response.error);
                const app=window.scriptToolbox;
                for(const id of response.checkOnOpen || [])app.desk.resetChecks.set(id,null);
                for(const panel of app.desk.tabs.values()){
                    if(panel.script.environment!==name)continue;
                    panel.setEnvironment('default');
                    panel.markReady(true);
                }
                for(const script of app.scripts){
                    if(script.environment!==name)continue;
                    script.environment='default';
                    script.ready=true;
                }
                await reload(null,name,'default');
            },'delete-venv-btn').title='删除';
        }
    }
    await select(preferred===null?null:Object.hasOwn(envs,preferred)?preferred:Object.keys(envs)[0]);
}

async function select(name,clicked=false){
    const stamp=++revision;
    const repeat=active===name;
    const scroll=repeat?packages.scrollTop:0;
    active=name;
    const editable=name==='default'||envs[name]?.editable;
    packages.inert=add.disabled=true;
    title.textContent=name?name+(editable?'':' · 只读'):'选择一个环境';
    add.hidden=!editable;
    for(const item of list.children)item.classList.toggle('active',item.dataset.venvName===name);
    if(name && ((clicked && repeat) || !packages.childElementCount))packages.textContent='正在加载依赖包...';
    let result;
    try{
        if(name)result=await api().list_venv_packages(name);
    }catch(e){
        result={success:false,error:e.message};
    }
    if(stamp!==revision)return;
    packages.inert=add.disabled=false;
    if(!name){packages.replaceChildren();return}
    if(!result.success){
        active=null;
        add.hidden=true;
        packages.textContent='加载依赖包失败: '+result.error;
        return;
    }
    packages.replaceChildren();
    for(const pkg of result.packages){
        const el=node('div',packages,'package-item');
        const group=node('div',el);
        node('span',group,'package-name',pkg.name);
        group.append(' ');
        node('span',group,'package-version',pkg.version);
        if(!editable)continue;
        const actions=node('div',el,'package-actions');
        button(actions,'🔄',async()=>{
            if(await ask(`确定要将依赖「${pkg.name}」更新到最新版本吗？`,'','更新'))manage('install',name,pkg.name);
        },'btn-update-pkg').title='更新 '+pkg.name;
        actions.append(' ');
        button(actions,'🗑️',async()=>{
            if(await ask(`确定要在环境 "${name}" 中卸载 "${pkg.name}" 吗？`,'','卸载',{risk:true}))manage('uninstall',name,pkg.name);
        },'btn-delete-pkg').title='卸载 '+pkg.name;
    }
    if(!result.packages.length)packages.textContent='该环境没有安装任何依赖包。';
    packages.scrollTop=scroll;
}

async function manage(operation,name,spec=''){
    if(!name || host.inert)return;
    host.inert=true;
    progress.style.display='flex';
    progress.style.zIndex='20000';
    log.replaceChildren();
    const creating=operation==='create';
    const line=node('pre',log,'operation-log',creating?'正在初始化创建任务...\n':
        `正在${operation==='uninstall'?'卸载':'安装'} ${spec}，请稍候...\n`);
    let cursor=0;
    let stop,autoClose;
    try{
        const job=await api().manage_environment(operation,name,spec);
        if(job.error)throw Error(job.error);
        stop=button(log,'停止',async()=>{
            if(await ask('确定要终止当前正在运行的任务吗？','','终止',{risk:true}) && stop.isConnected)
                await api().stop_task('@environment',job.id);
        },'btn btn-secondary');
        while(true){
            const data=await api().task_events('@environment',job.id,cursor);
            cursor=data.seq;
            for(const [,type,text] of data.events)if(type==='log'){
                if(creating && text.startsWith('✅'))node('span',line,'',text).style.color='lightgreen';
                else line.append(text+'\n');
            }
            line.scrollTop=line.scrollHeight;
            if(data.state!=='running'){
                if(data.state==='done'){
                    if(creating)autoClose=true;
                    else node('span',line,'','✅ 操作完成。').style.color='lightgreen';
                }else if(data.state==='cancelled')line.append('已停止');
                else node('span',line,'',creating?'❌ 创建失败':'❌ 操作失败').style.color='red';
                break;
            }
        }
    }catch(e){node('span',line,'',(creating?'❌ 创建失败: ':'❌ 操作失败: ')+e.message).style.color='red'}
    finally{
        stop?.remove();
        line.scrollTop=line.scrollHeight;
        const close=button(log,'关闭',()=>{
            clearTimeout(timer);
            progress.style.display='none';
            host.inert=false;
            reload(name,name);
        },'btn btn-primary');
        const timer=autoClose?setTimeout(()=>close.click(),2000):null;
    }
}

byId('venv-management-btn').onclick=()=>{
    packages.replaceChildren();
    active=null;
    title.textContent='default';
    add.disabled=true;
    list.replaceChildren();
    overlay.style.display='flex';
    reload('default');
};
function closeManager(){
    ++revision;
    overlay.style.display='none';
}
byId('venv-modal-close').onclick=closeManager;
overlay.addEventListener('click',e=>{if(e.target===overlay && !host.inert)closeManager()});
byId('add-venv-btn').onclick=async()=>manage('create',await ask('请输入新虚拟环境的名称（仅限字母、数字、下划线）:','','创建',{label:'环境名称'}));
add.onclick=async()=>{
    const name=active;
    if(!name)return notice('请先选择一个虚拟环境。');
    const spec=await ask(`为环境 "${name}" 添加依赖：`,'','安装',{label:'请输入包名（例如 requests 或 requests>=2.25.0）'});
    if(spec)manage('install',name,spec);
};

