import { Pressable } from 'react-native';
import { openSearch } from '../lib/openSearch';
import { C } from '../lib/theme';
import { Icon } from './ui';

/** The search of the whole app, at the top right of every screen (src/app/search.tsx). */
export function SearchButton({ inset = 0 }: { inset?: number }) {
  return (
    <Pressable onPress={() => openSearch()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Search RuleDesk"
      style={({ pressed }) => ({
        width: 38, height: 38, marginRight: inset, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? C.brandLine : C.brandSoft,
      })}>
      <Icon name="search" size={20} color={C.brand} />
    </Pressable>
  );
}
