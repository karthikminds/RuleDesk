import { Pressable, Text } from 'react-native';
import { scoreShare } from '../lib/dailyQuiz';
import { shareOnWhatsApp } from '../lib/paperShare';
import { Icon, s } from './ui';

/** Opens WhatsApp with the student's score and the link to the Daily quiz filled in. */
export function WhatsAppScore({ score, total, date }: { score: number; total: number; date: string }) {
  return (
    <Pressable onPress={() => shareOnWhatsApp(scoreShare(score, total, date))} accessibilityRole="button" accessibilityLabel="Share my score on WhatsApp"
      style={({ pressed }) => [s.btn, s.row, { backgroundColor: '#1da851' }, pressed && { opacity: 0.85 }]}>
      <Icon name="logo-whatsapp" size={20} color="#fff" />
      <Text style={[s.btnText, { color: '#fff' }]}>Share my score</Text>
    </Pressable>
  );
}
