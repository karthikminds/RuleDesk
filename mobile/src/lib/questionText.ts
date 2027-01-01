/**
 * A question's text, line by line as it should show (the element needs
 * whitespace-pre-line). Match lists, numbered statements and code keep each
 * line. Some papers were read from PDFs that cut a sentence wherever the
 * printed line ended; those cuts are joined back. Only line breaks change,
 * never a word. The app has the same function (mobile/src/lib/questionText.ts).
 */
const END = /[.?!:;।|]["”’')\]]*$/;
const ITEM = /^\(?([ivxlc]{1,5}|[a-z]|\d{1,2})\s*([.):\]](\s|$)|[–=-]\s)/i;
const GOES_ON = /([,(=+×÷−-]|(^|\s)(the|a|an|of|and|or|to|in|on|at|by|for|from|with|under|as|is|are|was|were|be|that|which|what|if|how|will|than|between|into|its|their|this|these|such|like|below|above))$/i;

export function questionText(raw: string | null | undefined): string {
  const lines = (raw ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
  const out: string[] = [];
  let joined = false; // the line before was itself the rest of a cut line
  lines.forEach((line, i) => {
    const before = i ? lines[i - 1] : '';
    const cut = Boolean(before && line) && !END.test(before) && !ITEM.test(line) && (
      /^[a-z]/.test(line) ? before.length >= 55 || joined
        : before.length >= 70 && GOES_ON.test(before)
    );
    if (cut) {
      const last = out.length - 1;
      out[last] += /[A-Za-z]-$/.test(before) ? line : ` ${line}`;
    } else {
      out.push(line);
    }
    joined = cut;
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** An option without the letter some papers print inside it ("b) ..."); the screen shows its own letters. */
export const optionText = (letter: string, text: string) =>
  text.replace(new RegExp(`^\\s*\\(?${letter}\\s*[).:]\\s*`, 'i'), '');
