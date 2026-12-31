/**
 * 脚本工具箱 - 应用入口和初始化
 */
import { ScriptManager } from './script-manager.js';
import { CategoryManager } from './category-manager.js';
import { ModalManager } from './modal-manager.js';
import { MenuManager } from './menu-manager.js';
import { DragDropManager } from './drag-drop-manager.js';
import { Desk } from '../workspace/desk.js';
import { ScriptUpdateManager } from './script-update-manager.js';
import { IconManager } from './icon-manager.js';

export class ScriptToolbox {
    constructor() {
        this.scriptManager = new ScriptManager(this);
        this.categoryManager = new CategoryManager(this);
        this.modalManager = new ModalManager(this);
        this.menuManager = new MenuManager(this);
        this.dragDropManager = new DragDropManager(this);
        this.iconManager = new IconManager(this);
        this.desk = new Desk(this);
        this.scriptUpdateManager = new ScriptUpdateManager(this);
        
        this.scripts = [];
        this.currentCategory = 'all';
        this.searchQuery = '';
        this.selectedScript = null;
        
        this.setupEventListeners();
        this.scriptManager.reloadCatalog();
    }

    setupEventListeners() {
        const search = document.getElementById('search-input');
        const clear = document.getElementById('clear-search');
        const filter = () => {
            clear.hidden = !search.value;
            const query = search.value.trim().toLowerCase();
            if (this.searchQuery === query) return;
            this.searchQuery = query;
            this.scriptManager.renderScripts();
        };
        search.addEventListener('input', e => {
            if (!e.isComposing) filter();
        });
        search.addEventListener('compositionend', filter);
        clear.onclick = () => {
            search.value = '';
            filter();
            search.focus();
        };
        document.addEventListener('keydown', e => {
            if (e.defaultPrevented || e.isComposing || document.getElementById('app').hidden) return;
            const find = e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f';
            if (!find && e.key !== 'Escape') return;
            if (document.querySelector('dialog[open],.context-menu') ||
                Array.from(document.querySelectorAll('.modal-overlay')).some(el => el.offsetWidth)) return;
            if (find) {
                e.preventDefault();
                this.desk.strip.menu(false);
                search.focus();
                search.select();
            } else if (search.value) clear.click();
        });
        
        // 刷新按钮
        document.getElementById('refresh-btn').addEventListener('click', () => this.scriptManager.reloadCatalog(true));

        // 添加分类按钮
        document.getElementById('add-category-btn').addEventListener('click', () => {
            this.categoryManager.editCategory();
        });
        
        // 模态框相关事件 - 现在在使用模态框时动态绑定事件
        document.getElementById('modal-close').addEventListener('click', () => {
            this.modalManager.hideModal();
        });
        
        document.getElementById('modal-cancel').addEventListener('click', () => {
            this.modalManager.hideModal();
        });
        
    }

    switchCategory(category) {
        // 更新分类选中状态
        document.querySelectorAll('.category-item').forEach(item => {
            item.classList.toggle('active', item.dataset.category === category);
        });
        
        this.currentCategory = category;
        this.scriptManager.renderScripts();
    }
    
}

document.addEventListener('DOMContentLoaded', () => {
    const start = () => { window.scriptToolbox = new ScriptToolbox(); };
    if (window.pywebview?.api?.get_catalog) start();
    else window.addEventListener('pywebviewready', start, {once:true});
});
