import {SessionReviewComponent,type Rating} from './session-review.component';
import {of,switchMap,tap} from 'rxjs';
import {Component,Output,EventEmitter,Input,OnInit,inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {FormsModule} from '@angular/forms';
import {PitchComponent} from './pitch.component';
import {blank,examples,Drill,tools,levels,skills,categories} from './drills';

export interface Block {criterion:string;id:number; session:number; title:string; starts:string; design:Drill; minutes:number; phase:number; shared:boolean; report:number|null; goal:string}
@Component({selector:'app-drills',standalone:true,imports:[FormsModule,PitchComponent,SessionReviewComponent],templateUrl:'./drills.component.html',styleUrl:'./drills.component.css'})
export class DrillsComponent implements OnInit{
 @Output() createSession=new EventEmitter<void>();
 @Input() startSession=0;
 @Input() evaluations:any[]=[];
 @Output() attendance=new EventEmitter<any>();
 @Output() evaluated=new EventEmitter<any>();
 stage='plan';
 reviewNotes=new Map<number,Map<number,Rating>>();
 get notes(){
  if(!this.reviewNotes.has(this.session))this.reviewNotes.set(this.session,new Map());
  return this.reviewNotes.get(this.session)!;
 }
 get privateCount(){return this.plan.filter(b=>!b.shared).length}
 selectSession(id:number){
  this.session=id;this.planning=true;this.stage='plan';this.msg='';
  this.choose(this.choice||this.items[0]);
 }
 publish(shared:boolean){
  const targets=this.plan.filter(b=>b.shared!==shared);
  if(!targets.length||this.busy)return;
  this.busy=true;
  this.http.post('/api/plan/'+this.session+'/visibility/',{blocks:targets.map(b=>b.id),shared}).subscribe({
   next:()=>{targets.forEach(b=>b.shared=shared);this.busy=false;
    this.msg=shared?'تمرین‌ها در پنل خانواده‌های مجاز قرار گرفتند.':'نمایش در پنل خانواده متوقف شد.'},
   error:()=>{this.busy=false;this.msg='تغییر انجام نشد. برنامه را دوباره بررسی کنید.';this.load()}
  });
 }
 @Input() sessions:any[]=[];
 @Input() reports:any[]=[];
 @Input() childId=0;
 http=inject(HttpClient);
 copy=(v:any)=>structuredClone(v);
 items:Drill[]=examples; blocks:Block[]=[]; draft?:Drill;
 phases=['گرم کردن','بخش اصلی','سرد کردن'];
 filters=[levels,skills,categories]; choices=['همه سطوح','همه مهارت‌ها','همه دسته‌ها'];
 values=['','','']; query=''; count=0; limit=0; age=''; own=false;
 tools=Object.entries(tools); tool='move'; msg=''; busy=false;
 planning=true; session=0; phase=1; report:number|null=null; shared=false; minutes=10;
 ngOnInit(){
  this.session=this.sessions[0]?.id||0;
  if(this.startSession)this.selectSession(this.startSession);
  if(!this.childId)this.http.get<Drill[]>('/api/drills/').subscribe({next:r=>{this.items=[...r,...examples];if(!this.choice&&!this.draft)this.choose(this.items[0])},error:this.fail});
  this.load();
 }
 fail=()=>{this.busy=false;this.msg='عملیات انجام نشد. باشگاه، عضویت بازیکن و اطلاعات تمرین را بررسی کنید.'};
 load(){
  this.http.get<Block[]>(this.childId?'/api/family/players/'+this.childId+'/plan/':'/api/plan/').subscribe({next:r=>this.blocks=r,error:this.fail});
 }
 get results(){
  return this.items.filter(d=>(!this.own||d.id)&&[d.level,d.skill,d.category].every((v,i)=>!this.values[i]||v===this.values[i])
   &&(!this.count||d.players===this.count)&&(!this.limit||d.minutes<=this.limit)&&d.age.toLowerCase().includes(this.age.toLowerCase())
   &&[d.title,d.steps,d.tips].join(' ').includes(this.query.trim()));
 }
 get current(){return this.sessions.find(s=>s.id===this.session)}
 get plan(){return this.blocks.filter(b=>this.childId||b.session===this.session)}
 get remaining(){return (this.current?.duration_minutes||0)-this.plan.reduce((n,b)=>n+b.minutes,0)}
 get goals(){return this.reports.filter(r=>r.team===this.current?.team&&r.status==='published'&&r.development?.goal)}
 name(id:number|null){return this.reports.find(r=>r.id===id)?.player_name}
 date(v:string){return new Date(v).toLocaleDateString('fa-IR',{timeZone:'Asia/Tehran',hour:'2-digit',minute:'2-digit'})}
 open(d=blank()){
  this.planning=false;this.msg='';this.draft=structuredClone(d);this.minutes=d.minutes;this.report=null;this.shared=false;this.tool='move';
 }
 save(d:Drill){
  this.busy=true;
  this.http.post<Drill>('/api/drills/',d).subscribe({next:r=>{
   this.items=[r,...this.items];this.draft=structuredClone(r);this.minutes=r.minutes;this.busy=false;this.msg='نسخه جدید در کتابخانه باشگاه ذخیره شد.';
  },error:this.fail});
 }
 choice?:Drill;
 fa=(v:number)=>v.toLocaleString('fa-IR');
 reset(){this.values=['','',''];this.query=this.age='';this.count=this.limit=0;this.own=false}
 choose(d?:Drill){
  this.choice=d;this.minutes=d?.minutes??10;this.shared=false;this.report=null;this.msg='';
 }
 planner(d?:Drill){
  this.planning=true;this.stage='plan';
  this.choose(d||this.draft||this.items[0]);
 }
 total(i:number){return this.plan.reduce((n,b)=>n+(b.phase===i?b.minutes:0),0)}
 same(a:Drill,b:Drill){
  const {id,...x}=a,{id:other,...y}=b;
  return Object.keys(x).every(k=>JSON.stringify(x[k as keyof typeof x])===JSON.stringify(y[k as keyof typeof y]));
 }
 get unchanged(){return this.draft?.id&&this.items.some(x=>x.id===this.draft?.id&&this.same(x,this.draft!))}
 add(d:Drill){
  if(this.busy||!this.current||!Number.isInteger(this.minutes)||this.minutes<1||this.minutes>this.remaining)return;
  this.busy=true;
  const data={session:this.session,phase:this.phase,report:this.report,shared:this.shared,minutes:this.minutes};
  const known=this.items.find(x=>x.id&&this.same(x,d));
  const source=known?of(known):this.http.post<Drill>('/api/drills/',d).pipe(tap(r=>{
   this.items=[r,...this.items];
   if(this.choice===d)this.choice=r;
  }));
  source.pipe(switchMap(r=>this.http.post('/api/plan/',{...data,drill:r.id}))).subscribe({
   next:()=>{this.busy=false;this.load();this.msg='«'+d.title+'» به جلسه اضافه شد.';this.shared=false},
   error:e=>{this.busy=false;this.msg=Array.isArray(e.error)?e.error.join(' '):'طرح ذخیره نشد. عنوان، مراحل، نکات و نشانه‌های زمین را بررسی کنید.'}
  });
 }
 dragged?:Block;
 reorder(b:Block,to:number){
  const list=this.plan,from=list.indexOf(b);
  if(this.busy||from<0||from===to||list[to]?.phase!==b.phase)return;
  list.splice(from,1);list.splice(to,0,b);this.busy=true;
  this.http.post('/api/sequence/'+this.session+'/',{ids:list.map(x=>x.id)}).subscribe({
    next:()=>{this.busy=false;this.load()},error:this.fail});
 }
 remove(b:Block){this.http.delete('/api/plan/'+b.id+'/').subscribe({next:()=>this.load(),error:this.fail})}
 animate(sheet:HTMLElement,d:Drill){
  const frames=Array.from(sheet.querySelectorAll('svg'));
  const root=frames[0].cloneNode(false) as SVGSVGElement;
  const n=frames.length;
  frames.forEach((frame,i)=>{
   const layer=frame.cloneNode(true) as SVGSVGElement;
   const timing=(tag:string,attr:string,values:string[])=>{
    const a=document.createElementNS('http://www.w3.org/2000/svg',tag);
    a.setAttribute('attributeName',attr);
    a.setAttribute('dur',1400*n+'ms');
    a.setAttribute('repeatCount','indefinite');
    a.setAttribute('values',values.join(';'));
    return a;
   };
   const show=timing('animate','visibility',frames.map((_,j)=>i===j?'visible':'hidden'));
   show.setAttribute('calcMode','discrete');
   layer.append(show);
   layer.querySelectorAll('g[data-id]').forEach(node=>{
    const id=Number(node.getAttribute('data-id'));
    const m=d.frames[i].find(v=>v.id===id);
    const next=d.frames[i+1]?.find(v=>v.id===id);
    if(!m||!next||['pass','run','shot','zone'].includes(m.kind))return;
    const motion=timing('animateTransform','transform',Array.from({length:n+1},(_,j)=>{
     const pos=j>i?next:m;
     return pos.x+' '+pos.y;
    }));
    motion.setAttribute('type','translate');
    node.append(motion);
   });
   root.append(layer);
  });
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'}));
  a.download='football-drill.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 print(sheet:HTMLElement){
  const w=window.open('','_blank');if(!w){this.msg='اجازه باز شدن پنجره چاپ را فعال کنید.';return}
  const doc=w.document;doc.dir='rtl';doc.title='برگه تمرین فوتبال‌یار';
  const style=doc.createElement('style');
  style.textContent='body{font:15px/1.9 Tahoma,sans-serif;color:#142d40;white-space:pre-line;overflow-wrap:anywhere} article{break-before:page} article:first-child{break-before:auto} svg{width:100%;display:block} app-pitch{display:inline-block;width:47%;margin:1%;break-inside:avoid} app-pitch:only-child{width:95%} h2{color:#155942}';
  doc.head.append(style);doc.body.append(...Array.from(sheet.children,c=>c.cloneNode(true)));w.focus();w.print();
 }
}
