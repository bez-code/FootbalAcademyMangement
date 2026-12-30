import { Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

type Row = Record<string, any>;

@Component({
  selector:'app-notifications', standalone:true, imports:[FormsModule],
  templateUrl:'./notifications.component.html', styleUrl:'./notifications.component.css'
})
export class NotificationsComponent implements OnChanges {
  @Input() clubs: Row[] = [];
  @Input() branches: Row[] = [];
  @Input() teams: Row[] = [];
  @Input() selectedClub = 0;
  clubId = 0;
  teamIds: number[] = [];
  channel = 'sms';
  title = '';
  body = '';
  batches: Row[] = [];
  busy = false;
  error = '';
  notice = '';
  recipients: Row[] | null = null;
  private generation = 0;
  invalidate() {
    this.generation++;
    this.recipients = null;
    this.error = ''; this.notice = '';
  }
  private request = 0;
  constructor(private http:HttpClient) {}
  ngOnChanges() {
    const club = this.selectedClub || (this.clubs.length === 1 ? this.clubs[0]['id'] : 0);
    if (club === this.clubId) return;
    this.invalidate(); this.clubId = club; this.teamIds = []; this.title = ''; this.body = '';
    this.error = ''; this.notice = ''; this.load();
  }
  get clubTeams() {
    const branches = new Set(this.branches.filter(b => b['club'] === this.clubId).map(b => b['id']));
    return this.teams.filter(t => branches.has(t['branch']));
  }
  chooseTeam(id:number, checked:boolean) {
    this.invalidate(); this.teamIds = checked ? [...this.teamIds, id] : this.teamIds.filter(x => x !== id);
  }
  load() {
    const n = ++this.request; this.batches = [];
    if (!this.clubId) return;
    this.http.get<Row[]>('/api/notification-batches/').subscribe({
      next: rows => { if (n === this.request) this.batches = rows.filter(b => b['club'] === this.clubId); },
      error: () => { if (n === this.request) this.error = 'دریافت صف انجام نشد.'; }
    });
  }
  queue() {
    if (this.busy || !this.clubId || !this.teamIds.length) return;
    const preview = this.recipients === null;
    if (!preview && !this.recipients?.length) return;
    const generation = this.generation;
    this.busy = true; this.error = ''; this.notice = '';
    this.http.post<Row[]>('/api/notification-batches/' + (preview ? 'preview/' : ''), {
      club:this.clubId, teams:this.teamIds, channel:this.channel, title:this.title, body:this.body
    }).subscribe({
      next: rows => {
        this.busy = false;
        if (generation !== this.generation) return;
        if (preview) { this.recipients = rows; return; }
        this.invalidate(); this.title = ''; this.body = ''; this.teamIds = [];
        this.notice = 'پیام‌ها در صف آزمایشی قرار گرفتند.'; this.load();
      },
      error: e => { this.busy = false; if (generation === this.generation) this.error = this.message(e); }
    });
  }
  simulate(id:number) {
    if (this.busy) return;
    this.busy = true; this.error = ''; this.notice = '';
    this.http.post('/api/notification-batches/'+id+'/simulate/', {}).subscribe({
      next: () => { this.busy = false; this.notice = 'پردازش آزمایشی انجام شد. پیام واقعی ارسال نشد.'; this.load(); },
      error: e => { this.busy = false; this.error = this.message(e); }
    });
  }
  queued(batch:Row) { return (batch['messages'] || []).filter((m:Row) => m['status'] === 'queued').length; }
  private message(e:any) {
    return e.error && typeof e.error === 'object' ? Object.values(e.error).flat().join(' · ') : 'عملیات انجام نشد.';
  }
}
