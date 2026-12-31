/**
 * 脚本管理模块 - 处理脚本的加载、渲染和相关操作
 */
import {notice} from '../workspace/navigation/dialogs.js';

export class ScriptManager {
    constructor(app) {
        this.app = app;
        this.cards = new Map();
    }
    
    async reloadCatalog(manual = false) {
        try {
            const {scripts, categories, unavailable, present, checkOnOpen} = await window.pywebview.api.get_catalog();
            this.app.scripts = scripts;
            const current=new Map(scripts.map(s=>[s.id,s]));
            for (const [id,card] of this.cards) {
                const next=current.get(id);
                if (!next || ['name','title','category','description','icon'].some(k=>next[k]!==card.script[k]))
                    this.cards.delete(id);
                else card.script=next;
            }
            const desk = this.app.desk;
            desk.resetChecks=new Map(checkOnOpen.map(id=>[id,desk.resetChecks.get(id) ?? null]));
            const folders=new Set(present);
            for (const panel of desk.tabs.values()) {
                const script = current.get(panel.script.id);
                if (script) {
                    Object.assign(panel.script, {name:script.name, title:script.title, folder:script.folder,
                        file_path:script.file_path, icon:script.icon, category:script.category});
                    desk.strip.update(panel, script);
                } else if (!panel.busy && !folders.has(panel.script.folder)) await desk.close(panel);
            }
            this.app.categoryManager.renderCategories(categories);
            this.renderScripts();
            if (manual && unavailable.length)
                await notice('部分插件未能加载', '请检查以下插件的 main.py 和插件配置。\n' + unavailable.join('、'));
        } catch (error) {
            console.error('加载工具列表失败:', error);
            if (manual) await notice('加载脚本失败', error.message);
        }
    }

    renderScripts() {
        const grid = document.getElementById('scripts-grid');
        
        if (!document.querySelector('.dragging')) {
            let filteredScripts = this.app.scripts;
            
            // 按分类过滤
            if (this.app.currentCategory !== 'all') {
                filteredScripts = filteredScripts.filter(script => 
                    script.category === this.app.currentCategory
                );
            }
            
            // 按搜索关键词过滤
            if (this.app.searchQuery) {
                filteredScripts = filteredScripts.filter(script => 
                    (script.title||'').toLowerCase().includes(this.app.searchQuery) || script.name.toLowerCase().includes(this.app.searchQuery) ||
                    script.description.toLowerCase().includes(this.app.searchQuery) ||
                    (script.category && script.category.toLowerCase().includes(this.app.searchQuery))
                );
            }
            
            document.getElementById('empty-results').hidden = !this.app.searchQuery || filteredScripts.length > 0;
            const cards = filteredScripts.map(script => {
                if (!this.cards.has(script.id)) this.cards.set(script.id, this.createScriptCard(script));
                return this.cards.get(script.id);
            });
            if (cards.length!==grid.childElementCount || cards.some((card,i)=>card!==grid.children[i]))
                grid.replaceChildren(...cards);
            
            // 启用 SortableJS 拖拽排序
            this.app.dragDropManager.enableScriptDragAndDrop(grid);
        }
    }
    
    createScriptCard(script) {
        const card = document.createElement('div');
        card.className = 'script-card';
        card.script = script;
        card.tabIndex = 0;
        card.role = 'button';
        card.onkeydown = e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                this.app.desk.open(card.script);
            }
        };
        card.dataset.scriptId = script.id; // 添加scriptId数据属性
        
        for (const [name, text] of [['category',script.category || '未分类'],['icon',''],['title',script.title || script.name],['description',script.description || '暂无描述']]) {
            const item = document.createElement('div');
            item.className = 'card-' + name;
            if (name === 'icon') item.id = 'icon-' + script.id;
            item.textContent = item.title = text;
            card.append(item);
        }
        // 设置脚本图标
        this.app.iconManager.setScriptIcon(card, script);
        
        card.addEventListener('click', e => this.app.desk.open(card.script,false,e.ctrlKey));
        card.addEventListener('mousedown', e => {if(e.button===1)e.preventDefault()});
        card.addEventListener('auxclick', e => {if(e.button===1)this.app.desk.open(card.script,false,true)});
        
        // 添加右键菜单以支持脚本管理
        card.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.app.menuManager.showScriptContextMenu(e, card.script);
        });
        
        return card;
    }
    
    updateScriptDisplay(scriptId, updates) {
        // 更新应用中的脚本数据
        const script = this.app.scripts.find(s => s.id === scriptId);
        if (script) {
            Object.assign(script, updates);
            this.cards.delete(scriptId);
        }

        // 重新渲染脚本卡片
        this.renderScripts();
    }

}
