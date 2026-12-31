/**
 * 菜单管理模块 - 处理右键菜单的显示和交互
 */
import {ask,notice} from '../workspace/navigation/dialogs.js';

export class MenuManager {
    constructor(app) {
        this.app = app;
        const dismiss = () => {
            document.querySelectorAll('.context-menu').forEach(menu => menu.remove());
        };
        document.addEventListener('click', dismiss);
        document.addEventListener('contextmenu', dismiss, true);
    }

    async showScriptContextMenu(event, script) {
        // 创建右键菜单
        const menu = document.createElement('div');
        menu.className = 'context-menu';
        menu.style.position = 'fixed';
        menu.style.left = event.clientX + 'px';
        menu.style.top = event.clientY + 'px';
        menu.style.zIndex = '1000';
        menu.style.backgroundColor = 'var(--card-bg)';
        menu.style.border = '1px solid var(--border-color)';
        menu.style.borderRadius = '4px';
        menu.style.padding = '4px 0';
        menu.style.boxShadow = '0 2px 10px rgba(0,0,0,0.1)';
        menu.style.minWidth = '180px';

        // 编辑脚本信息
        const editItem = document.createElement('div');
        editItem.className = 'context-menu-item';
        editItem.textContent = '📝 编辑脚本';
        editItem.style.padding = '8px 16px';
        editItem.style.cursor = 'pointer';
        editItem.style.color = 'var(--text-color)';
        editItem.style.borderBottom = '1px solid var(--border-color)';

        editItem.addEventListener('mouseover', () => {
            editItem.style.backgroundColor = 'var(--secondary-bg)';
        });

        editItem.addEventListener('mouseout', () => {
            editItem.style.backgroundColor = '';
        });

        editItem.addEventListener('click', async () => {
            menu.remove();
            this.app.modalManager.showEditScriptModal(script);
        });

        const settings = document.createElement("div");
        settings.className="context-menu-item";
        settings.textContent="⚙️ 配置运行环境";
        settings.style.padding="8px 16px";
        settings.style.cursor="pointer";
        settings.style.borderBottom="1px solid var(--border-color)";
        settings.onmouseenter=()=>settings.style.backgroundColor="var(--secondary-bg)";
        settings.onmouseleave=()=>settings.style.backgroundColor="";
        settings.onclick=()=>{menu.remove(); this.app.desk.open(script,true)};
        menu.append(editItem,settings);

        for (const remove of [false, true]) {
            const item = document.createElement('div');
            item.className = 'context-menu-item';
            item.textContent = remove ? '❌ 删除脚本' : '🔒 从工具箱隐藏';
            Object.assign(item.style, {padding:'8px 16px', cursor:'pointer', color:'var(--text-color)',
                borderBottom:'1px solid var(--border-color)'});
            item.onmouseover = () => item.style.backgroundColor = 'var(--secondary-bg)';
            item.onmouseout = () => item.style.backgroundColor = '';
            item.onclick = async () => {
                menu.remove();
                const action = remove ? '删除' : '隐藏';
                const message = remove ? '此操作不可恢复！'
                    : '隐藏后，可以在首页右上角的「已隐藏」中恢复。';
                const name = script.title || script.name;
                if (!await ask(remove ? `确定要永久删除脚本 "${name}" 吗？` : `隐藏「${name}」？`,
                        message, remove ? '确定' : action, {risk:remove})) return;
                try {
                    const api = window.pywebview.api;
                    const result = remove ? await api.delete_script(script.id) : await api.hide_script(script.id);
                    if (!result.success) return notice(remove?'删除脚本失败':'无法隐藏插件', result.error || '保存配置失败。');
                    await this.app.scriptManager.reloadCatalog();
                } catch (error) {
                    await notice(remove?'删除脚本时发生错误':'无法隐藏插件', error.message);
                }
            };
            menu.appendChild(item);
        }

        // 打开脚本所在文件夹
        const openFolderItem = document.createElement('div');
        openFolderItem.className = 'context-menu-item';
        openFolderItem.textContent = '📁 打开文件夹';
        openFolderItem.style.padding = '8px 16px';
        openFolderItem.style.cursor = 'pointer';
        openFolderItem.style.color = 'var(--text-color)';

        openFolderItem.addEventListener('mouseover', () => {
            openFolderItem.style.backgroundColor = 'var(--secondary-bg)';
        });

        openFolderItem.addEventListener('mouseout', () => {
            openFolderItem.style.backgroundColor = '';
        });

        openFolderItem.addEventListener('click', async () => {
            try {
                const result = await window.pywebview.api.open_script_folder(script.file_path);
                if (!result.success) await notice('打开文件夹失败', result.error);
                menu.remove();
            } catch (error) {
                console.error('打开文件夹失败:', error);
                await notice('打开文件夹失败', error.message);
            }
        });

        menu.appendChild(openFolderItem);

        document.body.appendChild(menu);

        // Adjust position to prevent overflow
        const menuWidth = menu.offsetWidth;
        const menuHeight = menu.offsetHeight;
        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;

        let newLeft = event.clientX;
        let newTop = event.clientY;

        if (event.clientX + menuWidth > windowWidth) {
            newLeft = windowWidth - menuWidth - 5;
        }

        if (event.clientY + menuHeight > windowHeight) {
            newTop = windowHeight - menuHeight - 5;
        }

        menu.style.left = newLeft + 'px';
        menu.style.top = newTop + 'px';


    }

    // 显示分类右键菜单
    async showCategoryContextMenu(event, category) {
        // 创建右键菜单
        const menu = document.createElement('div');
        menu.className = 'context-menu';
        menu.style.position = 'fixed';
        menu.style.left = event.clientX + 'px';
        menu.style.top = event.clientY + 'px';
        menu.style.zIndex = '1000';
        menu.style.backgroundColor = 'var(--card-bg)';
        menu.style.border = '1px solid var(--border-color)';
        menu.style.borderRadius = '4px';
        menu.style.padding = '4px 0';
        menu.style.boxShadow = '0 2px 10px rgba(0,0,0,0.1)';
        menu.style.minWidth = '150px';

        {
            const renameItem = document.createElement('div');
            renameItem.className = 'context-menu-item';
            renameItem.textContent = '✏️ 重命名';
            renameItem.style.padding = '8px 16px';
            renameItem.style.cursor = 'pointer';
            renameItem.style.color = 'var(--text-color)';
            renameItem.style.borderBottom = '1px solid var(--border-color)';

            renameItem.addEventListener('mouseover', () => {
                renameItem.style.backgroundColor = 'var(--secondary-bg)';
            });

            renameItem.addEventListener('mouseout', () => {
                renameItem.style.backgroundColor = '';
            });

            renameItem.addEventListener('click', () => {
                menu.remove();
                this.app.categoryManager.editCategory(category);
            });

            menu.appendChild(renameItem);

            // 添加删除自定义分类选项
            const deleteItem = document.createElement('div');
            deleteItem.className = 'context-menu-item';
            deleteItem.textContent = '❌ 删除';
            deleteItem.style.padding = '8px 16px';
            deleteItem.style.cursor = 'pointer';
            deleteItem.style.color = 'var(--text-color)';

            deleteItem.addEventListener('mouseover', () => {
                deleteItem.style.backgroundColor = 'var(--secondary-bg)';
            });

            deleteItem.addEventListener('mouseout', () => {
                deleteItem.style.backgroundColor = '';
            });

            deleteItem.addEventListener('click', async () => {
                menu.remove();
                if (!await ask(`确定要删除分类 "${category}" 吗？`, '该操作会将分类中的所有脚本移至"未分类"', '确定', {risk:true})) return;
                try {
                    if (!await window.pywebview.api.remove_custom_category(category))
                        return notice('删除分类时发生错误', '保存配置失败。');
                    this.app.currentCategory='all';
                    await this.app.scriptManager.reloadCatalog();
                } catch (error) {
                    await notice('删除分类时发生错误', error.message);
                }
            });

            menu.appendChild(deleteItem);
        }

        document.body.appendChild(menu);

        // Adjust position to prevent overflow
        const menuWidth = menu.offsetWidth;
        const menuHeight = menu.offsetHeight;
        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;

        let newLeft = event.clientX;
        let newTop = event.clientY;

        if (event.clientX + menuWidth > windowWidth) {
            newLeft = windowWidth - menuWidth - 5;
        }

        if (event.clientY + menuHeight > windowHeight) {
            newTop = windowHeight - menuHeight - 5;
        }

        menu.style.left = newLeft + 'px';
        menu.style.top = newTop + 'px';


    }
}
