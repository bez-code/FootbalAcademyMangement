const React = require('react');
const { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 27, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 16 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 15, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  text: { color: tokens.textPrimary, textAlign: 'right', fontSize: 15 },
  muted: { color: tokens.textSecondary, textAlign: 'right', marginTop: 5, fontSize: 13 },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 11, padding: 12, alignItems: 'center', marginBottom: 14 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  error: { color: tokens.dangerColor, textAlign: 'right' }
});

const Schedule = function(props) {
  const sessions = dataSource.db.useQuery(['sessions', 'schedule'], dataSource.supabase?.from('sessions').select('*').order('scheduled_start', { ascending: true }));
  const squads = dataSource.db.useQuery(['squads', 'schedule'], dataSource.supabase?.from('squads').select('*'));
  if (sessions.isLoading || squads.isLoading) return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'جلسات و برنامهٔ مربی'),
    React.createElement(TouchableOpacity, { style: styles.button, onPress: function() { props.navigation.navigate('NewSession'); } },
      React.createElement(Text, { style: styles.buttonText }, 'تنظیم جلسهٔ تمرین')),
    sessions.error || squads.error ? React.createElement(Text, { style: styles.error }, 'بارگذاری برنامه با خطا روبه‌رو شد.') : null,
    (sessions.data || []).map(function(session) {
      const squad = (squads.data || []).find(function(item) { return item.id === session.squad_id; });
      return React.createElement(TouchableOpacity, {
        key: session.id,
        style: styles.card,
        onPress: function() { props.navigation.navigate('SessionDetail', { sessionId: session.id }); }
      },
        React.createElement(View, { style: styles.row },
          React.createElement(Text, { style: styles.text }, session.session_title),
          React.createElement(Text, { style: styles.muted }, session.session_status === 'completed' ? 'برگزارشده' : session.session_status === 'cancelled' ? 'لغوشده' : 'برنامه‌ریزی‌شده')),
        React.createElement(Text, { style: styles.muted }, (squad ? squad.squad_title : 'گروه') + ' · ' + new Date(session.scheduled_start).toLocaleString('fa-IR')),
        session.training_plan ? React.createElement(Text, { style: styles.text }, 'تمرین: ' + session.training_plan) : null
      );
    }),
    (!sessions.data || sessions.data.length === 0) && !sessions.error
      ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.muted }, 'جلسه‌ای برنامه‌ریزی نشده است.'))
      : null
  );
};

module.exports = Schedule;