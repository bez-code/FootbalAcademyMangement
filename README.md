# فوتبالیار

نسخه محلی آموزشی برای ثبت باشگاه، شعبه، فصل، تیم، بازیکن و عضویت چندتیمی. این نسخه هنوز برای استفاده واقعی باشگاه منتشر نشده است.

## اجرا روی مک

پیش‌نیازها Python 3.12 و Node.js 22 و npm هستند. دستورها را از پوشه football-yar اجرا کنید.

### بک‌اند

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-lock.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000
```

این پنجره را باز نگه دارید.

### رابط وب

در پنجره دوم، از پوشه football-yar دستورهای زیر را اجرا کنید.

```bash
cd frontend
npm ci
npm start
```

سپس نشانی http://localhost:4200 را در مرورگر باز کنید. اگر فایل package-lock.json موجود نبود، یک بار از npm install استفاده کنید.

## داده‌ها

به طور پیش‌فرض داده‌ها در SQLite محلی ذخیره می‌شوند. فرمان seed_demo اطلاعات ساختگی را ایجاد می‌کند و اجرای دوباره آن داده‌های نمونه را تکرار نمی‌کند. برای استفاده از PostgreSQL متغیرهای POSTGRES_DB، POSTGRES_USER، POSTGRES_PASSWORD، POSTGRES_HOST و POSTGRES_PORT را در محیط اجرا تعیین کنید. مقادیر واقعی را وارد مخزن نکنید.

آزمایش این نسخه با SQLite انجام شده است. اجرای PostgreSQL هنوز جداگانه آزمایش نشده است.

## آزمایش

از پوشه backend و محیط مجازی فعال

```bash
python manage.py test academy
```

از پوشه frontend

```bash
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

## محدودیت نسخه

این نسخه برای اجرای محلی با داده ساختگی است. ورود پیامکی، نقش‌های کاربری، گردش مالی، تمرین، فید و پنل خانواده هنوز پیاده‌سازی نشده‌اند. همه رکوردها در رابط محلی قابل مشاهده‌اند. اطلاعات واقعی کودکان را وارد نکنید و این نسخه را برای استفاده عمومی منتشر نکنید.

## مسیر یادگیری

مدل‌های داده در backend/academy/models.py، قواعد ثبت در serializers.py و مسیرهای API در views.py و config/urls.py قرار دارند. رابط Angular در frontend/src/app است. توضیحات بیشتر در docs/LEARNING.md و وضعیت فعلی در docs/STATUS.md ثبت شده است.

آزمایش مرورگری Angular به Chrome یا Chromium قابل اجرا نیاز دارد. در محیط تهیه این نسخه، ساخت موفق بود ولی ChromeHeadless شروع نشد.
