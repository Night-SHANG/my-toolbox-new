import {node,button} from '../dom.js';

// 取消或 Escape 返回 null，确认返回 true，输入框返回去掉首尾空格的文本。
export function ask(title, message, action, {risk=false,single=false,label,value='',validate}={}){
    const dialog=node('dialog',document.body,'restore-dialog tool-dialog');
    dialog.setAttribute('aria-label',title);
    const form=node('form',dialog);
    const content=node('div',form,'content');
    node('h2',content,'',title);
    if(message){
        node('p',content,'message',message).id='tool-dialog-message';
        dialog.setAttribute('aria-describedby','tool-dialog-message');
    }
    let input,error;
    if(label){
        node('label',content,'',label).htmlFor='tool-dialog-field';
        input=node('input',content,'form-input');
        input.id='tool-dialog-field';
        input.autocomplete='off';
        input.value=value;
        error=node('p',content,'input-error');
        error.id='tool-dialog-error';
        error.setAttribute('role','alert');
        error.hidden=true;
        input.setAttribute('aria-describedby',error.id);
        input.oninput=()=>{
            error.hidden=true;
            input.removeAttribute('aria-invalid');
        };
    }
    const footer=node('div',form,'modal-footer');
    const {promise,resolve}=Promise.withResolvers();
    const finish=value=>{
        dialog.close();
        dialog.remove();
        resolve(value);
    };
    dialog.oncancel=e=>{e.preventDefault();finish(null)};
    const cancel=single?null:button(footer,'取消',()=>finish(null));
    const accept=node('button',footer,risk?'danger':'primary',action);
    const first=input||cancel||accept;
    first.autofocus=true;
    dialog.onkeydown=e=>{
        if(e.key==='Tab' && e.target===(e.shiftKey?first:accept)){
            e.preventDefault();
            (e.shiftKey?accept:first).focus();
        }
    };
    form.onsubmit=e=>{
        e.preventDefault();
        if(input){
            const text=input.value.trim();
            const issue=text?validate?.(text):label.startsWith('请输入')?label:'请输入'+label+'。';
            if(issue){
                error.textContent=issue;
                error.hidden=false;
                input.setAttribute('aria-invalid','true');
                input.focus();
                return;
            }
        }
        finish(input?input.value.trim():true);
    };
    dialog.showModal();
    input?.select();
    return promise;
}

export function notice(title,message){
    return ask(title,message,'知道了',{single:true});
}
