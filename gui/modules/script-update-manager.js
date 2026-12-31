/**
 * 脚本更新管理模块 - 处理脚本信息更新和用户偏好设置
 */
import {notice} from '../workspace/navigation/dialogs.js';

export class ScriptUpdateManager {
    constructor(app) {
        this.app = app;
    }

    async saveScriptChanges(scriptId, changes) {
        try {
            const script = this.app.scripts.find(s => s.id === scriptId);
            const metadata = {};
            if (changes.category !== script.category) metadata.category = changes.category;
            if (changes.icon !== (script.icon || '')) metadata.icon = changes.icon;
            if (changes.name && changes.name !== (script.title || script.name)) metadata.name = changes.name;
            if (!Object.keys(metadata).length) return this.app.modalManager.hideModal();
            const result = await window.pywebview.api.update_script_metadata(scriptId, metadata);
            if (!result.success) return notice(metadata.name!==undefined?'重命名脚本失败':'保存脚本信息时发生错误', result.error);
            await this.app.scriptManager.reloadCatalog();
            this.app.modalManager.hideModal();

        } catch (error) {
            console.error('保存脚本更改失败:', error);
            await notice('保存脚本信息时发生错误', error.message);
        }
    }
}
