const React = require('react');
const { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 27, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 16 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 15, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: tokens.textPrimary, fontSize: 16, fontWeight: '700', textAlign: 'right' },
  muted: { color: tokens.textSecondary, textAlign: 'right', marginTop: 5 },
  action: { color: tokens.primaryColor, fontWeight: '700' },
  error: { color: tokens.dangerColor, textAlign: 'right' }
});

const Players = function(props) {
  const players = dataSource.db.useQuery(['players', 'list'], dataSource.supabase?.from('players').select('*').order('created_at', { ascending: false }));
  if (players.isLoading) return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 36 } },
    React.createElement(Text, { style: styles.title }, 'بازیکنان'),
    players.error ? React.createElement(Text, { style: styles.error }, 'بارگذاری بازیکنان انجام نشد.') : null,
    !players.error && (!players.data || players.data.length === 0)
      ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.muted }, 'هنوز بازیکنی ثبت نشده است.'))
      : null,
    (players.data || []).map(function(player) {
      return React.createElement(TouchableOpacity, {
        key: player.id,
        style: styles.card,
        onPress: function() { props.navigation.navigate('PlayerDetail', { playerId: player.id }); }
      },
        React.createElement(View, { style: styles.row },
          React.createElement(View, null,
            React.createElement(Text, { style: styles.name }, player.display_name),
            React.createElement(Text, { style: styles.muted }, player.enrollment_status || 'وضعیت نامشخص')),
          React.createElement(Text, { style: styles.action }, 'مشاهدهٔ پرونده ←'))
      );
    })
  );
};

module.exports = Players;