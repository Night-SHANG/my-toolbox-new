/**
 * 拖拽管理模块 - 基于 SortableJS 实现丝滑的拖拽排序
 */
import {notice} from '../workspace/navigation/dialogs.js';

export class DragDropManager {
    constructor(app) {
        this.app = app;
        this.scriptSortable = null;   // 脚本网格的 Sortable 实例
        this.categorySortable = null; // 分类列表的 Sortable 实例
    }

    /**
     * 启用脚本卡片拖拽排序功能（基于 SortableJS）
     */
    enableScriptDragAndDrop(grid) {
        if (this.scriptSortable) return;

        this.scriptSortable = new Sortable(grid, {
            animation: 200,           // 拖拽动画时长（毫秒）
            easing: 'cubic-bezier(0.25, 1, 0.5, 1)', // 缓动函数
            ghostClass: 'placeholder', // 占位符样式类
            dragClass: 'dragging',     // 被拖拽元素的样式类
            delay: 100,                // 延迟触发拖拽，防止误触
            delayOnTouchOnly: true,    // 仅触摸设备启用延迟

            // 拖拽结束时：更新前端数据 + 保存到后端
            onEnd: (evt) => {
                // 强制清除所有残留的 dragging 样式，防止卡片歪斜
                document.querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
                if (evt.oldIndex === evt.newIndex) return;
                // 从当前 DOM 顺序重建脚本数组
                this.syncScriptsFromDOM(grid);
                // 保存新排序到后端
                this.saveScriptOrder(grid);
            }
        });
    }

    /**
     * 启用分类拖拽排序功能（基于 SortableJS）
     */
    enableCategoryDragAndDrop(categoryList) {
        if (this.categorySortable) return;

        this.categorySortable = new Sortable(categoryList, {
            animation: 200,
            easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
            ghostClass: 'placeholder',
            dragClass: 'dragging',

            // 过滤器：禁止拖动"全部脚本"分类项
            filter: '[data-category="all"]',

            // 拖拽结束时保存分类顺序
            onEnd: (evt) => {
                // 强制清除所有残留的 dragging 样式
                document.querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
                // 确保"全部脚本"始终在最顶部
                if (evt.oldIndex === evt.newIndex) return;
                const allItem = categoryList.querySelector('[data-category="all"]');
                if (allItem && allItem !== categoryList.firstChild) {
                    categoryList.insertBefore(allItem, categoryList.firstChild);
                }
                this.saveCategoryOrder(categoryList);
            }
        });
    }

    /**
     * 根据 DOM 中卡片的当前顺序，同步更新 app.scripts 数组
     */
    syncScriptsFromDOM(grid) {
        const cardIds = Array.from(grid.querySelectorAll('.script-card'))
            .map(card => card.dataset.scriptId);

        const byId = new Map(this.app.scripts.map(script => [script.id, script]));
        const visible = new Set(cardIds);
        let i = 0;
        this.app.scripts = this.app.scripts.map(script =>
            visible.has(script.id) ? byId.get(cardIds[i++]) : script);
    }

    /**
     * 保存脚本顺序到后端
     */
    async saveScriptOrder(grid) {
        const scriptCards = grid.querySelectorAll('.script-card');
        const scriptOrder = Array.from(scriptCards).map(card => card.dataset.scriptId);

        try {
            if (!await window.pywebview.api.save_script_order(scriptOrder)) throw Error('排序保存失败');
        } catch (error) {
            await this.app.scriptManager.reloadCatalog();
            await notice('保存脚本顺序失败', error.message);
        }
    }

    /**
     * 保存分类顺序到后端
     */
    async saveCategoryOrder(categoryList) {
        const categoryItems = categoryList.querySelectorAll('.category-item');
        let categoryOrder = Array.from(categoryItems)
            .map(item => item.dataset.category)
            .filter(category => category !== 'all'); // 过滤掉 "all" 分类

        try {
            if (!await window.pywebview.api.save_category_order(categoryOrder)) throw Error('排序保存失败');
        } catch (error) {
            await this.app.categoryManager.loadCategories();
            await notice('保存分类顺序失败', error.message);
        }
    }
}
