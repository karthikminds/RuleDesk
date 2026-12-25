'use client';

import { useState } from 'react';
import Icon from './Icon';

/** Always the public address, even when the page was opened on another one. */
const SITE = 'https://ruledesk.in';

/**
 * Share and Copy link for a page. Share opens the phone's own share sheet
 * (WhatsApp, Telegram, mail and so on); where the browser has none, it opens WhatsApp.
 */
export default function ShareButtons({ title, text, path }: { title: string; text: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${SITE}${path}`;

  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); } catch { /* closed by the person */ }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Copy this link', url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={share} className="btn btn-outline btn-sm">
        <Icon name="share" size={16} />Share
      </button>
      <button type="button" onClick={copy} className="btn btn-outline btn-sm" aria-live="polite">
        <Icon name="link" size={16} />{copied ? 'Link copied' : 'Copy link'}
      </button>
    </div>
  );
}
