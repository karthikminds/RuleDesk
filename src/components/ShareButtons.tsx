'use client';

import { useState } from 'react';
import Icon from './Icon';
import ShareIcon, { shareIconClass, shareIconStyle } from './ShareIcons';

/** Always the public address, even when the page was opened on another one. */
const SITE = 'https://ruledesk.in';

type Props = {
  title: string;
  text: string;
  path: string;
  /** Adds the WhatsApp, Telegram and Instagram icons beside Share. */
  apps?: boolean;
};

/**
 * Share and Copy link for a page. Share opens the phone's own share sheet
 * (WhatsApp, Telegram, mail and so on); where the browser has none, it opens WhatsApp.
 */
export default function ShareButtons({ title, text, path, apps = false }: Props) {
  const [copied, setCopied] = useState(false);
  const [instagram, setInstagram] = useState(false);
  const url = `${SITE}${path}`;
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  // Telegram puts the link first and the words on the next line.
  const telegram = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text.replace(/:$/, ''))}`;

  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); } catch { /* closed by the person */ }
      return;
    }
    window.open(whatsapp, '_blank', 'noopener');
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  async function copy() {
    await copyUrl();
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  // Instagram takes no link from a website, so the link is copied for pasting there.
  async function shareToInstagram() {
    await copyUrl();
    setInstagram(true);
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={share} className="btn btn-outline btn-sm">
          <Icon name="share" size={16} />Share
        </button>
        {apps && (
          <div className="flex gap-2">
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Share on WhatsApp" title="WhatsApp"
              className={shareIconClass} style={shareIconStyle('whatsapp')}>
              <ShareIcon app="whatsapp" />
            </a>
            <a href={telegram} target="_blank" rel="noopener noreferrer" aria-label="Share on Telegram" title="Telegram"
              className={shareIconClass} style={shareIconStyle('telegram')}>
              <ShareIcon app="telegram" />
            </a>
            <button type="button" onClick={shareToInstagram} aria-label="Share on Instagram" title="Instagram"
              className={shareIconClass} style={shareIconStyle('instagram')}>
              <ShareIcon app="instagram" />
            </button>
          </div>
        )}
        <button type="button" onClick={copy} className="btn btn-outline btn-sm" aria-live="polite">
          <Icon name="link" size={16} />{copied ? 'Link copied' : 'Copy link'}
        </button>
      </div>
      {apps && (
        <p role="status" className="mt-2 text-sm text-ink-2 empty:hidden">
          {instagram && (
            <>
              Link copied. Paste it in an Instagram chat.{' '}
              <a href="https://www.instagram.com/direct/inbox/" target="_blank" rel="noopener noreferrer"
                className="font-semibold text-brand hover:underline whitespace-nowrap">
                Open Instagram →
              </a>
            </>
          )}
        </p>
      )}
    </div>
  );
}
