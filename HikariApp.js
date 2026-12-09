const ComponentFunction = function() {
  // @section:imports @depends:[]
  const React = require('react');
  const { View, Text, TextInput, TouchableOpacity, ActivityIndicator, StatusBar, StyleSheet, Platform, ScrollView } = require('react-native');
  const { createBottomTabNavigator } = require('@react-navigation/bottom-tabs');
  const { createStackNavigator } = require('@react-navigation/stack');
  const { useSafeAreaInsets } = require('react-native-safe-area-context');
  const { Ionicons } = require('@react-native-vector-icons/ionicons');
  var dataSource = require('@thunkable/data-source');
  const { ThemeProvider, useTheme } = require('./theme/ThemeContext');
  const tokens = require('./theme/tokens');
  const backgroundColor = tokens.backgroundColor;
  const TAB_MENU_HEIGHT = Platform.OS === 'web' ? 56 : 49;
  // @end:imports

  // @section:navigation-setup @depends:[imports]
  const Tab = createBottomTabNavigator();
  const Stack = createStackNavigator();
  // @end:navigation-setup

  // @section:sample-data @depends:[]
  // @end:sample-data

  // @section:screens @depends:[imports]
  const ManagerHome = require('./screens/ManagerHome');
  const Players = require('./screens/Players');
  const Schedule = require('./screens/Schedule');
  const Reports = require('./screens/Reports');
  const Attendance = require('./screens/Attendance');
  const ApplicationDetail = require('./screens/ApplicationDetail');
  const SquadDetail = require('./screens/SquadDetail');
  const Seasons = require('./screens/Seasons');
  const NewSeason = require('./screens/NewSeason');
  const Squads = require('./screens/Squads');
  const NewSquad = require('./screens/NewSquad');
  const Applications = require('./screens/Applications');
  const NewApplication = require('./screens/NewApplication');
  const AssignPlayer = require('./screens/AssignPlayer');
  const PlayerDetail = require('./screens/PlayerDetail');
  const SessionDetail = require('./screens/SessionDetail');
  const NewSession = require('./screens/NewSession');
  const FamilyReports = require('./screens/FamilyReports');
  const RoleSelection = require('./screens/RoleSelection');
  const RoleAdmin = require('./screens/RoleAdmin');
  const CoachToday = require('./screens/CoachToday');
  const ParentHome = require('./screens/ParentHome');
  const MyChildren = require('./screens/MyChildren');
  const MyAbsence = require('./screens/MyAbsence');
  const PlayerSummary = require('./screens/PlayerSummary');
  const GroupEvaluation = require('./screens/GroupEvaluation');
  const useRole = require('./useRole').useRole;
  const ROLE_LABELS = require('./useRole').ROLE_LABELS;
  // @end:screens

  // @section:SignInScreen @depends:[imports]
  const SignInScreen = function() {
    const [email, setEmail] = React.useState('');
    const [password, setPassword] = React.useState('');
    const [message, setMessage] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const submit = function(signUp) {
      if (!email.trim() || !password) { setMessage('ایمیل و رمز عبور را وارد کنید.'); return; }
      setBusy(true);
      setMessage('');
      const credentials = { email: email.trim(), password: password };
      const request = signUp ? dataSource.auth.signUpWithPassword(credentials) : dataSource.auth.signInWithPassword(credentials);
      request.then(function(result) {
        setBusy(false);
        if (result.error) setMessage(result.error.message || 'ورود انجام نشد. دوباره تلاش کنید.');
        else if (signUp && !result.session) setMessage('ایمیل خود را برای تأیید حساب بررسی کنید، سپس وارد شوید.');
      }, function() {
        setBusy(false);
        setMessage('ارتباط برقرار نشد. دوباره تلاش کنید.');
      });
    };
    return React.createElement(View, { style: { flex: 1, backgroundColor: tokens.backgroundColor, justifyContent: 'center', padding: 24 }, componentId: 'sign-in-screen' },
      React.createElement(Text, { style: { color: tokens.textPrimary, fontSize: 34, fontWeight: '700', textAlign: 'right', marginBottom: 8 }, componentId: 'sign-in-title' }, 'فوتبالیار'),
      React.createElement(Text, { style: { color: tokens.textSecondary, fontSize: 15, textAlign: 'right', marginBottom: 28 }, componentId: 'sign-in-subtitle' }, 'مدیریت مدرسهٔ فوتبال'),
      React.createElement(TextInput, { value: email, onChangeText: setEmail, placeholder: 'ایمیل', placeholderTextColor: tokens.textSecondary, keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, style: { color: tokens.textPrimary, backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 12, textAlign: 'right' }, componentId: 'sign-in-email' }),
      React.createElement(TextInput, { value: password, onChangeText: setPassword, placeholder: 'رمز عبور', placeholderTextColor: tokens.textSecondary, secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, style: { color: tokens.textPrimary, backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 12, textAlign: 'right' }, componentId: 'sign-in-password' }),
      message ? React.createElement(Text, { style: { color: tokens.dangerColor, marginBottom: 12, textAlign: 'right' }, componentId: 'sign-in-message' }, message) : null,
      React.createElement(TouchableOpacity, { disabled: busy, onPress: function() { submit(false); }, style: { backgroundColor: tokens.primaryColor, borderRadius: 12, padding: 15, alignItems: 'center', marginBottom: 10 }, componentId: 'sign-in-submit' },
        React.createElement(Text, { style: { color: tokens.onAccentColor, fontWeight: '700' }, componentId: 'sign-in-submit-label' }, busy ? 'لطفاً صبر کنید...' : 'ورود')),
      React.createElement(TouchableOpacity, { disabled: busy, onPress: function() { submit(true); }, style: { padding: 14, alignItems: 'center' }, componentId: 'sign-up-submit' },
        React.createElement(Text, { style: { color: tokens.primaryColor, fontWeight: '700' }, componentId: 'sign-up-submit-label' }, 'ساخت حساب'))
    );
  };
  // @end:SignInScreen

  // @section:AccountScreen @depends:[imports]
  const AccountScreen = function(props) {
    const auth = dataSource.auth.useUser();
    const roleInfo = useRole();
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const signOut = function() {
      setBusy(true);
      dataSource.auth.signOut().then(function(result) {
        setBusy(false);
        if (result.error) setError(result.error.message || 'خروج انجام نشد.');
      }, function() { setBusy(false); setError('خروج انجام نشد. دوباره تلاش کنید.'); });
    };
    return React.createElement(View, { style: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 24 }, componentId: 'account-screen' },
      React.createElement(Text, { style: { color: tokens.textPrimary, fontSize: 30, fontWeight: '700', marginTop: 32, textAlign: 'right' }, componentId: 'account-title' }, 'حساب کاربری'),
      React.createElement(View, { style: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 20, padding: 20, marginTop: 24 }, componentId: 'account-card' },
        React.createElement(Text, { style: { color: tokens.textSecondary, textAlign: 'right' }, componentId: 'account-email-label' }, 'ایمیل'),
        React.createElement(Text, { style: { color: tokens.textPrimary, fontSize: 16, marginTop: 8, textAlign: 'right' }, componentId: 'account-email' }, auth.user?.email || '—'),
        React.createElement(Text, { style: { color: tokens.textSecondary, textAlign: 'right', marginTop: 14 }, componentId: 'account-role-label' }, 'نقش'),
        React.createElement(Text, { style: { color: tokens.textPrimary, fontSize: 16, marginTop: 6, textAlign: 'right' }, componentId: 'account-role' }, roleInfo.role ? (ROLE_LABELS[roleInfo.role] || roleInfo.role) : 'در حال بررسی نقش...')),
      error ? React.createElement(Text, { style: { color: tokens.dangerColor, marginTop: 16, textAlign: 'right' }, componentId: 'account-error' }, error) : null,
      React.createElement(TouchableOpacity, { onPress: signOut, disabled: busy, style: { backgroundColor: tokens.primaryColor, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 24 }, componentId: 'account-sign-out' },
        React.createElement(Text, { style: { color: tokens.onAccentColor, fontWeight: '700' }, componentId: 'account-sign-out-label' }, busy ? 'لطفاً صبر کنید...' : 'خروج از حساب')),
      React.createElement(TouchableOpacity, { onPress: function() { props.navigation.navigate('FamilyReports'); }, style: { backgroundColor: tokens.cardColor, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 12 }, componentId: 'account-family-reports' },
        React.createElement(Text, { style: { color: tokens.primaryColor, fontWeight: '700' }, componentId: 'account-family-reports-label' }, 'گزارش‌های پیشرفت منتشرشده')),
      roleInfo.role === 'manager' ? React.createElement(TouchableOpacity, { onPress: function() { props.navigation.navigate('RoleAdmin'); }, style: { backgroundColor: tokens.cardColor, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 12 }, componentId: 'account-role-admin' },
        React.createElement(Text, { style: { color: tokens.primaryColor, fontWeight: '700' }, componentId: 'account-role-admin-label' }, 'مدیریت دسترسی‌ها')) : null
    );
  };
  // @end:AccountScreen

  // @section:TabNavigator @depends:[screens,navigation-setup,AccountScreen]
  const TabNavigator = function(props) {
    const role = props.role || 'manager';
    const insets = useSafeAreaInsets();
    const themeContext = useTheme();
    const theme = themeContext.theme;
    const tabDef = function() {
      if (role === 'parent') {
        return [
          { name: 'پنل خانواده', component: ParentHome, icon: 'home-outline' },
          { name: 'فرزندان', component: MyChildren, icon: 'people-outline' },
          { name: 'ثبت غیبت', component: MyAbsence, icon: 'calendar-outline' },
          { name: 'حساب', component: AccountScreen, icon: 'person-circle-outline' }
        ];
      }
      if (role === 'coach') {
        return [
          { name: 'امروز', component: CoachToday, icon: 'home-outline' },
          { name: 'حساب', component: AccountScreen, icon: 'person-circle-outline' }
        ];
      }
      return [
        { name: 'امروز', component: ManagerHome, icon: 'home-outline' },
        { name: 'بازیکنان', component: Players, icon: 'people-outline' },
        { name: 'برنامه', component: Schedule, icon: 'calendar-outline' },
        { name: 'گزارش‌ها', component: Reports, icon: 'stats-chart-outline' },
        { name: 'حساب', component: AccountScreen, icon: 'person-circle-outline' }
      ];
    };
    const tabs = tabDef();
    const icons = {};
    tabs.forEach(function(t) { icons[t.name] = t.icon; });
    return React.createElement(View, { style: { flex: 1, width: '100%', height: '100%', overflow: 'hidden' }, componentId: 'main-tab-wrap' },
      React.createElement(Tab.Navigator, {
        screenOptions: function(info) {
          return {
            headerShown: false,
            hikariLiquidGlass: true,
            tabBarIcon: function(p) { return React.createElement(Ionicons, { name: icons[info.route.name] || 'home-outline', size: 24, color: p.color }); },
            tabBarActiveTintColor: theme.colors.textPrimary,
            tabBarInactiveTintColor: theme.colors.textSecondary,
            tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
            tabBarItemStyle: { padding: 0 },
            tabBarStyle: { position: 'absolute', bottom: 0, height: Platform.OS === 'web' ? TAB_MENU_HEIGHT : TAB_MENU_HEIGHT + insets.bottom, paddingBottom: 0, borderTopWidth: 0, backgroundColor: theme.colors.card }
          };
        }
      },
        tabs.map(function(t) { return React.createElement(Tab.Screen, { key: t.name, name: t.name, component: t.component }); })
      )
    );
  };
  // @end:TabNavigator

  // @section:MainNavigator @depends:[imports,navigation-setup,screens,TabNavigator,SignInScreen]
  const MainNavigator = function() {
    const auth = dataSource.auth.useUser();
    const roleInfo = useRole();
    if (auth.isLoading || (auth.isAuthenticated && roleInfo.isLoading)) return React.createElement(View, { style: { flex: 1, backgroundColor: backgroundColor, justifyContent: 'center' }, componentId: 'auth-loading' },
      React.createElement(ActivityIndicator, { color: tokens.primaryColor, componentId: 'auth-loading-indicator' }));
    return React.createElement(Stack.Navigator, { screenOptions: { headerShown: false, cardStyle: { backgroundColor: backgroundColor } } },
      auth.isAuthenticated && roleInfo.role
        ? React.createElement(React.Fragment, null,
            React.createElement(Stack.Screen, { name: 'MainApp', component: function(navProps) { return React.createElement(TabNavigator, Object.assign({}, navProps, { role: roleInfo.role })); } }),
            React.createElement(Stack.Screen, { name: 'PlayerSummary', component: PlayerSummary, initialParams: { playerId: null } }),
            React.createElement(Stack.Screen, { name: 'GroupEvaluation', component: GroupEvaluation, initialParams: { sessionId: null } }),
            React.createElement(Stack.Screen, { name: 'Attendance', component: Attendance, initialParams: { sessionId: null } }),
            React.createElement(Stack.Screen, { name: 'ApplicationDetail', component: ApplicationDetail, initialParams: { playerId: null } }),
            React.createElement(Stack.Screen, { name: 'SquadDetail', component: SquadDetail, initialParams: { squadId: null } }),
            React.createElement(Stack.Screen, { name: 'Seasons', component: Seasons }),
            React.createElement(Stack.Screen, { name: 'NewSeason', component: NewSeason }),
            React.createElement(Stack.Screen, { name: 'Squads', component: Squads }),
            React.createElement(Stack.Screen, { name: 'NewSquad', component: NewSquad }),
            React.createElement(Stack.Screen, { name: 'Applications', component: Applications }),
            React.createElement(Stack.Screen, { name: 'NewApplication', component: NewApplication }),
            React.createElement(Stack.Screen, { name: 'AssignPlayer', component: AssignPlayer, initialParams: { playerId: null } }),
            React.createElement(Stack.Screen, { name: 'PlayerDetail', component: PlayerDetail, initialParams: { playerId: null } }),
            React.createElement(Stack.Screen, { name: 'SessionDetail', component: SessionDetail, initialParams: { sessionId: null } }),
            React.createElement(Stack.Screen, { name: 'NewSession', component: NewSession }),
            React.createElement(Stack.Screen, { name: 'FamilyReports', component: FamilyReports }),
            React.createElement(Stack.Screen, { name: 'RoleAdmin', component: RoleAdmin })
          )
        : auth.isAuthenticated
        ? React.createElement(Stack.Screen, { name: 'RoleSelection', component: RoleSelection })
        : React.createElement(Stack.Screen, { name: 'SignIn', component: SignInScreen })
    );
  };
  // @end:MainNavigator

  // @section:return @depends:[MainNavigator,imports]
  const styles = StyleSheet.create({ root: { flex: 1, width: '100%', height: '100%' } });
  return React.createElement(ThemeProvider, null,
    React.createElement(View, { style: styles.root, componentId: 'app-root' },
      React.createElement(StatusBar, { backgroundColor: backgroundColor, barStyle: 'light-content' }),
      React.createElement(MainNavigator)
    )
  );
  // @end:return
};
return ComponentFunction;