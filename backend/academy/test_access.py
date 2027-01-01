from django.test import TestCase
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from .models import Club, ClubAccess, Player, ProgressReport, ClubExpense, Branch, Coach


class AccessTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.a, self.b = [Club.objects.create(name=x) for x in "AB"]
        from .models import Team, Season
        self.branch = Branch.objects.create(club=self.a, name='North')
        self.season = Season.objects.create(club=self.a, name='S', start_date='2026-01-01', end_date='2026-12-31')
        self.team = Team.objects.create(branch=self.branch, season=self.season, name='A', age_group=12)
        self.u = User.objects.create_user("manager")
        self.grant = ClubAccess.objects.create(user=self.u, club=self.a, role="manager")
        self.api.force_authenticate(self.u)
        self.api.credentials(HTTP_X_CLUB=str(self.a.pk))
        self.players = [Player.objects.create(club=c, full_name=str(i), birth_date="2014-01-01")
                        for i,c in enumerate([self.a,self.a,self.b])]

    def post(self, url, **data):
        return self.api.post('/api/'+url+'/', data, format='json')

    def test_denies_anonymous_missing_and_unassigned(self):
        self.assertEqual(APIClient().get('/api/players/').status_code,403)
        for value in ['',str(self.b.pk),'bad']:
            self.api.credentials(HTTP_X_CLUB=value)
            self.assertEqual(self.api.get('/api/players/').status_code,403)
        self.assertEqual(self.post('clubs',name='C').status_code,403)

    def test_lists_summaries_and_foreign_keys(self):
        self.assertEqual(len(self.api.get('/api/players/').json()),2)
        self.assertEqual(self.api.get('/api/summary/').json()['players'],2)
        ClubExpense.objects.create(club=self.b,title='test',category='test',paid_on='2026-01-01',amount=10)
        self.assertEqual(self.api.get('/api/finance-summary/').json()['expenses'],0)
        self.assertEqual(self.post('branches',club=self.b.pk,name='wrong').status_code,400)
        self.assertEqual(self.post('branches',club=self.a.pk,name='right').status_code,201)
        self.assertEqual(Branch.objects.count(),2)
        coach = Coach.objects.create(club=self.b,name='other')
        self.assertEqual(self.post('expenses',club=self.a.pk,title='x',category='x',amount=1,
                                   paid_on='2026-04-02',coach=coach.pk).status_code,400)

    def test_separate_roles_and_revocation(self):
        grant=ClubAccess.objects.create(user=self.u,club=self.b,role='staff',features=['finance'])
        self.api.credentials(HTTP_X_CLUB=str(self.b.pk))
        self.assertEqual(self.api.get('/api/finance-summary/').status_code,200)
        for path in ('accounts','training-sessions','feed-posts','notification-batches'):
            self.assertEqual(self.api.get('/api/'+path+'/').status_code,403)
        self.assertEqual(self.post('players').status_code,403)
        self.assertNotIn('guardian_phone',self.api.get('/api/players/').json()[0])
        grant.delete()
        self.assertEqual(self.api.get('/api/finance-summary/').status_code,403)

    def test_family_reports_and_actions(self):
        self.grant.role='family'
        self.grant.save()
        self.grant.children.add(self.players[0])
        for p in self.players:
            for status in ('draft','published'):
                ProgressReport.objects.create(player=p,status=status,period_start='2026-01-01',period_end='2026-01-31')
            rows=self.api.get('/api/family-reports/',{'player':p.pk}).json()
            self.assertEqual(len(rows),int(p==self.players[0]))
        self.assertEqual(len(self.api.get('/api/players/').json()),1)
        self.assertEqual(self.api.get('/api/progress-reports/').status_code,403)
        self.assertEqual(self.api.get('/api/finance-summary/').status_code,403)
        self.grant.role='manager'
        self.grant.save()
        other=ProgressReport.objects.filter(player=self.players[-1]).first()
        self.assertEqual(self.post(f'progress-reports/{other.id}/publish').status_code,404)

    def test_manage_accounts_without_resetting_another_clubs_user(self):
        other=User.objects.create_user('other')
        ClubAccess.objects.create(user=other,club=self.b,role='manager')
        self.assertEqual(self.post('accounts',username='other',role='staff',password='fictional-long-pass').status_code,400)
        self.assertEqual(self.post('accounts',username='other',role='family',children=[self.players[-1].pk]).status_code,400)
        self.assertEqual(self.post('accounts',username='other',role='staff',features=['training'],teams=[self.team.pk]).status_code,200)
        self.assertEqual(self.post('accounts',username='manager',role='remove').status_code,403)
        self.assertEqual(self.post('accounts',username='other',role='remove').status_code,200)
        self.assertEqual(ClubAccess.objects.get(user=other).club,self.b)

    def test_session_csrf_and_logout(self):
        self.assertEqual(self.post('accounts',username='newuser',role='staff',features=['finance'],
                                   password='fictional-long-pass').status_code,200)
        c=APIClient(enforce_csrf_checks=True)
        url='/api/session/'
        payload={'username':'newuser','password':'fictional-long-pass'}
        self.assertEqual(c.post(url,payload).status_code,403)
        c.get(url)
        result=c.post(url,payload,HTTP_X_CSRFTOKEN=c.cookies['csrftoken'].value)
        self.assertEqual(result.status_code,200,result.content)
        self.assertIn('invoices',result.json()['clubs'][0]['write'])
        c.credentials(HTTP_X_CLUB=str(self.a.pk))
        self.assertEqual(c.get('/api/invoices/').status_code,200)
        self.assertEqual(c.post(url,{'logout':True},format='json',HTTP_X_CSRFTOKEN=c.cookies['csrftoken'].value).status_code,200)
        self.assertEqual(c.get('/api/invoices/').status_code,403)

    def test_staff_cannot_grant_access_or_use_foreign_team(self):
        from .models import Team, Season, NotificationBatch
        self.grant.role = 'staff'
        self.grant.features = ['notify']
        self.grant.save()
        self.assertEqual(self.post('accounts',username='manager',role='manager').status_code,403)
        branch = Branch.objects.create(club=self.b,name='South')
        season = Season.objects.create(club=self.b,name='Season',start_date='2026-01-01',end_date='2026-12-31')
        team = Team.objects.create(branch=branch,season=season,name='Team',age_group=12)
        for endpoint in ['notification-batches','notification-batches/preview']:
            result = self.post(endpoint,club=self.a.pk,teams=[team.pk],channel='sms',title='test',body='sample')
            self.assertEqual(result.status_code,400)
        self.assertFalse(NotificationBatch.objects.exists())
        self.assertEqual([t['id'] for t in self.api.get('/api/teams/').json()],[self.team.id])
        self.assertEqual(self.post('teams').status_code,403)

    def test_manager_changes_feature_set_without_new_login(self):
        staff = User.objects.create_user('assistant')
        client = APIClient()
        client.force_authenticate(staff)
        client.credentials(HTTP_X_CLUB=str(self.a.pk))
        for feature in ['training','finance']:
            self.assertEqual(self.post('accounts',username='assistant',role='staff',features=[feature],teams=[self.team.pk]).status_code,200)
            self.assertEqual(client.get('/api/training-sessions/').status_code,200 if feature=='training' else 403)
            self.assertEqual(client.get('/api/payments/').status_code,200 if feature=='finance' else 403)

    def test_manager_must_assign_valid_teams(self):
        from .models import Team, Season
        branch = Branch.objects.create(club=self.b,name='South')
        season = Season.objects.create(club=self.b,name='S',start_date='2026-01-01',end_date='2026-12-31')
        foreign = Team.objects.create(branch=branch,season=season,name='Other',age_group=12)
        for teams, features in [([],['training']),([foreign.id],['training']),
                                ([self.team.id],['training','members']),([self.team.id],['training','finance'])]:
            self.assertEqual(self.post('accounts',username='invalid',role='staff',teams=teams,
                features=features,password='fictional-long-pass').status_code,400)
        self.assertFalse(User.objects.filter(username='invalid').exists())

    def coach_setup(self):
        from .models import Team, Membership, TrainingSession
        from django.utils import timezone
        south = Branch.objects.create(club=self.a,name='South')
        second = Team.objects.create(branch=self.branch,season=self.season,name='B',age_group=12)
        third = Team.objects.create(branch=south,season=self.season,name='C',age_group=12)
        self.coach = Coach.objects.create(club=self.a,name='Coach')
        self.sessions = []
        for team in (self.team,second,third):
            Membership.objects.create(team=team,player=self.players[0],start_date='2020-01-01')
            self.sessions.append(TrainingSession.objects.create(team=team,coach=self.coach,
                title=team.name,starts_at=timezone.now()))
        Membership.objects.create(team=third,player=self.players[1],start_date='2020-01-01')
        self.grant.role='staff'
        self.grant.features=['training','feed','notify']
        self.grant.save()
        self.grant.teams.set([self.team])
        return second,third

    def test_coach_team_scope_and_reassignment(self):
        second,third=self.coach_setup()
        for resource,pk in [('branches',self.branch.id),('teams',self.team.id),
                            ('players',self.players[0].id),('training-sessions',self.sessions[0].id)]:
            self.assertEqual([x['id'] for x in self.api.get('/api/'+resource+'/').json()],[pk])
        self.assertEqual(len(self.api.get('/api/memberships/').json()),1)
        for session in self.sessions[1:]:
            url=f'/api/training-sessions/{session.id}/attendance/'
            self.assertEqual(self.api.get(url).status_code,404)
            self.assertEqual(self.api.post(url,{},format='json').status_code,404)
            self.assertEqual(self.post('training-sessions',team=session.team_id,coach=self.coach.id,
                title='Test',starts_at='2026-07-07T10:00:00Z').status_code,400)
        self.grant.teams.set([third])
        self.assertEqual(self.api.get('/api/teams/').json()[0]['id'],third.id)
        self.grant.teams.clear()
        self.assertEqual(self.api.get('/api/players/').json(),[])

    def test_shared_player_report_keeps_team_filter(self):
        from .models import PlayerEvaluation, Attendance
        self.coach_setup()
        player = self.players[0]
        for s in self.sessions:
            PlayerEvaluation.objects.create(session=s,player=player,technical=3,tactical=3,physical=3,teamwork=3)
            Attendance.objects.create(session=s,player=player,status='present')
        self.assertEqual(len(self.api.get('/api/evaluations/').json()),1)
        data=dict(player=player.pk,period_start='2020-01-01',period_end='2099-01-01')
        ProgressReport.objects.create(player_id=player.pk, period_start=data['period_start'], period_end=data['period_end'])
        self.assertEqual(self.api.get('/api/progress-reports/').json(),[])
        self.assertEqual(self.post('progress-reports',**data).status_code,400)
        report=self.post('progress-reports',team=self.team.id,**data).json()
        refreshed=self.post(f"progress-reports/{report['id']}/refresh_metrics").json()
        for row in [report,refreshed]:
            self.assertEqual(row['metrics']['evaluation_count'],1)
            self.assertEqual(row['metrics']['attendance']['present'],1)

    def test_mixed_audience_not_exposed(self):
        from .models import FeedPost, NotificationBatch
        second,_=self.coach_setup()
        for model,resource,action in [(FeedPost,'feed-posts','publish'),(NotificationBatch,'notification-batches','simulate')]:
            fields={'coach':self.coach} if model==FeedPost else {'channel':'sms'}
            item=model.objects.create(club=self.a,title='Test',body='sample',**fields)
            item.teams.set([self.team,second])
            self.assertEqual(self.api.get('/api/'+resource+'/').json(),[])
            self.assertEqual(self.post(f'{resource}/{item.pk}/{action}').status_code,404)
            self.grant.teams.add(second)
            self.assertEqual(len(self.api.get('/api/'+resource+'/').json()),1)
            self.grant.teams.remove(second)
        self.assertEqual(self.post('notification-batches/preview',club=self.a.id,teams=[second.id],
            title='Sample',body='Text',channel='sms').status_code,400)

class SchoolTests(TestCase):
    def setUp(self):
        from django.core.management import call_command
        self.user = User.objects.create_user("test_manager")
        call_command("school",name="Demo",manager=self.user.username,days=7)
        self.school = Club.objects.get(name="Demo")
        self.player = Player.objects.create(club=self.school,full_name="Test",birth_date="2015-01-01")
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.api.credentials(HTTP_X_CLUB=str(self.school.pk))

    def test_expire_and_activate(self):
        from django.core.management import call_command
        from django.utils import timezone
        self.school.trial_until = timezone.now()
        self.school.save()
        self.assertEqual(self.api.get("/api/players/").status_code,403)
        call_command("school",activate=self.school.pk)
        self.assertEqual(self.api.get("/api/players/").json()[0]["id"],self.player.pk)

    def test_private_record(self):
        from cryptography.fernet import Fernet
        url=f"/api/players/{self.player.pk}/dossier/"
        with self.settings(PLAYER_KEY=Fernet.generate_key()):
            data=dict(full_name="Test",birth_date="2015-01-01",national_id="0012345678",
                      height=142,weight=40,address="Example Avenue",second_phone="")
            response=self.api.post(url,data,format="json")
            self.assertEqual(response.status_code,200,response.data)
            self.player.refresh_from_db()
            self.assertNotIn(data["address"],self.player.private_record)
            self.assertNotIn(data["national_id"],str(response.data))
            self.assertEqual(self.api.get(url).data["suffix"],"5678")
            self.assertNotIn("address",self.api.get("/api/players/").json()[0])
            other=Player.objects.create(club=Club.objects.create(name="B"),full_name="B",birth_date="2014-01-01")
            self.assertEqual(self.api.get(f"/api/players/{other.pk}/dossier/").status_code,404)
            ClubAccess.objects.filter(user=self.user).update(role="staff",features=["finance"])
            self.assertEqual(self.api.get(url).status_code,403)
