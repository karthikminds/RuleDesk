import Link from 'next/link';
import { ContactLine, List, PolicyShell, Section } from '@/components/Policy';

export const metadata = {
  title: 'Terms of use',
  description: 'The rules for using RuleDesk.in: accounts, question papers and uploads, the free trial and paid plans, and our limits of responsibility.',
};

export default function TermsPage() {
  return (
    <PolicyShell
      title="Terms of use"
      intro={
        <p>
          These terms apply when you use RuleDesk.in (&ldquo;RuleDesk&rdquo;,
          &ldquo;we&rdquo;). By using the site or creating an account, you agree to
          them. If you do not agree, please do not use the site. Our{' '}
          <Link href="/privacy" className="text-brand underline">Privacy policy</Link>{' '}
          explains how we handle your data.
        </p>
      }
    >
      <Section title="1. What RuleDesk is">
        <p>
          RuleDesk collects previous-year question papers from central government
          recruitments and competitive exams, and adds practice tests, answers,
          explanations, the rule position behind each answer and progress tracking.
        </p>
        <p>
          <strong className="text-ink">
            RuleDesk is an independent site. It is not run by, connected with or
            endorsed by any ministry, department, recruitment board, commission or
            other government body.
          </strong>{' '}
          Always check notifications, syllabi and results on the official website of
          the body concerned.
        </p>
      </Section>

      <Section title="2. Answers are for practice">
        <p>
          Answers, explanations, rule positions and model answers are prepared by us
          for practice and learning. Official answer keys may differ, and rules and
          orders change over time. We work to keep the content accurate but cannot
          promise it is complete, correct or current. Do not treat it as legal advice
          or as an official interpretation of any rule. If you spot a mistake, please
          tell us through the{' '}
          <Link href="/feedback" className="text-brand underline">feedback form</Link>.
        </p>
      </Section>

      <Section title="3. Your account">
        <List>
          <li>You must be 18 or older to create an account.</li>
          <li>Give accurate details and keep your password to yourself.</li>
          <li>One account is for one person. Do not share or sell access to it.</li>
          <li>You are responsible for what happens under your account. Tell us at once if you think someone else has used it.</li>
        </List>
      </Section>

      <Section title="4. Question papers and copyright">
        <p>
          Question papers belong to the bodies that set them, and we credit each paper
          to its source. They are shared here for exam preparation. If you hold rights
          in a paper and want it removed, contact us and we will take it down promptly.
        </p>
        <p>
          The answers, explanations, rule positions, topic tests and the design of the
          site are our work. You may use them for your own preparation. You may not
          copy, scrape, republish or sell them, in whole or in large part, without our
          written permission.
        </p>
      </Section>

      <Section title="5. Papers you upload">
        <List>
          <li>
            Upload only question papers that you are free to share, such as papers
            released publicly or given to candidates. Do not upload anything
            confidential, anything from an exam that has not yet been held, or anything
            with other people&rsquo;s personal details on it.
          </li>
          <li>
            By uploading, you let us store, review, edit and publish the paper and its
            questions on RuleDesk, without payment beyond the free access described on
            the upload page.
          </li>
          <li>
            We decide whether to accept an upload. Free access is added only when we
            approve a paper, and we may withdraw it if an upload turns out to break
            these terms.
          </li>
        </List>
      </Section>

      <Section title="6. Acceptable use">
        <p>Please do not:</p>
        <List>
          <li>use bots or scripts to copy content or to overload the site;</li>
          <li>try to get around access limits, sign-in or payment;</li>
          <li>break, probe or attack the site&rsquo;s security;</li>
          <li>upload or send anything unlawful, abusive, misleading or harmful; or</li>
          <li>use the site in a way that breaks Indian law.</li>
        </List>
        <p>
          You are responsible for what you post on the discussion board, and we may hide
          or remove any post and stop an account from posting.
        </p>
        <p>We may suspend or close an account that breaks these rules.</p>
      </Section>

      <Section title="7. Free trial and paid plans">
        <p>
          RuleDesk is in a free trial run, and every paper is open to everyone. We may
          end the trial at any time. After that, some papers and features will need a
          paid plan (the RuleDesk Pass). Before you pay, we will show the price, what
          the plan includes and how long it lasts. Payments will be handled by a
          payment provider, and refunds will follow the refund policy published on the
          site at that time.
        </p>
        <p>
          We may add, change or remove papers and features. We will try to keep the
          site available, but it may sometimes be down for maintenance or reasons
          outside our control.
        </p>
      </Section>

      <Section title="8. Limits of our responsibility">
        <p>
          The site is provided &ldquo;as is&rdquo;. As far as the law allows, we are not
          responsible for any loss arising from your use of the site or from reliance
          on its content, including exam results. Where we are found responsible, our
          total liability is limited to the amount you paid us in the previous 12
          months. Nothing here limits rights you have under Indian law that cannot be
          limited.
        </p>
      </Section>

      <Section title="9. Closing your account">
        <p>
          You can stop using RuleDesk at any time and ask us to delete your account.
          We may close accounts that break these terms. Sections 4, 5 and 8 continue
          to apply after an account is closed.
        </p>
      </Section>

      <Section title="10. Changes and governing law">
        <p>
          We may update these terms. We will change the date at the top, and for
          important changes we will show a notice on the site or email you. Using the
          site after a change means you accept the new terms. These terms are governed
          by the laws of India, and courts in India have jurisdiction over any
          dispute.
        </p>
      </Section>

      <Section id="contact" title="11. Contact and grievances">
        <p>For questions, complaints, takedown requests or account deletion:</p>
        <ContactLine />
      </Section>
    </PolicyShell>
  );
}
