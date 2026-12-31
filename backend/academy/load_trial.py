"""Opt-in Linux CI trial. Only Django's disposable PostgreSQL test DB is used."""
import json
import os
import secrets
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from math import ceil
from pathlib import Path
from threading import Barrier, Event, Thread
from urllib.request import Request, urlopen

from django.contrib.auth.models import User
from django.db import connection, connections
from django.test import Client, TransactionTestCase
from django.utils import timezone

from .billing import issue, reverse
from .finance import FinanceError, record_payment
from .models import ClubAccess, BillingRule, Invoice, Payment, TrainingSession
from .test_scale import populate
from .training import record_attendance


def race(fn):
    barrier = Barrier(10)

    def attempt(i):
        try:
            barrier.wait(timeout=15)
            return fn(i)
        except FinanceError:
            return 'rejected'
        finally:
            connections.close_all()

    with ThreadPoolExecutor(10) as pool:
        return list(pool.map(attempt, range(10)))


def log(**fields):
    print('BENCH', json.dumps(fields, separators=(',', ':')), flush=True)


class LoadTrial(TransactionTestCase):
    def test_trial(self):
        import psutil
        db = connection.settings_dict['NAME']
        self.assertEqual(connection.vendor, 'postgresql')
        self.assertTrue(db.startswith('test_'))
        clubs = [populate(i, secrets.token_hex()) for i in range(3)]
        rule, *rest = BillingRule.objects.values_list('pk', flat=True)
        counts = race(lambda i: issue(rule))
        self.assertEqual(sum(n > 0 for n in counts), 1)
        self.assertEqual(sum(counts)+sum(issue(pk) for pk in rest), 15840)
        invoice = Invoice.objects.first()
        manager = clubs[0][1]
        results = race(lambda i: record_payment(invoice_id=invoice.pk, amount=invoice.total_amount,
                       paid_on=timezone.localdate(), reference='race'))
        self.assertEqual(results.count('rejected'), 9)
        receipt = Payment.objects.get()
        self.assertEqual(race(lambda i: reverse(receipt, manager, 'trial')).count('rejected'), 9)
        self.assertFalse(Payment.objects.filter(reversed_at=None).exists())
        partial = race(lambda i: record_payment(invoice_id=invoice.pk, amount=1,
                       paid_on=timezone.localdate(), reference='partial'))
        self.assertEqual(partial.count('rejected'), 9)
        reverse(Payment.objects.get(reversed_at=None), manager, 'trial')
        Payment.objects.bulk_create([Payment(invoice=i, amount=i.total_amount//2,
            paid_on=i.period_start,reference=f'test-{i.pk}') for i in Invoice.objects.all()])
        session = TrainingSession.objects.first()
        entries = [dict(player=p, status='present') for p in session.attendance.values_list('player_id',flat=True)]
        race(lambda i: record_attendance(session_id=session.pk, entries=entries))
        self.assertEqual(session.attendance.count(), 55)
        self.assertEqual(session.attendance.filter(status='present').count(), 55)
        with connection.cursor() as c:
            c.execute('ANALYZE')
            c.execute('SELECT pg_database_size(current_database())')
            log(db_bytes=c.fetchone()[0], races='passed')

        clients = []
        for i in range(100):
            club, admin, family, coach, players, billed = clubs[i%3]
            client = Client()
            role = i%10
            if role < 5:
                user, key = family, 'history'
            elif role < 7:
                user, route, key, expected = coach, 'players/', None, 55
            elif role == 7:
                user, route, key, expected = admin, 'finance-summary/', 'paid', billed//2
            else:
                user, route, key, expected = admin, ('payments/' if role==8 else 'invoices/')+'?page=1','results',40
            template = ClubAccess.objects.get(user=user, club=club)
            account = User.objects.create_user(f'load-{i}')
            grant = ClubAccess.objects.create(user=account, club=club, role=template.role,
                                               features=template.features)
            if role < 5:
                child = players[i*4]
                grant.children.add(child)
                route = f'family/players/{child.pk}/'
                expected = 96 if i*4 % 50 < 5 else 48
            elif role < 7:
                grant.teams.set(template.teams.all())
            client.force_login(account)
            clients.append((Request('http://127.0.0.1:8123/api/'+route, headers={
                'X-Club': str(club.pk), 'Cookie':'sessionid='+client.cookies['sessionid'].value}),key,expected))

        pg = Path(os.environ['PG_GROUP'])
        def cpu():
            return int((pg/'cpu.stat').read_text().split()[1])/1e6

        for cores in (1,2):
            process = subprocess.Popen(['taskset','-c','0' if cores==1 else '0,1',
                sys.executable,'-m','gunicorn','--workers',str(cores*2),'--bind','127.0.0.1:8123',
                'django.core.wsgi:get_wsgi_application()'],
                env=dict(os.environ, POSTGRES_DB=db, DJANGO_DEBUG='0',DJANGO_SETTINGS_MODULE='config.settings'))
            try:
                time.sleep(2)
                self.assertIsNone(process.poll())
                def request(i):
                    req,key,expected=clients[i]
                    start=time.perf_counter()
                    try:
                        with urlopen(req, timeout=30) as resp:
                            data=json.load(resp)
                        value=data[key] if key else data
                        if (len(value) if isinstance(value,list) else value)!=expected:
                            raise ValueError('unexpected response')
                    except Exception as exc:
                        print('BENCH error',type(exc).__name__,str(exc)[:80],flush=True)
                        return -1
                    return (time.perf_counter()-start)*1000

                self.assertGreater(request(0),0)
                root=psutil.Process(process.pid)
                workers=[root,*root.children()]
                self.assertEqual(len(workers),1+cores*2)
                def app_cpu():
                    return sum(sum(p.cpu_times()[:2]) for p in workers)
                for n in (10,30,50,100):
                    stop=Event()
                    samples=[]
                    def sample():
                        while not stop.is_set():
                            samples.append((sum(p.memory_info().rss for p in workers),
                                            int((pg/'memory.current').read_text())))
                            stop.wait(.2)
                    thread=Thread(target=sample,daemon=True)
                    thread.start()
                    barrier=Barrier(n)
                    def user(i):
                        barrier.wait(timeout=15)
                        return [request(i) for _ in range(5)]
                    begin=time.perf_counter()
                    a,b=app_cpu(),cpu()
                    try:
                        with ThreadPoolExecutor(n) as pool:
                            times=sorted(t for row in pool.map(user,range(n)) for t in row)
                    finally:
                        stop.set()
                        thread.join()
                    dt=time.perf_counter()-begin
                    log(cores=cores,users=n,errors=times.count(-1),rps=round(len(times)/dt,1),
                        p50=round(times[len(times)//2]),p95=round(times[ceil(.95*len(times))-1]),
                        p99=round(times[ceil(.99*len(times))-1]),app_cpu=round(100*(app_cpu()-a)/dt),
                        pg_cpu=round(100*(cpu()-b)/dt),app_rss_mb=max(x for x,y in samples)//2**20,
                        pg_mb=max(y for x,y in samples)//2**20)
                    self.assertGreater(times[0],0)
            finally:
                process.terminate()
                process.wait(timeout=35)
