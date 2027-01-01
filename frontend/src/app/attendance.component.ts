import {FyButton} from './button.component';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

type Entry = {attending?:boolean;player:number; name:string; status:string};
type Roster = {session:number; coach_status:string; players:Entry[]};

@Component({
  selector: 'app-attendance',
  standalone: true,
  imports: [FyButton,FormsModule],
  templateUrl: './attendance.component.html',
  styleUrl: './attendance.component.css'
})
export class AttendanceComponent implements OnInit {
  @Input({required:true}) sessionId!: number;
  @Input() title = '';
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<void>();
  roster: Entry[] = [];
  coachStatus = '';
  loading = true;
  saving = false;
  loaded = false;
  error = '';
  statuses = [
    {value:'present', label:'حاضر'}, {value:'late', label:'با تأخیر'},
    {value:'absent', label:'غایب'}, {value:'excused', label:'غیبت موجه'}
  ];
  constructor(private http: HttpClient) {}
  private get url() { return '/api/training-sessions/' + this.sessionId + '/attendance/'; }
  ngOnInit() {
    this.http.get<Roster>(this.url).subscribe({
      next: r => { this.roster = r.players.sort((a,b)=>Number(b.attending===false)-Number(a.attending===false));
        for(const p of this.roster)if(p.attending===false&&!p.status)p.status='excused'; this.coachStatus = r.coach_status; this.loading = false; this.loaded = true; },
      error: () => { this.loading = false; this.error = 'دریافت فهرست جلسه انجام نشد.'; }
    });
  }
  count(value?:boolean){return this.roster.filter(p=>p.attending===value).length.toLocaleString('fa-IR')}
  markAllPresent() {
    for (const player of this.roster) if(player.attending!==false)player.status = 'present';
  }
  save() {
    if (this.saving || this.loading || !this.loaded) return;
    this.saving = true; this.error = '';
    this.http.post<Roster>(this.url, {
      entries: this.roster.filter(r => !!r.status).map(r => ({player:r.player, status:r.status})),
      coach_status: this.coachStatus
    }).subscribe({
      next: () => { this.saving = false; this.saved.emit(); },
      error: () => { this.saving = false; this.error = 'ثبت حضور انجام نشد. وضعیت‌ها را بررسی کنید.'; }
    });
  }
}
