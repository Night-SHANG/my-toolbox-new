/**
 * 分类管理模块 - 处理分类的加载、渲染和相关操作
 */
import {ask,notice} from '../workspace/navigation/dialogs.js';

export class CategoryManager {
    constructor(app) {
        this.app = app;
    }
    
    async loadCategories() {
        try {
            // 后端按保存的顺序返回当前可见分类。
            const orderedCategories = await window.pywebview.api.get_category_order();
            
            // 直接使用这个列表进行渲染
            this.renderCategories(orderedCategories);
        } catch (error) {
            console.error('加载分类失败:', error);
        }
    }
    
    renderCategories(categories) {
        const categoryList = document.getElementById('category-list');
        
        // 检查是否正在拖拽分类，如果是，保存当前拖拽元素的引用，然后重新渲染
        const draggingElement = document.querySelector('.dragging');
        if (!draggingElement) {
            const visible=['all',...categories.filter(c=>c!=='未分类' && c!=='收藏夹')];
            if (!visible.includes(this.app.currentCategory)) this.app.currentCategory='all';
            if (visible.length===categoryList.childElementCount &&
                visible.every((c,i)=>categoryList.children[i].dataset.category===c)){
                for(const el of categoryList.children)
                    el.classList.toggle('active',el.dataset.category===this.app.currentCategory);
                return;
            }
            categoryList.innerHTML = '';
            
            // 添加"全部"分类
            const allCategory = document.createElement('div');
            allCategory.className = 'category-item';
            allCategory.classList.toggle('active', this.app.currentCategory === 'all');
            allCategory.textContent = '全部工具';
            allCategory.dataset.category = 'all';
            allCategory.addEventListener('click', () => {
                this.app.switchCategory('all');
            });
            categoryList.appendChild(allCategory);
            
            // 自动分类和手动分类共用同一个侧栏。
            visible.slice(1).forEach(category => {
                
                const categoryItem = document.createElement('div');
                categoryItem.className = 'category-item';
                categoryItem.classList.toggle('active', this.app.currentCategory === category);
                categoryItem.draggable = true; // 启用拖拽
                
                categoryItem.textContent = category;
                categoryItem.dataset.category = category;
                categoryItem.addEventListener('click', () => {
                    this.app.switchCategory(category);
                });
                
                // 添加右键菜单以支持分类管理
                categoryItem.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    this.app.menuManager.showCategoryContextMenu(e, category);
                });
                
                categoryList.appendChild(categoryItem);
            });
            
            // 启用 SortableJS 拖拽排序
            this.app.dragDropManager.enableCategoryDragAndDrop(categoryList);
        }
    }
    
    async editCategory(category='') {
        const name = await ask('请输入新的分类名称:', '', category ? '保存' : '创建', {
            label: '分类名称', value: category,
            validate(text) {
                if (['all', '全部工具', '未分类', '收藏夹'].includes(text))
                    return '该名称已被工具箱保留，请换一个名称。';
                if (text !== category && Array.from(document.querySelectorAll('.category-item')).some(item => item.dataset.category === text))
                    return '该分类已存在，请换一个名称。';
            }
        });
        if (!name || name === category) return;
        const api = window.pywebview.api;
        try {
            const saved = category ? await api.rename_custom_category(category, name) : await api.add_custom_category(name);
            if (!saved) return notice(category?'重命名分类失败':'添加分类失败或分类已存在', '保存配置失败。');
            if (!category) return this.loadCategories();
            if (this.app.currentCategory === category) this.app.currentCategory = name;
            await this.app.scriptManager.reloadCatalog();
        } catch (error) {
            await notice(category?'重命名分类时发生错误':'添加分类失败', error.message);
        }
    }
}
