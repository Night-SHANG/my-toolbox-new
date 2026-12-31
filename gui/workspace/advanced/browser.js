import {api,node,button} from '../dom.js';

export function fileExplorer(box,s,p){
    const pathBar=node('div',box,'field');
    button(pathBar,'此电脑',()=>open(''));
    const up=button(pathBar,'上一级',()=>open(folder.parent));
    up.disabled=true;
    const address=node('input',pathBar);
    address.placeholder='此电脑';
    address.setAttribute('aria-label','目录路径');
    address.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();open(address.value.trim())}};
    button(pathBar,'转到',()=>open(address.value.trim()));
    button(pathBar,'浏览',async()=>{
        const result=await api().show_file_dialog({dialog_type:20});
        if(result.error)p.message(result.error);
        else if(result.files?.length)open([].concat(result.files)[0]);
    });
    const pane=node('div',box,'explorer');
    const tree=node('div',pane,'directory-tree');
    const list=node('div',pane,'directory-files');
    const selected=node('output',box,'path-result');
    const isFolder=s.mode==='folder';
    let folder,started=false,request=0;
    const read=()=>selected.value;
    function write(value){
        selected.value=value||'';
        for(const entry of list.children)entry.classList.toggle('chosen',entry.dataset.path===value);
    }
    const load=path=>api().list_directory(p.script.id,path);
    function branches(parent,entries){
        for(const dir of entries.filter(x=>x.folder)){
            const item=node('details',parent);
            const summary=node('summary',item);
            const name=button(summary,dir.name,e=>{e.preventDefault();open(dir.path,false)});
            name.title=dir.path;
            const children=node('div',item);
            item.ontoggle=async()=>{
                if(!item.open||children.childElementCount)return;
                const result=await load(dir.path);
                if(result.error){item.open=false;p.message(result.error);return}
                branches(children,result.entries);
                if(!children.childElementCount)node('small',children,'','无子目录');
            };
        }
    }
    async function open(path,reset=true,first=false){
        const id=++request;
        const result=await load(path);
        if(id!==request||p.closed)return;
        if(result.error){address.value=folder?.path||'';p.message(result.error);return}
        folder=result;
        up.disabled=!folder.path;
        address.value=folder.path;
        if(reset){
            tree.replaceChildren();
            const name=button(tree,folder.path?.split(/[\\/]/).pop()||folder.path||'此电脑',()=>open(result.path,false),'root-folder');
            name.title=folder.path;
            branches(tree,folder.entries);
        }
        list.replaceChildren();
        const rows=document.createDocumentFragment();
        for(const entry of folder.entries){
            const b=button(rows,entry.name,()=>{
                if(entry.folder)return open(entry.path);
                if(read()!==entry.path){write(entry.path);p.change(s)}
            },entry.folder?'folder-row':'file-row');
            b.dataset.path=entry.path;
            b.title=entry.name;
            b.disabled=isFolder&&!entry.folder;
        }
        list.append(rows);
        if(!list.childElementCount)node('small',list,'','空文件夹');
        if(first&&read())write(read());
        else {
            const old=read();
            write(isFolder?folder.path:'');
            if(first&&read()!==old)p.refresh();
            if(!first&&read()!==old)p.change(s);
        }
    }
    return {read,write,valid:()=>!s.required||!!read(),redraw(){
        if(!started&&box.offsetWidth){started=true;open(s.path??'.',true,true)}
    }};
}
