import {FyButton} from './button.component';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AppComponent } from './app.component';

type Club = {id:number,name:string,role:string,read:string[],write:string[]};
type Profile = {can_link:boolean,username:string,platform:boolean,clubs:Club[]};
type Account = {username:string,role:string,features:string[],teams:number[],children:number[]};
@Component({
  selector:'app-portal', standalone:true, imports:[FyButton,FormsModule,AppComponent],
  templateUrl:'./account.component.html', styleUrl:'./account.component.css'
})
export class AccountComponent {
  profile?:Profile;
  club?:Club;
  accounts:Account[]=[];
  teams:{id:number,name:string,branch_name:string,season_name:string}[]=[];
  toggleFeature(id:string){
    const set=new Set(this.form.features);
    if(set.has(id))set.delete(id);else set.add(id);
    this.form.features=[...set];
  }
  toggleTeam(id:number,checked:boolean) {
    this.form.teams=checked ? [...this.form.teams,id] : this.form.teams.filter(x=>x!==id);
  }
  players:{id:number,full_name:string}[]=[];
  roles:Record<string,string>={manager:'مدیر باشگاه',staff:'کارمند',family:'خانواده یا بازیکن'};
  options = [{id:'members',name:'مدیریت اعضا'},{id:'training',name:'مربی تیم · تمرین و گزارش'},
    {id:'finance',name:'امور مالی'},{id:'feed',name:'فید آموزشی'},{id:'notify',name:'اطلاع‌رسانی'}];
  loginName=''; password=''; query=''; error=''; managing=false; busy=false;
  form:Account={username:'',role:'staff',features:[],teams:[],children:[]};
  constructor(private http:HttpClient) {
    http.get<Profile>('/api/session/').subscribe({next:p=>{
      this.profile=p;
      this.club=p.clubs?.find(c=>String(c.id)===sessionStorage.getItem('club'));
      if (!this.club && p.clubs?.length===1) {
        this.club=p.clubs[0];sessionStorage.setItem('club',String(this.club.id));
      }
    },error:()=>this.error='اتصال به سرور برقرار نشد.'});
  }
  select(id:string) { sessionStorage.setItem('club',id); location.reload(); }
  savedName='';
  get existing(){return this.accounts.some(a=>a.username===this.form.username.trim())}
  fail=(e:any)=>{
    this.busy=false;
    const data=e.error;
    this.error=!e.status?'ارتباط برقرار نشد. اتصال را بررسی و دوباره تلاش کنید.':
      e.status===403?'اجازه این تغییر را ندارید. برای تغییر دسترسی خودتان از مدیر دیگری کمک بگیرید.':
      data?.username?'نام کاربری را با ۳ تا ۱۰۰ حرف انگلیسی، عدد یا نشانه‌های مجاز وارد کنید.':
      data?.password?'رمزی با حداقل ۱۲ نویسه وارد کنید.':
      (Array.isArray(data)?data[0]:data?.detail)||'درخواست انجام نشد. صفحه را تازه کنید و دوباره تلاش کنید.';
  };

  mobile=false; phone=''; code=''; sent=false; local=false; linkPassword='';
  switchMode(){
    this.mobile=!this.mobile; this.error=''; this.code=''; this.sent=false;
    this.password=''; this.linkPassword='';
  }
  otp(resend=false){
    if(this.busy) return;
    this.error='';this.busy=true;
    const verify=this.sent && !resend;
    const payload=verify ? {phone:this.phone,code:this.code} : {phone:this.phone,password:this.linkPassword};
    this.http.post<{local:boolean}>('/api/mobile/'+(verify?'verify':'request')+'/',payload).subscribe({
      next:r=>{
        if(verify){ location.reload();return; }
        this.busy=false;this.local=r.local;this.sent=true;this.code='';
      },
      error:e=>{
        this.fail(e);
        if(e.status===429)this.error='تعداد درخواست‌ها زیاد است. برای ارسال مجدد حداقل یک دقیقه صبر کنید.';
      }
    });
  }
  session(logout=false) {
    this.busy=true;
    this.http.post('/api/session/',logout?{logout:true}:{username:this.loginName,password:this.password})
      .subscribe({next:()=>this.select(''),error:this.fail});
  }
  get matching(){return this.accounts.filter(a=>a.username.toLowerCase().includes(this.query.trim().toLowerCase()))}
  edit(a?:Account) {
    this.savedName='';this.error=''; this.password='';
    this.form=a?structuredClone(a):{username:'',role:'staff',features:[],teams:[],children:[]};
  }
  manage() {
    this.managing=!this.managing;this.edit();
    if (!this.managing) return;
    this.http.get<Account[]>('/api/accounts/').subscribe({next:r=>this.accounts=r,error:this.fail});
    this.http.get<typeof this.teams>('/api/teams/').subscribe({next:r=>this.teams=r,error:this.fail});
    this.http.get<typeof this.players>('/api/players/').subscribe({next:r=>this.players=r,error:this.fail});
  }
  save(remove=false) {
    if(remove && !confirm('دسترسی این حساب به همین باشگاه قطع شود؟')) return;
    if(!remove && !this.existing && this.password && this.password.length<12){
      this.error='رمز حساب جدید باید حداقل ۱۲ نویسه باشد.';return;
    }
    this.error='';
    this.busy=true;
    const body={...this.form,role:remove?'remove':this.form.role,password:this.existing||remove?undefined:this.password||undefined};
    this.http.post<Account[]>('/api/accounts/',body).subscribe({next:r=>{
      this.accounts=r;this.busy=false;this.edit();this.savedName=body.username;
    },error:this.fail});
  }
}
