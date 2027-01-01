import {FyButton} from './button.component';
import {PrivateDraft} from './private-draft';
import {PersianDateComponent} from './persian-date.component';
import { Skill, standard } from './player-profile.component';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

export interface Report {
  development?:Record<string,any>; team?:number|null; id:number; team_name?:string; player:number; player_name:string; period_start:string; period_end:string;
  strengths:string; next_steps:string; status:'draft'|'published';
  metrics:{evaluation_count:number; scores:Record<string,number|null>; attendance:Record<string,number>};
}

@Component({host:{'(input)':'backup?.queue()', '(click)':'backup?.queue()', '(change)':'backup?.queue()'},
  selector:'app-report-detail',
  standalone:true,
  imports:[FyButton,PersianDateComponent,FormsModule],
  templateUrl:'./report-detail.component.html',
  styleUrl:'./report-detail.component.css'
})
export class ReportDetailComponent implements OnInit {
 backup?:PrivateDraft;
 ngOnDestroy(){this.backup?.close()}
  @Input({required:true}) report!: Report;
  @Input() familyMode = false;
  @Output() closed = new EventEmitter<void>();
  @Output() changed = new EventEmitter<void>();
  @Input() history: Partial<Report>[] = [];
  plan:Record<string,any> = {};
  tab = 0;
  @Input() definitions:Skill[]=[];
  get records(){return [...standard,...this.definitions.filter(d=>this.editable || this.plan[d.key]!=null)];}
  lower(key:string){return [...standard,...this.definitions].find(t=>t.key===key)?.lower;}
  best(key:string){
    const values=this.history.filter(r=>r.player===this.report.player && r.team===this.report.team &&
      r.status==='published' && r.period_end && r.period_end<this.report.period_end)
      .map(r=>r.development?.[key]).filter(v=>typeof v==='number');
    return values.length ? (this.lower(key)?Math.min(...values):Math.max(...values)) : null;
  }
  improved(key:string){
    const b=this.best(key),v=this.plan[key];
    return b!=null && v!=null && (this.lower(key)?v<b:v>b);
  }
  get clean(){return Object.fromEntries(Object.entries(this.plan).filter(([,v])=>v!=null && v!==''));}
  get editable(){return !this.familyMode && this.report.status==='draft';}
  strengths = '';
  nextSteps = '';
  busy = false;
  error = '';
  scoreLabels = [{key:'technical',label:'فنی'},{key:'tactical',label:'تاکتیکی'},
    {key:'physical',label:'جسمانی'},{key:'teamwork',label:'همکاری'}];
  attendanceLabels = [{key:'present',label:'حاضر'},{key:'late',label:'با تأخیر'},
    {key:'absent',label:'غایب'},{key:'excused',label:'غیبت موجه'}];
  constructor(private http:HttpClient) {}
  ngOnInit(){
    if(!this.familyMode)this.http.get<Skill[]>('/api/skill-tests/').subscribe({
      next:tests=>this.definitions=tests,error:()=>this.error='دریافت آزمون‌های باشگاه انجام نشد.'
    });
    this.sync();
    if(this.editable)this.backup=new PrivateDraft(this.http,'/api/drafts/report/'+this.report.id+'/',
      ()=>this.dirty?{plan:this.plan,strengths:this.strengths,nextSteps:this.nextSteps,base:this.base}:null,
      saved=>{
        if(!this.dirty&&saved.base===this.base&&saved.plan){
          this.plan=saved.plan;this.strengths=saved.strengths;this.nextSteps=saved.nextSteps;
        }
      });
  }
  get focus(){
    const scores=this.report.metrics.scores;
    return this.scoreLabels.filter(a=>scores[a.key]!=null).sort((a,b)=>scores[a.key]!-scores[b.key]!)[0];
  }
  suggest(key:string){
    const choices:Record<string,string[]>={
      technical:['بهبود لمس اول','دو دور دریافت و پاس از میان دروازه مخروطی با هر دو پا','۸ کنترل در مسیر درست از ۱۰ پاس'],
      tactical:['دیدن فضای آزاد','در بازی سه به سه قبل از دریافت، شانه را بررسی کن و به فضای خالی بچرخ','انتخاب مسیر آزاد در ۶ دریافت از ۸ دریافت'],
      physical:['تغییر جهت با تعادل','در گرم‌کردن از بین سه مخروط با سرعت کنترل‌شده تغییر مسیر بده','حفظ تعادل در ۴ تغییر جهت از ۵ حرکت'],
      teamwork:['حمایت از هم‌تیمی','در بازی چهار به دو بعد از پاس، برای دریافت دوباره زاویه بساز','ایجاد خط پاس در ۷ موقعیت از ۱۰ موقعیت']
    };
    const [goal,task,criterion]=choices[key];
    this.plan['goal'] ||= goal;this.nextSteps ||= task;this.plan['criterion'] ||= criterion;
  }
  get base(){return JSON.stringify([this.report.development,this.report.strengths,this.report.next_steps]);}
  sync() { this.plan={...this.report.development}; this.strengths = this.report.strengths; this.nextSteps = this.report.next_steps; }
  number(value:number|null|undefined) { return value == null ? '—' : value.toLocaleString('fa-IR'); }
  date(value:string) {
    return new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
  }
  get dirty() { return JSON.stringify(this.clean)!==JSON.stringify(this.report.development||{}) || this.strengths !== this.report.strengths || this.nextSteps !== this.report.next_steps; }
  save() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/narrative/',
      {strengths:this.strengths,next_steps:this.nextSteps,development:this.clean}).subscribe({
      next:r => { this.report = r; this.sync(); this.backup?.flush(); this.busy = false; },
      error:e => { this.busy = false; this.error = e.error?.detail || 'مقدار رکوردها و تاریخ بازبینی را بررسی کنید.'; }
    });
  }
  refreshMetrics() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/refresh_metrics/',{}).subscribe({
      next:r => { this.report = r; this.sync(); this.backup?.flush(); this.busy = false; },
      error:e => { this.busy = false; this.error = e.error?.detail || 'به‌روزرسانی آمار انجام نشد.'; }
    });
  }
  publish() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/publish/',{}).subscribe({
      next:r => { this.report = r; this.sync(); this.backup?.flush(); this.busy = false; this.changed.emit(); },
      error:e => { this.busy = false; this.error = e.error?.detail || 'انتشار گزارش انجام نشد.'; }
    });
  }
}
