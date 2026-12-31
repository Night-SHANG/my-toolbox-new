import {api,node,button} from '../dom.js';
import {multiTimeline} from '../advanced/timeline.js';

export function images(box,s,p){
    const gallery=s.type==='gallery', compare=s.type==='imageCompare', crop=s.type==='imageCrop';
    const stage=node('div',box,gallery?'thumbs':'picture');
    const modal=node('dialog',box,'plugin-modal photo-modal');
    const nav=node('div',modal,'tools');
    const scroll=node('div',modal,'zoom-scroll');
    const large=node('img',scroll);
    let zoom;
    function magnify(factor){
        zoom=Math.min(8,Math.max(.25,zoom*factor));
        large.style.width=(100*zoom)+'%';
    }
    button(nav,'－',()=>magnify(.8));button(nav,'＋',()=>magnify(1.25));
    button(nav,'适应窗口',()=>{zoom=1;magnify(1)});
    button(nav,'关闭',()=>modal.close());
    const controls=node('div',box,'tools picture-tools');
    const region={};
    const update=()=>{
        if(compare)stage.lastChild.style.clipPath='inset(0 '+(100-region.position.value)+'% 0 0)';
        if(crop){
            const {x,y,width,height}=read();
            Object.assign(stage.lastChild.style,{left:x+'%',top:y+'%',width:width+'%',height:height+'%'});
        }
    };
    const read=()=>{
        const value=Object.fromEntries(Object.entries(region).map(([k,v])=>[k,v.valueAsNumber]));
        if(crop){value.width=Math.min(value.width,100-value.x);value.height=Math.min(value.height,100-value.y)}
        return value;
    };
    for(const [k,name,val] of compare?[['position','对比',50]]:crop?
        [['x','左',10],['y','上',10],['width','宽',80],['height','高',80]]:[]){
        const label=node('label',controls,'field',name);
        const slider=region[k]=node('input',label);
        slider.type='range';slider.min=['width','height'].includes(k)?1:0;
        slider.max=['x','y'].includes(k)?99:100;slider.value=val;
        slider.disabled=true;
        slider.oninput=update;slider.onchange=()=>p.change(s);
    }
    const save=crop?button(box,'另存裁剪图',async()=>{
        const img=stage.firstElementChild;
        const {x,y,width,height}=read();
        const canvas=document.createElement('canvas');
        const dx=img.naturalWidth/100,dy=img.naturalHeight/100;
        const left=Math.min(img.naturalWidth-1,Math.round(x*dx));
        const top=Math.min(img.naturalHeight-1,Math.round(y*dy));
        canvas.width=Math.max(1,Math.round((x+width)*dx)-left);
        canvas.height=Math.max(1,Math.round((y+height)*dy)-top);
        canvas.getContext('2d').drawImage(img,left,top,
            canvas.width,canvas.height,0,0,canvas.width,canvas.height);
        const result=await api().save_export('png',canvas.toDataURL().split(',')[1]);
        if(result.error)p.message(result.error);
        if(result.saved)p.message('已保存裁剪图 '+canvas.width+' × '+canvas.height);
    }):null;
    if(save)save.disabled=true;
    return {read:crop?function(){return this.hasMedia?read():null}:undefined,async loadMedia(value,current){
        const paths=value?[].concat(value):[];
        if(!paths.length){
            stage.replaceChildren();
            if(save)save.disabled=true;
            for(const v of Object.values(region))v.disabled=true;
            return;
        }
        const pictures=document.createDocumentFragment();
        if(crop&&paths.length!==1)throw Error('裁剪需要一张图片');
        if(compare&&paths.length!==2)throw Error('对比需要两张图片');
        for(const path of paths){
            const img=node('img',pictures);
            img.alt=String(path).split(/[\\/]/).pop();
            img.src=await p.readImage(path);
            if(!current())return;
            try{await img.decode()}
            catch{throw Error('图片加载失败：'+img.alt)}
            if(!current())return;
            if(!compare&&!crop){
                img.tabIndex=0;img.setAttribute('role','button');
                img.onclick=()=>{large.src=img.src;large.alt=img.alt;zoom=1;magnify(1);modal.showModal()};
                img.onkeydown=e=>{if(e.key==='Enter')img.click()};
            }
        }
        stage.replaceChildren(pictures);
        if(compare)stage.lastChild.className='comparison';
        if(crop)node('div',stage,'crop-region');
        if(save)save.disabled=false;
        for(const v of Object.values(region))v.disabled=false;
        update();
    }};
}

export function waveform(box,s,p){
    const canvas=node('canvas',box,'plot');
    canvas.width=920;canvas.height=152;
    const audio=node('audio',box);
    audio.controls=true;
    const ctx=canvas.getContext('2d');
    const samples=new Float32Array(canvas.width);
    const paint=()=>{
        ctx.clearRect(0,0,canvas.width,canvas.height);
        const cursor=canvas.width*audio.currentTime/audio.duration;
        for(let i=0;i<samples.length;i++){
            ctx.fillStyle=i<cursor?'#235dd7':'#94b4df';
            ctx.fillRect(i,76-samples[i],1,2*samples[i]+1);
        }
    };
    audio.ontimeupdate=paint;
    canvas.onclick=e=>{if(audio.duration)audio.currentTime=audio.duration*e.offsetX/canvas.clientWidth};
    return {async loadMedia(path,current){
        audio.pause();samples.fill(0);paint();
        audio.removeAttribute('src');
        audio.load();
        if(!path)return;
        const src=await api().read_media(p.script.id,path);
        if(!current())return;
        audio.src=src;
        const raw=await (await fetch(audio.src)).arrayBuffer();
        const ac=new OfflineAudioContext(1,1,22050);
        const data=(await ac.decodeAudioData(raw)).getChannelData(0);
        if(!current())return;
        for(let i=0;i<data.length;i++){
            const k=Math.floor(i*samples.length/data.length);
            samples[k]=Math.max(samples[k],Math.abs(data[i])*74);
        }
        paint();
    },destroy:()=>{audio.pause();audio.removeAttribute('src')}};
}

export function timeline(box,s,p){
    if(s.tracks)return multiTimeline(box,s,p);
    const line=node('div',box,'field');
    const input=node('input',line);
    input.type='range';input.min=0;input.max=s.duration||60;input.step=s.step||.1;
    const out=node('output',line);
    const write=v=>{input.value=v;out.value=input.value+' 秒'};
    write(0);
    input.oninput=()=>write(input.value);
    input.onchange=()=>p.change(s);
    const controls=node('div',box,'tools');
    for(const k of s.markers||[])button(controls,k.label,()=>{const old=input.value;write(k.time);if(input.value!==old)p.change(s)});
    return {input,read:()=>input.valueAsNumber,write};
}
