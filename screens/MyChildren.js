const React = require('react');
const { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 27, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 18 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 15, padding: 16, marginBottom: 10 },
  text: { color: tokens.textPrimary, textAlign: 'right', fontSize: 15 },
  muted: { color: tokens.textSecondary, textAlign: 'right', marginTop: 5, fontSize: 13 },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 12 }
});

const MyChildren = function(props) {
  const auth = dataSource.auth.useUser();
  const userId = auth.user && auth.user.id;
  const links = dataSource.db.useQuery(['guardian_links', 'children', userId || 'signed-out'],
    userId ? dataSource.supabase?.from('guardian_links').select('player_id, players(display_name, enrollment_status)') : null);
  if (links.isLoading) {
    return React.createElement(View, { style: { flex: 1, backgroundColor: tokens.backgroundColor, justifyContent: 'center' } }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  }
  if (links.error) {
    return React.createElement(View, { style: styles.page }, React.createElement(Text, { style: styles.error }, 'بارگذاری اطلاعات انجام نشد.'));
  }
  const children = (links.data || []).filter(function(l) { return l && l.player_id; });
  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'فرزندان من'),
    children.length === 0
      ? React.createElement(View, { style: styles.card },
          React.createElement(Text, { style: styles.text }, 'فرزندی به حساب شما متصل نیست.'),
          React.createElement(Text, { style: styles.muted }, 'برای اتصال، با مدیر مدرسه تماس بگیرید.'))
      : children.map(function(link) {
          const p = link.players || {};
          return React.createElement(TouchableOpacity, { key: link.player_id,
            onPress: function() { props.navigation.navigate('PlayerSummary', { playerId: link.player_id }); } },
            React.createElement(View, { style: styles.card },
              React.createElement(Text, { style: styles.text }, p.display_name || 'بازیکن'),
              React.createElement(Text, { style: styles.muted }, p.enrollment_status === 'active' ? 'عضو فعال' : 'درخواست در جریان')));
        })
  );
};

module.exports = MyChildren;
