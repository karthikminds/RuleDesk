import { Pressable, View } from 'react-native';
import { shareAnywhere, shareOnInstagram, shareOnTelegram, shareOnWhatsApp, type Shared } from '../lib/paperShare';
import { Button, Icon, s, type IconName } from './ui';

// The same icons and colours as the website's share row.
const APPS: { name: string; icon: IconName; colour: string; share: (p: Shared) => void }[] = [
  { name: 'WhatsApp', icon: 'logo-whatsapp', colour: '#1da851', share: shareOnWhatsApp },
  { name: 'Telegram', icon: 'paper-plane', colour: '#1f8fcc', share: shareOnTelegram },
  { name: 'Instagram', icon: 'logo-instagram', colour: '#d62976', share: shareOnInstagram },
];

/** Share, then one round button each for WhatsApp, Telegram and Instagram. */
export default function ShareRow({ shared }: { shared: Shared }) {
  return (
    <View style={s.row}>
      <Button title="Share" kind="ghost" icon="share-social-outline" style={{ flex: 1 }} onPress={() => shareAnywhere(shared)} />
      {APPS.map((a) => (
        <Pressable
          key={a.name}
          onPress={() => a.share(shared)}
          accessibilityRole="button"
          accessibilityLabel={`Share on ${a.name}`}
          style={({ pressed }) => [
            { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: a.colour },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Icon name={a.icon} size={23} color="#fff" />
        </Pressable>
      ))}
    </View>
  );
}
