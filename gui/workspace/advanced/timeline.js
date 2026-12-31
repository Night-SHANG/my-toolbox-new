import {node,button} from '../dom.js';

export function multiTimeline(box,s,p){
    const duration=s.duration||60,step=s.step||.1;
    const tools=node('div',box,'split');
    const current=node('output',tools);
    const zoomBar=node('div',tools,'tools');
    const scroll=node('div',box,'sequence');
    const labels=node('div',scroll,'track-names');
    const sheet=node('div',scroll,'track-sheet');
    const input=node('input',sheet);
    Object.assign(input,{type:'range',min:0,max:duration,step});
    input.setAttribute('aria-label','播放位置');
    const head=node('div',sheet,'playhead');
    const percent=t=>(t*100/duration)+'%';
    let tracks,zoom=1;
    function seek(time){
        input.value=time;
        current.value=input.value+' / '+duration+' 秒';
        head.style.left=percent(input.valueAsNumber);
    }
    input.oninput=()=>seek(input.value);
    input.onchange=()=>p.change(s);
    function scale(factor){
        zoom=Math.min(16,Math.max(1,zoom*factor));
        sheet.style.width='calc((100% - var(--name)) * '+zoom+')';
        minus.disabled=zoom===1;plus.disabled=zoom===16;
        size.value=zoom*100+'%';
        scroll.scrollLeft=sheet.clientWidth*input.valueAsNumber/duration-sheet.clientWidth/(2*zoom);
    }
    const minus=button(zoomBar,'−',()=>scale(.5)),size=node('output',zoomBar);
    const plus=button(zoomBar,'＋',()=>scale(2));
    minus.setAttribute('aria-label','缩小时间轴');plus.setAttribute('aria-label','放大时间轴');
    scale(1);
    function draw(){
        labels.replaceChildren();
        for(const old of sheet.querySelectorAll('.lane'))old.remove();
        for(const track of tracks){
            node('span',labels,'',track.label);
            const lane=node('div',sheet,'lane');
            for(const clip of track.clips){
                const bar=node('button',lane,'clip',clip.label);
                bar.type='button';bar.style.width=percent(clip.duration);
                function place(t){
                    clip.start=Number(Math.max(0,Math.min(t,duration-clip.duration)).toFixed(6));
                    bar.style.left=percent(clip.start);
                    bar.title=clip.label+' · '+clip.start+' 秒 · 时长 '+clip.duration+' 秒';
                    bar.setAttribute('aria-label',bar.title);
                }
                place(clip.start);
                bar.onkeydown=e=>{
                    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
                    e.preventDefault();
                    const start=clip.start;
                    place(start+(e.key==='ArrowLeft'?-step:step));
                    if(start!==clip.start)p.change(s);
                };
                bar.onpointerdown=e=>{
                    if(e.button!==0)return;
                    const start=clip.start,offset=e.clientX;
                    bar.setPointerCapture(e.pointerId);
                    bar.onpointermove=m=>{
                        const delta=(m.clientX-offset)*duration/lane.clientWidth;
                        place(start+Math.round(delta/step)*step);
                        current.value=clip.label+' · '+clip.start+' 秒';
                    };
                    bar.onlostpointercapture=()=>{
                        bar.onpointermove=null;
                        seek(input.value);
                        if(start!==clip.start)p.change(s);
                    };
                    bar.onpointercancel=()=>place(start);
                };
            }
        }
    }
    const write=v=>{
        seek(v?.time??v??0);
        if(!tracks||v?.tracks){
            tracks=structuredClone(v?.tracks??s.tracks);
            draw();
        }
    };
    write(0);
    for(const k of s.markers||[])button(zoomBar,k.label,()=>{const old=input.value;seek(k.time);if(input.value!==old)p.change(s)});
    return {input,read:()=>({time:input.valueAsNumber,tracks}),write};
}
