export function node(tag, parent, cls='', text='') {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (text !== '') element.textContent = text;
    parent?.append(element);
    return element;
}

export function button(parent,label,action,cls='') {
    const element = node('button',parent,cls,label);
    element.type = 'button';
    element.onclick = action;
    return element;
}

export const api = () => window.pywebview.api;

export function options(select, choices, value) {
    select.replaceChildren();
    for (const item of choices) {
        const opt = new Option(item.label ?? item.value ?? item,item.value ?? item);
        select.add(opt);
    }
    if (value != null) select.value = value;
}

