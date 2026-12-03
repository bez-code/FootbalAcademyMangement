const React = require('react');
const tokens = require('./tokens');
const colors = { primary: tokens.primaryColor, accent: tokens.accentColor, background: tokens.backgroundColor, card: tokens.cardColor, textPrimary: tokens.textPrimary, textSecondary: tokens.textSecondary };
const ThemeContext = React.createContext({ theme: { colors }, darkMode: true, toggleDarkMode: function() {}, visualDesign: tokens.visualDesign });
const ThemeProvider = function(props) {
  const value = React.useMemo(function() { return { theme: { colors }, darkMode: true, toggleDarkMode: function() {}, visualDesign: tokens.visualDesign }; }, []);
  return React.createElement(ThemeContext.Provider, { value }, props.children);
};
const useTheme = function() { return React.useContext(ThemeContext); };
module.exports = { ThemeContext, ThemeProvider, useTheme };