import { Text, View } from 'react-native';
import { inviteShare } from '../lib/dailyQuiz';
import { C } from '../lib/theme';
import ShareRow from './ShareRow';
import { s } from './ui';

/** The share row that invites others to take one day's quiz, whether or not the student has taken it. */
export function DailyInvite({ date, today, questions, minutes }: {
  date: string; today: boolean; questions: number; minutes: number;
}) {
  return (
    <View style={{ marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line, gap: 10 }}>
      <Text style={[s.body, { fontWeight: '700' }]}>Invite others to take {today ? 'today’s' : 'this'} quiz</Text>
      <ShareRow shared={inviteShare(questions, minutes, date, today)} />
    </View>
  );
}
