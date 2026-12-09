const React = require('react');
const { View, Text, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 27, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 6 },
  subtitle: { color: tokens.textSecondary, fontSize: 14, textAlign: 'right', lineHeight: 22, marginBottom: 18 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  heading: { color: tokens.textPrimary, fontSize: 18, fontWeight: '700', textAlign: 'right', marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.borderColor },
  text: { color: tokens.textPrimary, textAlign: 'right', flexShrink: 1 },
  muted: { color: tokens.textSecondary, textAlign: 'right', fontSize: 13 },
  badge: { color: tokens.primaryColor, fontWeight: '700', textAlign: 'right' },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 12 }
});

const STATUS_LABELS = { present: 'حاضر', late: 'تأخیر', absent: 'غایب', excused: 'موجه' };

const PlayerSummary = function(props) {
  const playerId = props.route && props.route.params ? props.route.params.playerId : null;
  const playerQuery = dataSource.db.useQuery(['players', 'parent-detail', playerId || 'none'],
    playerId ? dataSource.supabase?.from('players').select('*').eq('id', playerId) : null);
  const attendanceQuery = dataSource.db.useQuery(['attendance', 'parent-detail', playerId || 'none'],
    playerId ? dataSource.supabase?.from('attendance').select('*').eq('player_id', playerId) : null);
  const evaluationsQuery = dataSource.db.useQuery(['player_evaluations', 'parent-detail', playerId || 'none'],
    playerId ? dataSource.supabase?.from('player_evaluations').select('*').eq('player_id', playerId).eq('is_published', true).order('created_at', { ascending: false }) : null);
  const financesQuery = dataSource.db.useQuery(['player_finances', 'parent-detail', playerId || 'none'],
    playerId ? dataSource.supabase?.from('player_finances').select('*').eq('player_id', playerId).order('recorded_at', { ascending: false }) : null);
  const sessionsQuery = dataSource.db.useQuery(['sessions', 'parent-detail-notes'],
    playerId ? dataSource.supabase?.from('sessions').select('id, session_title, scheduled_start, session_note').not('session_note', 'is', null).order('scheduled_start', { ascending: false }).limit(10) : null);

  if (playerQuery.isLoading || attendanceQuery.isLoading || evaluationsQuery.isLoading || financesQuery.isLoading || sessionsQuery.isLoading) {
    return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  }
  const hasError = playerQuery.error || attendanceQuery.error || evaluationsQuery.error || financesQuery.error || sessionsQuery.error;
  if (hasError) {
    return React.createElement(View, { style: styles.page }, React.createElement(Text, { style: styles.error }, 'دریافت پرونده با خطا روبه‌رو شد. دوباره تلاش کنید.'));
  }
  const player = playerQuery.data && playerQuery.data[0];
  if (!player) return React.createElement(View, { style: styles.page }, React.createElement(Text, { style: styles.title }, 'پرونده پیدا نشد.'));
  const attendance = attendanceQuery.data || [];
  const evaluations = evaluationsQuery.data || [];
  const finances = financesQuery.data || [];
  const sessionNotes = sessionsQuery.data || [];
  const presentCount = attendance.filter(function(r) { return r.attendance_status === 'present' || r.attendance_status === 'late'; }).length;
  const balance = finances.reduce(function(sum, r) {
    const type = String(r.record_type || '').toLowerCase();
    return sum + (type.indexOf('payment') >= 0 || type.indexOf('پرداخت') >= 0 ? -Math.abs(r.amount) : Math.abs(r.amount));
  }, 0);
  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, player.display_name),
    React.createElement(Text, { style: styles.subtitle }, 'حضور، ارزیابی‌های منتشرشده و وضعیت مالی فرزند شما'),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'حضور و تمرین'),
      React.createElement(View, { style: styles.row }, React.createElement(Text, { style: styles.text }, 'جلسات ثبت‌شده'), React.createElement(Text, { style: styles.badge }, String(attendance.length))),
      React.createElement(View, { style: styles.row }, React.createElement(Text, { style: styles.text }, 'حاضر یا با تأخیر'), React.createElement(Text, { style: styles.badge }, String(presentCount)))),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'ارزیابی‌های منتشرشده'),
      evaluations.length ? evaluations.map(function(item) {
        return React.createElement(View, { key: item.id, style: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tokens.borderColor } },
          React.createElement(Text, { style: styles.badge }, 'امتیاز ' + item.score + ' از ۵'),
          item.feedback ? React.createElement(Text, { style: styles.text }, item.feedback) : null);
      }) : React.createElement(Text, { style: styles.muted }, 'هنوز ارزیابی منتشرشده‌ای ثبت نشده است.')),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'نکات تمرین مربی'),
      sessionNotes.length ? sessionNotes.map(function(session) {
        return React.createElement(View, { key: session.id, style: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tokens.borderColor } },
          React.createElement(Text, { style: styles.badge }, (session.session_title || 'جلسه') + ' · ' + (session.scheduled_start ? new Date(session.scheduled_start).toLocaleDateString('fa-IR') : '')),
          React.createElement(Text, { style: styles.text }, session.session_note));
      }) : React.createElement(Text, { style: styles.muted }, 'هنوز یادداشتی برای جلسات ثبت نشده است.')),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'وضعیت مالی و رسیدها'),
      React.createElement(Text, { style: styles.badge }, 'مانده: ' + balance.toLocaleString('fa-IR') + ' تومان'),
      finances.length ? finances.map(function(item) {
        return React.createElement(View, { key: item.id, style: styles.row },
          React.createElement(View, null,
            React.createElement(Text, { style: styles.text }, item.description || item.record_type),
            React.createElement(Text, { style: styles.muted }, new Date(item.recorded_at).toLocaleDateString('fa-IR') + (item.receipt_path ? ' · رسید ثبت‌شده' : ''))),
          React.createElement(Text, { style: styles.badge }, Number(item.amount).toLocaleString('fa-IR') + ' تومان'));
      }) : React.createElement(Text, { style: styles.muted }, 'تراکنش مالی ثبت نشده است.'))
  );
};

module.exports = PlayerSummary;
