import {node,button,api} from './dom.js';

export function createGrid(parent, spec, panel) {
    if(!parent.closest('[hidden],dialog:not([open]),details:not([open])'))return buildGrid(parent,spec,panel);
    // 未展示的表格仍可作为 Python 动作的输入，首次写入时交给 Tabulator。
    const control={
        built:Promise.resolve(),
        read:()=>spec.rows||[],selected:()=>[],
        redraw(){if(parent.offsetWidth)mount()},
        write(...args){return mount().write(...args)}
    };
    function mount(){
        return Object.assign(control,buildGrid(parent,spec,panel));
    }
    return control;
}

function buildGrid(parent, spec, panel) {
    const top = node('div',parent,'tools');
    const search = node('input',top);
    search.type='search';
    search.placeholder='筛选记录';
    search.setAttribute('aria-label',search.placeholder);
    const count = node('small',top);
    const host = node('div',parent,'data-grid');
    const columns=spec.columns.map(col=>({
        field:col.key, title:col.label || col.key, minWidth:col.minWidth || 90,
        width:col.width, sorter:col.sorter, headerSort:col.sortable !== false,
        headerFilter:col.filter || false,frozen:!!col.frozen,visible:col.visible!==false,
        hozAlign:col.align || 'left',...(col.calc?{bottomCalc:col.calc}:{}),
        ...(col.validator?{validator:col.validator}:{}),
        ...(col.editorParams?{editorParams:col.editorParams}:{}),
        ...(col.formatter==='progress'
            ? {formatter:'progress',formatterParams:{min:0,max:100,color:'#dceaff',legend:v=>v+'%',legendAlign:'center'}}
            : {formatter:'plaintext'}), editor:col.editable ? (col.editor || 'input') : false
    }));
    const multi=!spec.rangeCopy&&spec.selection==='multiple';
    if(multi) columns.unshift({formatter:'rowSelection',titleFormatter:'rowSelection',
        width:45,headerSort:false,hozAlign:'center',titleFormatterParams:{rowRange:'active'}});
    const run=(act,row)=>panel.dispatch(act.action,row.getData(),act.confirm,spec.name);
    if(spec.movableRows)columns.unshift({rowHandle:true,formatter:'handle',width:42,headerSort:false});
    if(spec.buttons?.length) columns.push({
        title:'操作', width:spec.actionsWidth || 175, headerSort:false,
        formatter(cell){
            const actions=node('div',null,'inline');
            for(const item of spec.buttons) {
                const b=button(actions,item.label,e=>{e.stopPropagation();run(item,cell.getRow())},'mini');
                b.dataset.action=item.action;
            }
            return actions;
        }
    });
    const key=spec.key || 'id';
    const branches=spec.type==='tree'?new Map():null;
    const settings=panel.script.gridSettings??={};
    const prefix='grid:'+spec.name+':';
    let ready, initialized=false;
    const table=new Tabulator(host,{
        columns, index:key, data:spec.rows || [], layout:'fitColumns',autoResize:false,
        ...(spec.persist?{
            persistence:{columns:true,sort:true,headerFilter:true},
            persistenceReaderFunc:(_,type)=>settings[prefix+type]??false,
            persistenceWriterFunc:(_,type,data)=>{
                const id=prefix+type;
                if(!initialized||!host.offsetWidth||JSON.stringify(settings[id])===JSON.stringify(data))return;
                settings[id]=data;
                api().save_script_setting(panel.script.id,id,data).then(ok=>{
                    if(!ok)panel.message('表格设置保存失败');
                });
            }
        }:{}),
        ...(spec.rangeCopy?{
            selectableRange:1,selectableRangeAutoFocus:false,clipboard:'copy',
            clipboardCopyRowRange:'range',clipboardCopyStyled:false,
            clipboardCopyConfig:{columnHeaders:false,rowHeaders:false,rowGroups:false,columnCalcs:false},
            editTriggerEvent:'dblclick'
        }:{}),
        movableColumns:!!spec.movableColumns,movableRows:!!spec.movableRows,
        downloadConfig:{columnGroups:false,rowGroups:false,columnCalcs:false},
        ...(spec.groupBy?{groupBy:spec.groupBy,groupHeader:(key,n)=>{
            const label=node('span',null,'',String(key)+' · '+n+' 条');
            return label;
        }}:{}),
        dataTree:spec.type==='tree', dataTreeChildField:'children',
        dataTreeStartExpanded:(row,depth)=>{
            const data=row.getData();
            const initial=Array.isArray(spec.expanded)?spec.expanded[depth]:spec.expanded??!spec.loadChildren;
            if(spec.loadChildren&&data.lazy&&!data.children?.length)return initial;
            return branches.get(data[key])??initial;
        },
        pagination:Boolean(spec.pageSize),paginationSize:spec.pageSize || 15,
        paginationButtonCount:3,placeholder:'暂无数据',maxHeight:spec.height || 365,
        selectableRows:multi ? true : spec.rangeCopy||spec.selection==='none' ? false : 1,
        rowContextMenu:spec.buttons?.map(item=>({label:item.label,action:(_,row)=>run(item,row)})),
        locale:'zh',langs:{zh:{pagination:{first:'首页',last:'末页',prev:'上一页',next:'下一页',
            first_title:'首页',last_title:'末页',prev_title:'上一页',next_title:'下一页',page_title:'页'}}}
    });
    const built=new Promise(resolve=>{ready=resolve});
    const update=()=>{
        count.textContent='共 '+table.getDataCount('active')+' 条'+(spec.rangeCopy?' · 选中区域后 Ctrl+C 复制':' · 已选 '+table.getSelectedRows().length+' 条');
    };
    // 隐藏时宽度为零，不能按这个尺寸重算虚拟行。后台更新后等表格可见再恢复位置。
    let viewport,width,left=0,topOffset=0,position=0,withinRow=0;
    function remember(){
        if(!width||!host.clientWidth)return;
        left=viewport.scrollLeft;
        topOffset=viewport.scrollTop;
        const first=topOffset ? table.getRows('visible')[0] : null;
        position=first?.getPosition?.() || 0;
        withinRow=position ? topOffset-first.getElement().offsetTop : 0;
    }
    function restore(){
        if(!host.clientWidth)return;
        // 虚拟列表重算占位高度后，同一滚动距离可能对应另一行。
        const row=position && position<=table.getDataCount('display') && table.getRowFromPosition(position);
        if(row){
            row.scrollTo('top',true);
            topOffset=row.getElement().offsetTop+withinRow;
        }
        viewport.scrollTo(left,topOffset);
        width=host.clientWidth;
    }
    function redraw(){
        const current=host.clientWidth;
        if(!initialized||!current||current===width)return;
        // 重绘和替换数据时组件会派发归零事件，完成前不记录这些临时位置。
        width=0;
        table.redraw(true);
        restore();
    }
    const resize=new ResizeObserver(()=>{
        if(host.clientWidth&&host.clientWidth!==width)panel.redraw();
    });
    table.on('tableBuilt',()=>{
        initialized=true;
        width=host.clientWidth;
        viewport=host.querySelector('.tabulator-tableholder');
        viewport.addEventListener('scroll',remember);
        resize.observe(host);
        ready();update();
    });
    table.on('rowSelectionChanged',()=>{update();panel.change(spec)});
    table.on('dataFiltered',()=>queueMicrotask(update));
    if(branches){
        table.on('dataTreeRowExpanded',row=>branches.set(row.getIndex(),true));
        table.on('dataTreeRowCollapsed',row=>branches.set(row.getIndex(),false));
    }
    let loading;
    if(spec.loadChildren)table.on('dataTreeRowExpanded',async row=>{
        const item=row.getData();
        if(!item.lazy||item.children?.length||panel.busy)return;
        loading=row;
        await panel.dispatch(spec.loadChildren,item,null,spec.name);
        loading=null;
    });
    table.on('cellEdited',cell=>panel.change(spec,cell.getRow().getData()));
    if(spec.movableRows)table.on('rowMoved',row=>panel.change(spec,row.getData()));
    if(spec.columnPicker){
        const menu=node('details',top);
        node('summary',menu,'','显示列');
        for(const col of spec.columns){
            const label=node('label',menu);
            const input=node('input',label);
            input.type='checkbox';input.checked=col.visible!==false;
            table.on('tableBuilt',()=>input.checked=table.getColumn(col.key).isVisible());
            input.onchange=()=>table.toggleColumn(col.key);
            label.append(col.label||col.key);
        }
    }
    if(spec.export){
        for(const format of ['csv','json']){
            button(top,'导出 '+format.toUpperCase(),async()=>{
                table.download(format,'',{bom:format==='csv'},'active',async content=>{
                    const result=await api().save_export(format,content);
                    if(result.error)panel.message(result.error);
                    else if(result.saved)panel.message('已导出 '+table.getDataCount('active')+' 条');
                });
            });
        }
    }
    if(spec.doubleClick) table.on('rowDblClick',(_,row)=>run({action:spec.doubleClick},row));
    search.oninput=()=>{
        const value=search.value.trim().toLowerCase();
        const contains=row=>spec.columns.some(c=>String(row[c.key]??'').toLowerCase().includes(value))
            || (spec.type==='tree' && row.children?.some(contains));
        if(value)table.setFilter(contains);
        else table.clearFilter();
    };
    return {
        built, read:()=>initialized?table.getData():spec.rows||[], selected:()=>initialized?table.getSelectedData():[],
        async write(data,mode='replace'){
            await built;
            if(!Array.isArray(data)) throw Error('表格需要行数组');
            if(mode==='children'){
                if(!loading)throw Error('请在展开树节点的操作内返回子项');
                await loading.update({children:data.length?data:null,lazy:false});
            }
            else if(mode==='remove') await table.deleteRow(data);
            else {
                const keys=new Set(data.map(r=>r[key]));
                if(data.some(r=>r[key]==null) || keys.size!==data.length)
                    throw Error('每条记录都需要唯一的 '+key);
                if(mode==='upsert') await table.updateOrAddData(data);
                else {
                    const ids=table.getSelectedData().map(r=>r[key]);
                    remember();
                    width=0;
                    // 非分页表格先清除旧的虚拟行占位。分页表格沿用原有的页码保留逻辑。
                    if(spec.pageSize)await table.replaceData(data);
                    else await table.setData(data);
                    let retained=ids.filter(id=>keys.has(id));
                    if(branches && retained.length<ids.length){
                        // Tabulator 按编号只查顶层行，子项需要传行组件。
                        const found=new Map();
                        const wanted=new Set(ids);
                        function collect(rows){
                            for(const row of rows){
                                if(wanted.has(row.getIndex()))found.set(row.getIndex(),row);
                                if(found.size===wanted.size)return;
                                if(row.getData().children?.length)collect(row.getTreeChildren());
                            }
                        }
                        collect(table.getRows());
                        retained=ids.map(id=>found.get(id)).filter(Boolean);
                    }
                    if(retained.length)table.selectRow(retained);
                    restore();
                }
            }
            if(!host.clientWidth)width=0;
            update();
        },
        redraw,
        destroy(){resize.disconnect();table.destroy()}
    };
}
