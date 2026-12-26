import { Alert, Clipboard, Linking, Share } from 'react-native';
import { SITE } from './supabase';
import type { PaperRowT } from './types';

/** The words sent with a shared paper, and the paper's public page on the website. */
export type Shared = { text: string; url: string };

/** The website uses the same words (src/lib/paperShare.ts on main); change both. */
export function paperShare({ title, slug, paper_type, count }: Pick<PaperRowT, 'title' | 'slug' | 'paper_type'> & { count: number }): Shared {
  const questions = `${count} question${count === 1 ? '' : 's'}`;
  const inside = count < 1 || paper_type === 'skill_test' ? null
    : paper_type === 'descriptive' ? `${questions} with model answers` : `${questions} with answers`;
  return { text: `${title}${inside ? `. ${inside}` : ''}, on RuleDesk:`, url: `${SITE}/paper/${slug}` };
}

/** Opens the app itself; when it isn't installed, its page in the browser. */
async function open(app: string, web: string) {
  try {
    await Linking.openURL(app);
  } catch {
    await Linking.openURL(web).catch(() => {});
  }
}

/** The phone's own list of apps to share with. */
export function shareAnywhere({ text, url }: Shared) {
  void Share.share({ message: `${text} ${url}` }).catch(() => {});
}

export function shareOnWhatsApp({ text, url }: Shared) {
  const message = encodeURIComponent(`${text} ${url}`);
  void open(`whatsapp://send?text=${message}`, `https://wa.me/?text=${message}`);
}

/** Telegram puts the link first and the words on the next line. */
export function shareOnTelegram({ text, url }: Shared) {
  const query = `url=${encodeURIComponent(url)}&text=${encodeURIComponent(text.replace(/:$/, ''))}`;
  void open(`tg://msg_url?${query}`, `https://t.me/share/url?${query}`);
}

/** Instagram takes no link from another app this way, so the link is copied for pasting there. */
export function shareOnInstagram(shared: Shared) {
  try {
    // Still part of React Native 0.88, so it needs no new APK. When an upgrade
    // drops it, use expo-clipboard with the next APK.
    Clipboard.setString(shared.url);
  } catch {
    shareAnywhere(shared);
    return;
  }
  Alert.alert('Link copied', 'Paste it in an Instagram chat.', [
    { text: 'Close', style: 'cancel' },
    { text: 'Open Instagram', onPress: () => { void Linking.openURL('https://www.instagram.com/direct/inbox/').catch(() => {}); } },
  ]);
}
