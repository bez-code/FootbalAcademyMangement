import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

export interface Report {
  id:number; team_name?:string; player:number; player_name:string; period_start:string; period_end:string;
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
  strengths = '';
  nextSteps = '';
  busy = false;
  error = '';
  scoreLabels = [{key:'technical',label:'فنی'},{key:'tactical',label:'تاکتیکی'},
    {key:'physical',label:'جسمانی'},{key:'teamwork',label:'همکاری'}];
  attendanceLabels = [{key:'present',label:'حاضر'},{key:'late',label:'با تأخیر'},
    {key:'absent',label:'غایب'},{key:'excused',label:'غیبت موجه'}];
  constructor(private http:HttpClient) {}
  ngOnInit() { this.strengths = this.report.strengths; this.nextSteps = this.report.next_steps; }
  number(value:number|null|undefined) { return value == null ? '—' : value.toLocaleString('fa-IR'); }
  date(value:string) {
    return new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
  }
  get dirty() { return this.strengths !== this.report.strengths || this.nextSteps !== this.report.next_steps; }
  save() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/narrative/',
      {strengths:this.strengths,next_steps:this.nextSteps}).subscribe({
      next:r => { this.report = r; this.busy = false; },
      error:e => { this.busy = false; this.error = e.error?.detail || 'ذخیره گزارش انجام نشد.'; }
    });
  }
  refreshMetrics() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/refresh_metrics/',{}).subscribe({
      next:r => { this.report = r; this.busy = false; },
      error:e => { this.busy = false; this.error = e.error?.detail || 'به‌روزرسانی آمار انجام نشد.'; }
    });
  }
  publish() {
    this.busy = true; this.error = '';
    this.http.post<Report>('/api/progress-reports/'+this.report.id+'/publish/',{}).subscribe({
      next:r => { this.report = r; this.busy = false; this.changed.emit(); },
      error:e => { this.busy = false; this.error = e.error?.detail || 'انتشار گزارش انجام نشد.'; }
    });
  }
}
