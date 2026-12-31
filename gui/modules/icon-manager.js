/**
 * 图标管理器 - 处理脚本图标的前端显示和管理
 */

import {notice} from '../workspace/navigation/dialogs.js';

export class IconManager {
    constructor(app) {
        this.app = app;
        this.iconsCache = new Map(); // 缓存已加载的图标
    }

    /**
     * 为脚本卡片设置图标
     * @param {HTMLElement} scriptCard - 脚本卡片DOM元素
     * @param {Object} script - 脚本对象
     */
    setScriptIcon(scriptCard, script) {
        const iconContainer = scriptCard.querySelector('.card-icon');
        if (!iconContainer) {
            console.error('找不到图标容器');
            return;
        }

        this.setIcon(iconContainer,script);
    }

    setIcon(iconContainer,script) {
        if (script.icon) {
            // 尝试加载图像图标
            this.loadImageIcon(iconContainer, script.icon, script.name);
        } else {
            iconContainer.innerHTML='<svg aria-hidden="true" width="44" height="44" style="color:#526280;background:#52628010;padding:9px;border-radius:11px" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z"/></svg>';
        }
    }

    /**
     * 加载图像图标
     */
    async loadImageIcon(iconContainer, iconPath, scriptName) {
        try {
            // 同一图标在读取期间也只请求一次。
            if (!this.iconsCache.has(iconPath)) {
                this.iconsCache.set(iconPath, window.pywebview.api.get_icon_as_base64(iconPath));
            }
            const result = await this.iconsCache.get(iconPath);
            if (!result.success) throw Error(result.error);
            const current=iconContainer.firstElementChild;
            if(current?.getAttribute('src')===result.base64_data){
                current.alt=scriptName;
                return;
            }
            const img = new Image();
            img.alt = scriptName;
            img.className = 'script-icon-img';
            img.src = result.base64_data;
            await img.decode();
            iconContainer.replaceChildren(img);
        } catch (error) {
            this.iconsCache.delete(iconPath);
            iconContainer.innerHTML = '<span class="emoji-icon">❌</span>';
            console.error('加载图标时出错:', error);
        }
    }

    /**
     * 直接打开文件选择器选择图标
     */
    async openIconSelector() {
        const input = document.getElementById('edit-script-icon');
        const result = await window.pywebview.api.open_file_dialog();
        if (result.success) input.value = result.file_path;
        else if (result.error !== 'No file selected') await notice('选择图标时发生错误', result.error);
    }
}
