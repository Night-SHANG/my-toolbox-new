/**
 * 模态框管理模块 - 处理各种模态框的显示和交互
 */
export class ModalManager {
    constructor(app) {
        this.app = app;
    }
    
    hideModal() {
        document.getElementById('modal-overlay').style.display = 'none';
    }
    
    // 显示编辑脚本模态框
    showEditScriptModal(script) {
        const allCategories = Array.from(document.querySelectorAll('#category-list [data-category]'),
            item => item.dataset.category).filter(cat => cat !== 'all');

        // 创建模态框内容
        document.getElementById('modal-title').textContent = `编辑脚本 - ${script.name}`;
        
        const modalBody = document.getElementById('modal-body');
        modalBody.innerHTML = `
            <div class="form-group">
                <label for="edit-script-name" class="form-label">脚本名称</label>
                <input type="text" class="form-input" id="edit-script-name" value="">
            </div>
            <div class="form-group">
                <label for="edit-script-category" class="form-label">分类</label>
                <div style="display: flex; gap: 10px;">
                    <select class="form-select" id="edit-script-category">
                    </select>
                    <input type="text" class="form-input" id="new-category-name" placeholder="输入新分类" style="display: ${!allCategories.includes(script.category) ? 'block' : 'none'};" value="">
                </div>
            </div>
            <div class="form-group">
                <label for="edit-script-icon" class="form-label">自定义图标</label>
                <div style="display: flex; gap: 10px; align-items: center;">
                    <input type="text" class="form-input" id="edit-script-icon" value="" placeholder="点击按钮选择图标">
                    <button id="select-icon-btn" class="btn btn-primary">选择图标</button>
                </div>
            </div>
        `;
        
        document.getElementById('edit-script-name').value=script.title||script.name;
        document.getElementById('edit-script-icon').value=script.icon||'';
        // 添加分类选择变化事件
        const categorySelect = document.getElementById('edit-script-category');
        const newCategoryInput = document.getElementById('new-category-name');
        
        for(const cat of allCategories)categorySelect.add(new Option(cat,cat));
        categorySelect.add(new Option('自定义分类',''));
        categorySelect.value=allCategories.includes(script.category)?script.category:'';
        if(categorySelect.value==='' && script.category!=='未分类')newCategoryInput.value=script.category || '';
        categorySelect.addEventListener('change', function() {
            if (this.value === '') {
                newCategoryInput.style.display = 'block';
            } else {
                newCategoryInput.style.display = 'none';
            }
        });
        
        // 添加选择图标按钮事件
        document.getElementById('select-icon-btn').addEventListener('click', () => {
            this.app.iconManager.openIconSelector();
        });
        
        const executeBtn = document.getElementById('modal-execute');
        executeBtn.textContent = '保存';
        executeBtn.onclick = () => this.app.scriptUpdateManager.saveScriptChanges(script.id, {
            name: document.getElementById('edit-script-name').value.trim(),
            category: categorySelect.value || newCategoryInput.value.trim() || '未分类',
            icon: document.getElementById('edit-script-icon').value.trim()
        });

        // 显示模态框
        document.getElementById('modal-overlay').style.display = 'flex';
    }
}
