import {PrivateDraft} from './private-draft';
import {Component,EventEmitter,Input,Output,OnInit,inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {FormsModule} from '@angular/forms';
import type {Block} from './drills.component';

interface Member {player:number;name:string;status:string}
export interface Rating {scores:Record<string,number>;observations:Record<number,string>;note:string}

@Component({host:{'(input)':'backup?.queue()', '(click)':'backup?.queue()', '(change)':'backup?.queue()'},selector:'session-review',standalone:true,imports:[FormsModule],templateUrl:'./session-review.component.html',
styles:[`
:host{display:grid;grid-template-columns:minmax(180px,23%) minmax(0,1fr);gap:20px;margin-top:12px}
aside{max-height:46vh;overflow:auto;background:#f6f8fc;border-radius:14px;padding:8px}
button,input,textarea{font:inherit;padding:8px;border:1px solid #dfe5ef;border-radius:9px;color:#253659;background:white}
button{cursor:pointer}button:disabled{opacity:.55;cursor:default}
 .commit{position:sticky;bottom:0;padding:8px 0;background:white;z-index:1}
 .expect{background:#f2f6fc;border-radius:12px;padding:10px 12px;color:#294587}
 .expect small{margin:4px 0}
 .rubric>div{background:#f7f9fd;border-radius:12px;padding:7px;text-align:center}
 .rubric button.active{box-shadow:0 2px 6px #2030b733}

aside button,.line{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}
aside button,textarea,input{width:100%;margin:4px 0}
.active{background:#374dd5;color:white;border-color:#374dd5}
.rubric{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:12px 0}
.rubric button{min-width:32px;margin:3px}
small{display:block;color:#546783}
label{display:block;margin-top:10px}
pre{white-space:pre-wrap;font:inherit}
@media(max-width:700px){:host{grid-template-columns:100%}aside{max-height:135px}}
`]})
export class SessionReviewComponent implements OnInit {
 backup?:PrivateDraft;
 ngOnDestroy(){this.backup?.close()}
 @Input() session=0;
 @Input() blocks:Block[]=[];
 @Input() reports:any[]=[];
 @Input() evaluations:any[]=[];
 @Output() recorded=new EventEmitter<any>();
 http=inject(HttpClient);
 roster:Member[]=[];
 selected=0;message='';saving=false;
 @Input() drafts=new Map<number,Rating>();
 axes=[['technical','فنی'],['tactical','تاکتیکی'],['physical','جسمانی'],['teamwork','همکاری']];
 private ratings=new Map<number,any>();
 get result(){return this.ratings.get(this.selected)}
 get player(){return this.roster.find(p=>p.player===this.selected)}
 get draft(){return this.drafts.get(this.selected)!}
 get expected(){return this.blocks.filter(b=>!b.report||this.reports.some(r=>r.id===b.report&&r.player===this.selected))}
 get pending(){return this.roster.filter(p=>!['absent','excused'].includes(p.status)&&!this.done(p.player))}
 done(id:number){return this.ratings.has(id)}
 ngOnInit(){
  for(const entry of this.evaluations)if(entry.session===this.session)this.ratings.set(entry.player,entry);
  this.http.get<{players:Member[]}>('/api/training-sessions/'+this.session+'/attendance/').subscribe({
   next:r=>{this.roster=r.players;this.selected=(this.pending[0]||this.roster[0])?.player;
    for(const p of this.roster)if(!this.drafts.has(p.player))this.drafts.set(p.player,{scores:{},observations:{},note:''});
    this.backup=new PrivateDraft(this.http,'/api/drafts/review/'+this.session+'/',()=>{
      const entries=this.roster.filter(p=>!this.done(p.player)).map(p=>[p.player,this.drafts.get(p.player)!] as const)
       .filter(([,d])=>d.note||Object.keys(d.scores).length||Object.values(d.observations).some(Boolean));
      return entries.length?Object.fromEntries(entries):null;
    },saved=>{
      for(const {player} of this.roster){
        const d=this.drafts.get(player)!;
        const old=saved[player];
        if(!this.done(player)&&old?.scores&&old.observations&&typeof old.note==='string'&&
           !d.note&&!Object.keys(d.scores).length&&!Object.keys(d.observations).length)this.drafts.set(player,old);
      }
    });
    if(!this.selected)this.message='بازیکنی در فهرست این جلسه نیست.';
    else if(!this.pending.length)this.message='بازیکن دیگری برای ارزیابی نمانده است. سوابق و غیبت‌ها را از فهرست ببینید.';},
   error:()=>this.message='دریافت فهرست بازیکنان انجام نشد.'
  });
 }
 group:number[]=[];
 sendGroup(){
   if(this.saving||!this.group.length)return;
   this.saving=true;
   this.http.post<any[]>('/api/group-review/'+this.session+'/',{players:this.group,...this.draft.scores,feedback:this.draft.note}).subscribe({
    next:rows=>{for(const r of rows){this.ratings.set(r.player,r);this.recorded.emit(r)}
      this.group=[];this.saving=false;this.backup?.flush();this.selected=this.pending[0]?.player||this.selected;this.message='ارزیابی گروه ثبت شد.'},
    error:()=>{this.saving=false;this.message='گروه ثبت نشد. حضور و امتیازها را بررسی کنید.'}
   })
 }
 submit(){
  const d=this.draft;
  if(this.saving||this.result||!d||Object.keys(d.scores).length!==4)return;
  const lines=this.expected.filter(b=>d.observations[b.id]?.trim()).map(b=>b.design.title+' — '+d.observations[b.id].trim());
  this.saving=true;
  const who=this.player?.name;
  this.http.post('/api/evaluations/',{session:this.session,player:this.selected,...d.scores,
   feedback:[...lines,d.note.trim()].filter(Boolean).join('\n')}).subscribe({
    next:r=>{this.saving=false;this.ratings.set(this.selected,r);this.backup?.flush();this.recorded.emit(r);this.message='ارزیابی '+who+' ثبت شد.';
     this.selected=this.pending[0]?.player||this.selected},
    error:()=>{this.saving=false;this.message='ثبت نشد. وضعیت حضور و تکراری نبودن ارزیابی را بررسی کنید.'}
   });
 }
}
