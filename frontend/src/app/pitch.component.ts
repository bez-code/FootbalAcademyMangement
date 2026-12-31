import {Component,Input,OnDestroy} from '@angular/core';
import {Mark} from './drills';

@Component({selector:'app-pitch',standalone:true,styles:['svg{width:100%;display:block;border-radius:12px;user-select:none}'],template:`
<svg viewBox="0 0 600 340" xmlns="http://www.w3.org/2000/svg" [style.touch-action]="tool?'none':'auto'"
 (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="drag=null" (pointercancel)="drag=null">
 <rect width="600" height="340" fill="#146348"/>
 @for(i of [0,100,200,300,400,500]; track i){<rect [attr.x]="i" width="50" height="340" fill="#187052"/>}
 <g fill="none" stroke="#c1efdb" opacity=".58" stroke-width="1.5">
 <rect x="17" y="16" width="566" height="308"/><path d="M300 16V324M17 76H105V264H17M583 76H495V264H583M17 127H50V213H17M583 127H550V213H583"/>
 <circle cx="300" cy="170" r="49"/></g>
 @for(m of shown;track m.id){
 <g [attr.data-id]="m.id" [attr.transform]="'translate('+m.x+' '+m.y+')'" stroke="white" stroke-width="2">
 @switch(m.kind){
 @case('zone'){<rect [attr.x]="min(0,m.ex-m.x)" [attr.y]="min(0,m.ey-m.y)" [attr.width]="abs(m.ex-m.x)" [attr.height]="abs(m.ey-m.y)" fill="#75ceff" fill-opacity=".26" stroke-dasharray="6 4"/>}
 @case('cone'){<path d="M0 -12L11 9H-11Z" fill="#ff972b"/>}
 @case('ball'){<circle r="9" fill="white"/><path d="M0 -6L6 -2L4 5H-4L-6 -2Z" fill="#112639" stroke="none"/>}
 @case('goal'){<rect x="-7" y="-38" width="14" height="76" fill="#eaffff55"/>}
 @default{
 @if(line(m.kind)){
 <g [attr.transform]="'rotate('+angle(m)+')'" [attr.stroke]="m.kind==='shot'?'#ffdb68':'white'">
 <path [attr.d]="'M0 0H'+length(m)+'l-12 -6m12 6l-12 6'" [attr.stroke-dasharray]="m.kind==='run'?'7 4':null" fill="none" stroke-width="3"/>
 </g>
 }@else{
 <circle r="16" [attr.fill]="m.kind==='red'?'#d7364e':m.kind==='blue'?'#245de0':'#b97900'"/>
 <text text-anchor="middle" y="5" font-size="15" font-weight="bold" stroke="none" fill="white">{{m.id}}</text>
 }}
 }
 </g>}
</svg>`})
export class PitchComponent implements OnDestroy{
 @Input() frames:Mark[][]=[[]];
 @Input() tool='';
 index=0; drag:Mark|null=null; preview:Mark[]|null=null;
 timer?:number; min=Math.min; abs=Math.abs;
 get shown(){return this.preview??this.frames[this.index]??[]}
 line(k:string){return ['pass','run','shot'].includes(k)}
 angle(m:Mark){return Math.atan2(m.ey-m.y,m.ex-m.x)*180/Math.PI}
 length(m:Mark){return Math.hypot(m.ex-m.x,m.ey-m.y)}
 point(e:PointerEvent){
  const svg=e.currentTarget as SVGSVGElement;
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
  return {x:Math.max(16,Math.min(584,Math.round(p.x))),y:Math.max(16,Math.min(324,Math.round(p.y)))};
 }
 down(e:PointerEvent){
  if(!this.tool||this.preview)return;
  (e.currentTarget as Element).setPointerCapture(e.pointerId);
  const id=Number((e.target as Element).closest('[data-id]')?.getAttribute('data-id'));
  const i=this.shown.findIndex(m=>m.id===id);
  if(this.tool==='erase'){if(i>=0)this.shown.splice(i,1);return}
  if(this.tool==='move'){this.drag=this.shown[i]??null;return}
  const {x,y}=this.point(e);
  this.drag={id:1+Math.max(0,...this.frames.flat().map(m=>m.id)),kind:this.tool,x,y,ex:x,ey:y};
  this.shown.push(this.drag);
 }
 move(e:PointerEvent){
  const m=this.drag;if(!m)return;
  const {x,y}=this.point(e);
  if(this.tool!=='move'&&(this.line(m.kind)||m.kind==='zone')){m.ex=x;m.ey=y}
  else {m.ex=Math.min(600,Math.max(0,m.ex+x-m.x));m.ey=Math.min(340,Math.max(0,m.ey+y-m.y));m.x=x;m.y=y}
 }
 stop(){clearInterval(this.timer);this.preview=null;this.drag=null}
 ngOnDestroy(){this.stop()}
 play(){
  if(this.preview){this.stop();return}
  const start=performance.now();
  this.timer=window.setInterval(()=>{
   const time=(performance.now()-start)/1400;
   const i=Math.floor(time);
   if(i>=this.frames.length){this.stop();return}
   this.preview=this.frames[i].map(m=>{
    const n=this.frames[i+1]?.find(v=>v.id===m.id);
    return n&&!this.line(m.kind)&&m.kind!=='zone'?{...m,x:m.x+(n.x-m.x)*(time-i),y:m.y+(n.y-m.y)*(time-i)}:m;
   });
  },33);
 }
}
