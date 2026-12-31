import {node,button,api} from '../dom.js';

let fileDropTarget, nextListId=0;

export function fileList(box,s,p){
    const area=node('div',box,'file-drop');
    const id=++nextListId;
    area.id='file-list-'+id;
    const list=node('div',area,'picked-files');
    const read=()=>Array.from(list.children,r=>r.dataset.path);
    const update=()=>p.change(s);
    const pathsInList=new Set();
    function append(paths,notify=true){
        const size=pathsInList.size;
        for(const path of paths){
            if(pathsInList.has(path))continue;
            pathsInList.add(path);
            const row=node('div',list,'field');
            row.dataset.path=path;
            node('span',row,'drag-grip','⠿');
            node('span',row,'picked-path',path).title=path;
            button(row,'上移',()=>{if(row.previousElementSibling){row.previousElementSibling.before(row);update()}});
            button(row,'移除',()=>{pathsInList.delete(path);row.remove();update()});
        }
        if(notify && pathsInList.size!==size)update();
    }
    function write(paths=[]){
        pathsInList.clear();
        list.replaceChildren();
        append(paths,false);
    }
    const controls=node('div',area,'tools');
    button(controls,'选择文件',async()=>{
        const result=await api().show_file_dialog({dialog_type:10,allow_multiple:true,
            ...(s.fileTypes?{file_types:s.fileTypes}:{})});
        if(result.error)p.message(result.error);
        if(result.files?.length)append([].concat(result.files));
    });
    node('small',controls,'','也可以将文件拖到此处');
    const sortable=Sortable.create(list,{handle:'.drag-grip',animation:120,onUpdate:update});
    // 只将外部文件交给 pywebview，避免它在卡片排序时序列化整个窗口。
    if(!fileDropTarget){
        fileDropTarget=node('span',document.body);
        fileDropTarget.id='file-drop-target';
        fileDropTarget.hidden=true;
        api().enable_file_drop().catch(e=>p.message(e.message));
    }
    area.ondragover=e=>{
        if(!e.dataTransfer.types.includes('Files'))return;
        e.preventDefault();
        area.classList.add('over');
    };
    area.ondragleave=()=>area.classList.remove('over');
    area.ondrop=e=>{
        area.classList.remove('over');
        if(!e.dataTransfer.files.length)return;
        e.preventDefault();
        fileDropTarget.dispatchEvent(new DragEvent('drop',{
            dataTransfer:e.dataTransfer,detail:id
        }));
    };
    area.addEventListener('tool-files',e=>append(e.detail));
    return {read,write,valid:()=>!s.required||!!list.childElementCount,destroy:()=>sortable.destroy()};
}
