import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';

type Resource = 'clubs' | 'branches' | 'seasons' | 'teams' | 'players' | 'memberships';
type Page = 'dashboard' | Resource;
type Row = Record<string, any>;
type Field = { key: string; label: string; type: 'text' | 'date' | 'number' | 'select'; options?: Resource | 'kind'; optional?: boolean };

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  page: Page = 'dashboard';
  resources: Resource[] = ['clubs', 'branches', 'seasons', 'teams', 'players', 'memberships'];
  data: Record<Resource, Row[]> = { clubs: [], branches: [], seasons: [], teams: [], players: [], memberships: [] };
  nav: {id: Page; label: string; icon: string}[] = [
    {id:'dashboard', label:'داشبورد', icon:'grid'},
    {id:'players', label:'بازیکنان', icon:'users'},
    {id:'teams', label:'تیم‌ها', icon:'flag'},
    {id:'memberships', label:'عضویت تیمی', icon:'link'},
    {id:'branches', label:'شعبه‌ها', icon:'building'},
    {id:'seasons', label:'فصل‌های ورزشی', icon:'calendar'},
    {id:'clubs', label:'باشگاه‌ها', icon:'building'}
  ];
  labels: Record<Resource, string> = {clubs:'باشگاه', branches:'شعبه', seasons:'فصل', teams:'تیم', players:'بازیکن', memberships:'عضویت'};
  fields: Record<Resource, Field[]> = {
    clubs: [{key:'name',label:'نام باشگاه',type:'text'}],
    branches: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'name',label:'نام شعبه',type:'text'}],
    seasons: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'name',label:'نام فصل',type:'text'},{key:'start_date',label:'شروع فصل',type:'date'},{key:'end_date',label:'پایان فصل',type:'date'}],
    teams: [{key:'branch',label:'شعبه',type:'select',options:'branches'},{key:'season',label:'فصل',type:'select',options:'seasons'},{key:'name',label:'نام تیم',type:'text'},{key:'age_group',label:'رده سنی',type:'number'}],
    players: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'full_name',label:'نام و نام خانوادگی',type:'text'},{key:'birth_date',label:'تاریخ تولد',type:'date'},{key:'guardian_name',label:'نام ولی',type:'text',optional:true},{key:'guardian_phone',label:'شماره همراه ولی',type:'text',optional:true}],
    memberships: [{key:'player',label:'بازیکن',type:'select',options:'players'},{key:'team',label:'تیم',type:'select',options:'teams'},{key:'start_date',label:'شروع عضویت',type:'date'},{key:'end_date',label:'پایان عضویت',type:'date',optional:true},{key:'kind',label:'نوع عضویت',type:'select',options:'kind'}]
  };
  selectedClub = 0;
  modal: Resource | null = null;
  form: Row = {};
  loading = false;
  saving = false;
  error = '';
  formError = '';
  notice = '';
  private api = '/api/';
  constructor(private http: HttpClient) {}
  ngOnInit() { this.load(); }
  load() {
    this.loading = true; this.error = '';
    const calls = Object.fromEntries(this.resources.map(r => [r, this.http.get<Row[]>(this.api + r + '/')]));
    forkJoin(calls).subscribe({
      next: result => { this.data = result as Record<Resource, Row[]>; this.loading = false; },
      error: () => { this.loading = false; this.error = 'ارتباط با بک‌اند برقرار نشد. اجرای Django را بررسی کنید.'; }
    });
  }
  go(page: Page) { this.page = page; this.notice = ''; }
  get title() { return this.nav.find(n => n.id === this.page)?.label || ''; }
  get currentResource(): Resource { return this.page === 'dashboard' ? 'players' : this.page; }
  get clubName() { return this.data.clubs.find(c => c['id'] === this.selectedClub)?.['name'] || 'همه باشگاه‌ها'; }
  clubOf(r: Resource, row: Row): number {
    if (r === 'clubs') return row['id'];
    if (r === 'teams') return this.data.branches.find(b => b['id'] === row['branch'])?.['club'] || 0;
    if (r === 'memberships') return this.data.players.find(p => p['id'] === row['player'])?.['club'] || 0;
    return row['club'];
  }
  rows(r: Resource): Row[] {
    return this.data[r].filter(row => !this.selectedClub || this.clubOf(r, row) === this.selectedClub);
  }
  get stats() {
    return [
      {label:'بازیکنان', value:this.rows('players').length, icon:'users', caption:'پرونده ثبت‌شده'},
      {label:'تیم‌ها', value:this.rows('teams').length, icon:'flag', caption:'تیم تعریف‌شده'},
      {label:'شعبه‌ها', value:this.rows('branches').length, icon:'building', caption:'شعبه ثبت‌شده'},
      {label:'عضویت‌ها', value:this.rows('memberships').length, icon:'link', caption:'عضویت تیمی'}
    ];
  }
  number(n: number) { return n.toLocaleString('fa-IR'); }
  today = new Intl.DateTimeFormat('fa-IR', {weekday:'long', day:'numeric', month:'long', year:'numeric'}).format(new Date());
  date(value: string) {
    if (!value) return '—';
    return new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium', timeZone:'UTC'}).format(new Date(value + 'T12:00:00Z'));
  }
  nameOf(r: Resource, id: number) {
    const row = this.data[r].find(x => x['id'] === id);
    return row?.['name'] || row?.['full_name'] || '—';
  }
  teamCount(id: number) { return this.data.memberships.filter(m => m['team'] === id).length; }
  open(r: Resource) {
    this.modal = r; this.form = {}; this.formError = '';
    if (this.selectedClub) this.form['club'] = this.selectedClub;
    if (r === 'memberships') this.form['kind'] = 'primary';
  }
  options(f: Field): {value: string | number; label: string}[] {
    if (f.options === 'kind') return [{value:'primary',label:'اصلی'},{value:'guest',label:'مهمان'}];
    if (!f.options) return [];
    return this.rows(f.options).map(x => ({value:x['id'],label:x['name'] || x['full_name']}));
  }
  save() {
    if (!this.modal || this.saving) return;
    const r = this.modal;
    const payload = {...this.form};
    for (const f of this.fields[r]) {
      if (f.optional && !payload[f.key]) delete payload[f.key];
      if (!f.optional && (payload[f.key] === undefined || payload[f.key] === '')) {
        this.formError = 'لطفاً همه فیلدهای ضروری را تکمیل کنید.'; return;
      }
    }
    this.saving = true; this.formError = '';
    this.http.post<Row>(this.api + r + '/', payload).subscribe({
      next: () => { this.saving = false; this.modal = null; this.notice = 'اطلاعات با موفقیت ثبت شد.'; this.page = r; this.load(); },
      error: err => {
        this.saving = false;
        const detail = err.error;
        this.formError = detail && typeof detail === 'object'
          ? Object.values(detail).flat().join(' · ')
          : 'ثبت اطلاعات انجام نشد. دوباره تلاش کنید.';
      }
    });
  }
  display(r: Resource, row: Row, col: string): string {
    if (col === 'club') return this.nameOf('clubs', row[col]);
    if (col === 'branch') return this.nameOf('branches', row[col]);
    if (col === 'season') return this.nameOf('seasons', row[col]);
    if (col === 'kind') return row[col] === 'primary' ? 'اصلی' : 'مهمان';
    if (col.includes('date')) return this.date(row[col]);
    if (col === 'age_group') return 'زیر ' + this.number(row[col]) + ' سال';
    return String(row[col] ?? '—');
  }
  columns: Record<Resource, {key:string; label:string}[]> = {
    clubs: [{key:'name',label:'نام باشگاه'}],
    branches: [{key:'name',label:'نام شعبه'},{key:'club',label:'باشگاه'}],
    seasons: [{key:'name',label:'نام فصل'},{key:'start_date',label:'شروع'},{key:'end_date',label:'پایان'},{key:'club',label:'باشگاه'}],
    teams: [{key:'name',label:'نام تیم'},{key:'age_group',label:'رده سنی'},{key:'branch',label:'شعبه'},{key:'season',label:'فصل'}],
    players: [{key:'full_name',label:'نام بازیکن'},{key:'birth_date',label:'تاریخ تولد'},{key:'guardian_name',label:'نام ولی'},{key:'club',label:'باشگاه'}],
    memberships: [{key:'player_name',label:'بازیکن'},{key:'team_name',label:'تیم'},{key:'kind',label:'نوع عضویت'},{key:'start_date',label:'شروع'}]
  };
}
