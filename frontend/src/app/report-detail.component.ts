import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

export interface Report {
  development?:Record<string,any>; team?:number|null; id:number; team_name?:string; player:number; player_name:string; period_start:string; period_end:string;
  strengths:string; next_steps:string; status:'draft'|'published';
  metrics:{evaluation_count:number; scores:Record<string,number|null>; attendance:Record<string,number>};
}

@Component({
  selector:'app-report-detail',
  standalone:true,
  imports:[FormsModule],
  templateUrl:'./report-detail.component.html',
  styleUrl:'./report-detail.component.css'
})
export class ReportDetailComponent implements OnInit {
  @Input({required:true}) report!: Report;
  @Input() familyMode = false;
  @Output() closed = new EventEmitter<void>();
  @Output() changed = new EventEmitter<void>();
  @Input() history: Partial<Report>[] = [];
  plan:Record<string,any> = {};
  tab = 0;
  records = [
    {key:'sprint20', label:'دوی ۲۰ متر', unit:'ثانیه', max:999.99},
    {key:'juggling', label:'روپایی پیوسته', unit:'ضربه', max:99999},
    {key:'controls', label:'کنترل صحیح', unit:'از ۱۰ پاس', max:10}
  ];
  best(key:string){
    const values=this.history.filter(r=>r.player===this.report.player && r.team===this.report.team &&
      r.status==='published' && r.period_end && r.period_end<this.report.period_end)
      .map(r=>r.development?.[key]).filter(v=>typeof v==='number');
    return values.length ? (key==='sprint20'?Math.min(...values):Math.max(...values)) : null;
  }
  improved(key:string){
    const b=this.best(key),v=this.plan[key];
    return b!=null && v!=null && (key==='sprint20'?v<b:v>b);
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
  ngOnInit() { this.plan={...this.report.development}; this.strengths = this.report.strengths; this.nextSteps = this.report.next_steps; }
  number(value:number|null|undefined) { return value == null ? '—' : value.toLocaleString('fa-IR'); }
  date(value:string) {
    return new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
  }
  get dirty() { return JSON.stringify(this.clean)!==JSON.stringify(this.report.development||{}) || this.strengths !== this.report.strengths || this.nextSteps !== this.report.next_steps; }
  save() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/narrative/',
      {strengths:this.strengths,next_steps:this.nextSteps,development:this.clean}).subscribe({
      next:r => { this.report = r; this.ngOnInit(); this.busy = false; },
      error:e => { this.busy = false; this.error = e.error?.detail || 'مقدار رکوردها و تاریخ بازبینی را بررسی کنید.'; }
    });
  }
  refreshMetrics() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/refresh_metrics/',{}).subscribe({
      next:r => { this.report = r; this.ngOnInit(); this.busy = false; },
      error:e => { this.busy = false; this.error = e.error?.detail || 'به‌روزرسانی آمار انجام نشد.'; }
    });
  }
  publish() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/publish/',{}).subscribe({
      next:r => { this.report = r; this.ngOnInit(); this.busy = false; this.changed.emit(); },
      error:e => { this.busy = false; this.error = e.error?.detail || 'انتشار گزارش انجام نشد.'; }
    });
  }
}
