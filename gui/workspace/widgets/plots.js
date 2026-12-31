import {node} from '../dom.js';

const palette=['#285ed1','#13a28e','#e69a35','#8766c9','#dd6273','#4984a1'];

export function plot(box,s){
    const canvas=node('canvas',box,'plot');
    canvas.width=760;canvas.height=248;
    const ctx=canvas.getContext('2d');
    const legend=node('div',box,'tools plot-key');
    return {write(rows){
        ctx.clearRect(0,0,760,248);
        legend.replaceChildren();
        if(!rows?.length){legend.textContent='暂无数据';return}
        const values=rows.map(r=>Number(r.value??r.y));
        const lo=Math.min(0,...values),hi=Math.max(0,...values);
        const y=v=>222-198*(v-lo)/(hi-lo||1);
        const total=values.reduce((a,b)=>a+Math.max(b,0),0);
        const step=680/rows.length;
        const spread=rows.map((r,i)=>r.x??i);
        const left=Math.min(...spread),right=Math.max(...spread);
        const pie=s.type==='pieChart';
        let angle=-Math.PI/2;
        if(!pie){
            ctx.font='23px "Microsoft YaHei UI"';ctx.textAlign='right';
            for(let j=0;j<=4;j++){
                const v=lo+(hi-lo||1)*j/4;
                ctx.fillStyle='#dbe4f1';ctx.fillRect(56,y(v),684,1);
                ctx.fillStyle='#465b76';ctx.fillText(+v.toFixed(2),48,y(v)+5,42);
            }
        }
        let previous;
        rows.forEach((row,i)=>{
            const color=palette[s.type==='lineChart'?0:i%palette.length];
            const value=values[i];
            const label=row.label??row.x??i+1;
            ctx.fillStyle=ctx.strokeStyle=color;
            if(pie){
                const end=angle+2*Math.PI*Math.max(0,value)/(total||1);
                ctx.beginPath();ctx.moveTo(380,124);ctx.arc(380,124,115,angle,end);
                ctx.closePath();ctx.fill();angle=end;
            }else{
                const x=s.type==='scatterChart'?60+676*(spread[i]-left)/(right-left||1):56+step*(i+.5);
                if(s.type==='barChart'){
                    const width=Math.min(72,step*.64);
                    ctx.fillRect(x-width/2,y(0),width,y(value)-y(0));
                }else{
                    if(s.type==='lineChart'&&previous){
                        ctx.beginPath();ctx.lineWidth=3;
                        ctx.moveTo(...previous);ctx.lineTo(x,y(value));ctx.stroke();
                    }
                    previous=[x,y(value)];
                    ctx.beginPath();ctx.arc(...previous,5,0,Math.PI*2);ctx.fill();
                }
                ctx.textAlign='center';ctx.fillStyle='#465b76';
                ctx.fillText(s.type==='scatterChart'?spread[i]:label,x,244,Math.min(130,step*.9));
            }
            const item=node('span',legend,'',label+'  '+value);
            item.style.borderColor=color;
        });
    }};
}
