const React = require('react');
const { View, Text, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 28, fontWeight: '700', textAlign: 'right', marginTop: 24 },
  subtitle: { color: tokens.textSecondary, textAlign: 'right', marginTop: 5, marginBottom: 18 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  heading: { color: tokens.textPrimary, fontSize: 18, fontWeight: '700', textAlign: 'right', marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.borderColor },
  text: { color: tokens.textPrimary, textAlign: 'right', flexShrink: 1 },
  muted: { color: tokens.textSecondary, textAlign: 'right', fontSize: 13 },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 12 },
  badge: { color: tokens.primaryColor, fontWeight: '700', textAlign: 'right' }
});

const PlayerDetail = function(props) {
  const playerId = props.route && props.route.params ? props.route.params.playerId : null;
  const playerQuery = dataSource.db.useQuery(['players', 'profile', playerId || 'none'], playerId ? dataSource.supabase?.from('players').select('*').eq('id', playerId) : null);
  const attendanceQuery = dataSource.db.useQuery(['attendance', 'player-profile', playerId || 'none'], playerId ? dataSource.supabase?.from('attendance').select('*').eq('player_id', playerId) : null);
  const evaluationsQuery = dataSource.db.useQuery(['player_evaluations', 'player-profile', playerId || 'none'], playerId ? dataSource.supabase?.from('player_evaluations').select('*').eq('player_id', playerId).order('created_at', { ascending: false }) : null);
  const financesQuery = dataSource.db.useQuery(['player_finances', 'player-profile', playerId || 'none'], playerId ? dataSource.supabase?.from('player_finances').select('*').eq('player_id', playerId).order('recorded_at', { ascending: false }) : null);
  const sessionsQuery = dataSource.db.useQuery(['sessions', 'player-profile', playerId || 'none'], playerId ? dataSource.supabase?.from('sessions').select('*') : null);
  const notesQuery = dataSource.db.useQuery(['sessions', 'player-profile-notes'],
    playerId ? dataSource.supabase?.from('sessions').select('id, session_title, scheduled_start, session_note, squad_id').not('session_note', 'is', null).order('scheduled_start', { ascending: false }).limit(10) : null);
  const [error, setError] = React.useState('');

  const loading = playerQuery.isLoading || attendanceQuery.isLoading || evaluationsQuery.isLoading || financesQuery.isLoading || sessionsQuery.isLoading || notesQuery.isLoading;
  if (loading) return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  if (playerQuery.error || attendanceQuery.error || evaluationsQuery.error || financesQuery.error || sessionsQuery.error || notesQuery.error) {
    return React.createElement(View, { style: styles.page }, React.createElement(Text, { style: styles.error }, 'دریافت پرونده با خطا روبه‌رو شد. لطفاً دوباره تلاش کنید.'));
  }
  const player = playerQuery.data && playerQuery.data[0];
  if (!player) return React.createElement(View, { style: styles.page }, React.createElement(Text, { style: styles.title }, 'پرونده پیدا نشد.'));
  const attendance = attendanceQuery.data || [];
  const evaluations = evaluationsQuery.data || [];
  const finances = financesQuery.data || [];
  const sessions = sessionsQuery.data || [];
  const sessionNotes = notesQuery.data || [];
  const presentCount = attendance.filter(function(row) { return row.attendance_status === 'present' || row.attendance_status === 'late'; }).length;
  const completedCount = attendance.filter(function(row) { return row.training_completed === true; }).length;
  const balance = finances.reduce(function(sum, row) {
    const type = String(row.record_type || '').toLowerCase();
    return sum + (type.indexOf('payment') >= 0 || type.indexOf('پرداخت') >= 0 ? -Math.abs(row.amount) : Math.abs(row.amount));
  }, 0);

  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, player.display_name),
    React.createElement(Text, { style: styles.subtitle }, 'پروندهٔ بازیکن · اطلاعات مالی فقط برای نقش‌های مجاز'),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'تمرین و حضور'),
      React.createElement(View, { style: styles.row }, React.createElement(Text, { style: styles.text }, 'جلسات ثبت‌شده'), React.createElement(Text, { style: styles.badge }, String(attendance.length))),
      React.createElement(View, { style: styles.row }, React.createElement(Text, { style: styles.text }, 'حاضر یا با تأخیر'), React.createElement(Text, { style: styles.badge }, String(presentCount))),
      React.createElement(View, { style: styles.row }, React.createElement(Text, { style: styles.text }, 'تمرین تکمیل‌شده'), React.createElement(Text, { style: styles.badge }, String(completedCount)))
    ),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'ارزیابی و بازخورد مربی'),
      evaluations.length ? evaluations.map(function(item) {
        const session = sessions.find(function(s) { return s.id === item.session_id; });
        return React.createElement(View, { key: item.id, style: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tokens.borderColor } },
          React.createElement(Text, { style: styles.badge }, 'امتیاز ' + item.score + ' از ۵' + (item.is_published ? ' · منتشرشده' : ' · داخلی')),
          React.createElement(Text, { style: styles.muted }, session ? session.session_title : 'ارزیابی ثبت‌شده'),
          item.is_published && item.feedback ? React.createElement(Text, { style: styles.text }, item.feedback) : null);
      }) : React.createElement(Text, { style: styles.muted }, 'هنوز ارزیابی ثبت نشده است.')
    ),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'نکات کلی جلسات تمرین'),
      sessionNotes.length ? sessionNotes.map(function(session) {
        return React.createElement(View, { key: session.id, style: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tokens.borderColor } },
          React.createElement(Text, { style: styles.badge }, (session.session_title || 'جلسه') + ' · ' + (session.scheduled_start ? new Date(session.scheduled_start).toLocaleDateString('fa-IR') : '')),
          React.createElement(Text, { style: styles.text }, session.session_note));
      }) : React.createElement(Text, { style: styles.muted }, 'هنوز یادداشتی برای جلسات ثبت نشده است.')
    ),
    React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.heading }, 'وضعیت مالی و رسیدها'),
      React.createElement(Text, { style: styles.badge }, 'ماندهٔ ثبت‌شده: ' + balance.toLocaleString('fa-IR') + ' تومان'),
      finances.length ? finances.map(function(item) {
        return React.createElement(View, { key: item.id, style: styles.row },
          React.createElement(View, null,
            React.createElement(Text, { style: styles.text }, item.description || item.record_type),
            React.createElement(Text, { style: styles.muted }, new Date(item.recorded_at).toLocaleDateString('fa-IR') + (item.receipt_path ? ' · رسید ثبت شده' : ''))),
          React.createElement(Text, { style: styles.badge }, Number(item.amount).toLocaleString('fa-IR') + ' تومان'));
      }) : React.createElement(Text, { style: styles.muted }, 'تراکنش مالی ثبت نشده است.')
    )
  );
};

module.exports = PlayerDetail;