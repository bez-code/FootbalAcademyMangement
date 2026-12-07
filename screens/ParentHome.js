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

const ParentHome = function(props) {
  const auth = dataSource.auth.useUser();
  const userId = auth.user && auth.user.id;
  const links = dataSource.db.useQuery(['guardian_links', 'parent-home', userId || 'signed-out'],
    userId ? dataSource.supabase?.from('guardian_links').select('player_id, players(display_name)') : null);
  if (links.isLoading) {
    return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  }
  if (links.error) {
    return React.createElement(View, { style: styles.page }, React.createElement(Text, { style: styles.error }, 'بارگذاری اطلاعات انجام نشد. دوباره تلاش کنید.'));
  }
  const children = (links.data || []).filter(function(l) { return l && l.player_id; });
  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'پنل خانواده'),
    React.createElement(Text, { style: styles.subtitle }, 'پروفایل بازیکنان متصل به حساب شما، همراه با حضور، ارزیابی‌های منتشرشده و وضعیت مالی.'),
    React.createElement(Text, { style: styles.subtitle, style: { marginTop: 10 } }, 'ثبت غیبت با دلیل از تب «ثبت غیبت» انجام می‌شود.'),
    children.length === 0
      ? React.createElement(View, { style: styles.card },
          React.createElement(Text, { style: styles.heading }, 'فرزندی متصل نیست'),
          React.createElement(Text, { style: styles.muted }, 'برای اتصال حساب شما به پروندهٔ فرزند، با مدیر مدرسه تماس بگیرید.'))
      : children.map(function(link) {
          const name = (link.players && link.players.display_name) || 'بازیکن';
          return React.createElement(View, { key: link.player_id, style: styles.card },
            React.createElement(Text, { style: styles.heading }, name),
            React.createElement(Text, { style: styles.muted }, 'جزئیات حضور، ارزیابی و مالی این بازیکن در تب «فرزندان» قابل مشاهده است.'));
        })
  );
};

module.exports = ParentHome;
