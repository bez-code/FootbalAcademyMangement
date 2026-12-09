const React = require('react');
const { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 27, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 6 },
  subtitle: { color: tokens.textSecondary, fontSize: 14, textAlign: 'right', lineHeight: 22, marginBottom: 18 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 15, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  text: { color: tokens.textPrimary, textAlign: 'right', fontSize: 15 },
  muted: { color: tokens.textSecondary, textAlign: 'right', marginTop: 5, fontSize: 13 },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 11, padding: 13, alignItems: 'center', marginTop: 10 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  empty: { color: tokens.textSecondary, textAlign: 'right' },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 10 }
});

const STATUS_LABELS = { present: 'حاضر', late: 'تأخیر', absent: 'غایب', excused: 'موجه' };

const CoachToday = function(props) {
  const roleInfo = require('../useRole').useRole();
  const mySquads = dataSource.db.useQuery(['squads', 'coach-today'], dataSource.supabase?.from('squads').select('*'));
  const sessions = dataSource.db.useQuery(['sessions', 'coach-today'], dataSource.supabase?.from('sessions').select('*').order('scheduled_start', { ascending: true }));
  const attendance = dataSource.db.useQuery(['attendance', 'coach-today'], dataSource.supabase?.from('attendance').select('*'));
  if (sessions.isLoading || mySquads.isLoading || attendance.isLoading) {
    return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  }
  const mySquadIds = (mySquads.data || []).map(function(s) { return s.id; });
  const mySessions = (sessions.data || []).filter(function(s) { return s && mySquadIds.indexOf(s.squad_id) >= 0; });
  const next = mySessions.filter(function(s) { return s.session_status === 'planned'; })[0] || null;
  const error = sessions.error || mySquads.error || attendance.error;
  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'امروز مربی'),
    React.createElement(Text, { style: styles.subtitle }, roleInfo.role === 'coach' ? 'جلسات گروه‌های تحت مسئولیت شما' : 'جلسات گروه‌ها'),
    error ? React.createElement(Text, { style: styles.error }, 'بارگذاری اطلاعات با خطا روبه‌رو شد.') : null,
    next ? React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.muted }, 'جلسهٔ بعدی'),
      React.createElement(Text, { style: styles.text }, next.session_title || 'جلسهٔ تمرین'),
      React.createElement(Text, { style: styles.muted }, next.scheduled_start ? new Date(next.scheduled_start).toLocaleString('fa-IR') : '—'),
      React.createElement(TouchableOpacity, { onPress: function() { props.navigation.navigate('Attendance', { sessionId: next.id }); }, style: styles.button },
        React.createElement(Text, { style: styles.buttonText }, 'ثبت حضور')),
      React.createElement(TouchableOpacity, { onPress: function() { props.navigation.navigate('GroupEvaluation', { sessionId: next.id }); }, style: [styles.button, { backgroundColor: tokens.cardColor, borderWidth: 1, borderColor: tokens.primaryColor }] },
        React.createElement(Text, { style: { color: tokens.primaryColor, fontWeight: '700' } }, 'ارزیابی گروهی بازیکنان'))
    ) : React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.empty }, 'جلسهٔ برنامه‌ریزی‌شده‌ای برای گروه‌های شما نیست.')),
    React.createElement(Text, { style: styles.subtitle, style: { marginTop: 20 } }, 'همهٔ جلسات من'),
    mySessions.length ? mySessions.map(function(session) {
      const recorded = (attendance.data || []).filter(function(a) { return a.session_id === session.id; }).length;
      return React.createElement(TouchableOpacity, {
        key: session.id,
        style: styles.card,
        onPress: function() { props.navigation.navigate('SessionDetail', { sessionId: session.id }); }
      },
        React.createElement(View, { style: styles.row },
          React.createElement(View, null,
            React.createElement(Text, { style: styles.text }, session.session_title || 'جلسه'),
            React.createElement(Text, { style: styles.muted }, session.scheduled_start ? new Date(session.scheduled_start).toLocaleString('fa-IR') : '—')),
          React.createElement(Text, { style: styles.muted }, recorded + ' حضور ثبت‌شده'))
      );
    }) : React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.empty }, 'جلسه‌ای ثبت نشده است.'))
  );
};

module.exports = CoachToday;
