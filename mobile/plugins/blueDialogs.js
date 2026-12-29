const { withAndroidStyles, AndroidConfig } = require('expo/config-plugins');

/** Android's own question boxes ("Submit the test?") and the text cursor in RuleDesk blue instead of Android's green. */
module.exports = (config) => withAndroidStyles(config, (c) => {
  c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, {
    add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: 'colorAccent', value: '#1d4ed8',
  });
  return c;
});
