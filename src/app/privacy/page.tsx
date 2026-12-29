import Link from 'next/link';
import { ContactLine, List, PolicyShell, Section } from '@/components/Policy';
import { analyticsOn } from '@/lib/analytics';
import { clarityOn } from '@/lib/clarity';
import { navFlags } from '@/lib/navFlags';

export const metadata = {
  title: 'Privacy policy',
  description: 'What RuleDesk.in collects about you, why, who handles it for us, and how to have it corrected or deleted.',
};

export default async function PrivacyPage() {
  const { dailyQuiz } = await navFlags();
  // The Google Analytics lines show only while Analytics is switched on.
  const ga = analyticsOn();
  // The Microsoft Clarity lines show only while Clarity is switched on.
  const clarity = clarityOn();
  return (
    <PolicyShell
      title="Privacy policy"
      updated={ga ? '29 December 2026' : undefined}
      intro={
        <>
          <p>
            RuleDesk.in (&ldquo;RuleDesk&rdquo;, &ldquo;we&rdquo;) is a practice site and
            Android app for central government recruitment and competitive exams. This
            page explains what we collect when you use the site or the app, why we collect it, who handles it
            for us and what you can ask us to do with it.
          </p>
          <p>
            We follow the Information Technology Act, 2000 and its rules, and the
            Digital Personal Data Protection Act, 2023 as it comes into force. We
            collect only what the site needs to work, and we do not sell your data.
          </p>
        </>
      }
    >
      <Section title="1. What we collect">
        <List>
          <li>
            <strong className="text-ink">Account details.</strong> Your name, email
            address and password when you sign up with email. We never see your
            password in plain text; it is stored as a secure hash by our
            authentication provider.
          </li>
          <li>
            <strong className="text-ink">Google sign-in.</strong> If you continue with
            Google, Google shares your name, email address and profile picture with
            us. We do not get your Google password or access to your Gmail, Drive or
            contacts.
          </li>
          <li>
            <strong className="text-ink">Your practice history.</strong> Tests you
            take, the answers you choose, scores, time taken, questions you save or
            mark as mistakes, revision sessions and study goals. This is what powers
            your dashboard and progress pages.
          </li>
          <li>
            <strong className="text-ink">Papers you upload.</strong> The file, its
            name and size, and the organisation, post, year and note you enter. Uploads
            are kept in private storage that only you and our reviewers can open.
          </li>
          <li>
            <strong className="text-ink">Discussion posts.</strong> What you post or
            report on the Discussion Desk, shown to other logged-in users with your
            first name and last initial (never your email).
          </li>
          {dailyQuiz && (
            <li>
              <strong className="text-ink">Daily quiz top 10.</strong> If your score is in a
              day&rsquo;s top 10, other logged-in users see it with your time and your first
              name, or the name you pick (never your email). You can hide your name there.
            </li>
          )}
          <li>
            <strong className="text-ink">Feedback.</strong> Your message, the page you
            sent it from, any contact detail you choose to add and, if you are signed
            in, your account.
          </li>
          <li>
            <strong className="text-ink">Searches.</strong> The words you type into the
            site&rsquo;s search boxes and how many results they found, kept without your
            account or any other detail about you, so we can see which papers people
            look for and add the missing ones.
          </li>
          <li>
            <strong className="text-ink">Technical data.</strong> Like most websites,
            our hosting and security providers record your IP address, browser type
            and the pages requested, to keep the site running and to stop abuse.
          </li>
        </List>
        {ga ? (
          <p>
            We do not collect payment card or bank details, and we do not use
            advertising cookies. We use Google Analytics to count visits and see which
            pages are used. It sets its own cookies and records the pages you open,
            how quickly they load, your browser and device type and your approximate
            location. We do not send
            your name or email address to Google Analytics.
          </p>
        ) : (
          <p>
            We do not collect payment card or bank details. We do not use advertising
            or tracking cookies, and we do not run third-party analytics.
          </p>
        )}
        {(ga || clarity) && (
          <p>
            The RuleDesk Android app itself has no analytics, advertising or tracking
            tools. When a button in the app opens a page of this website, that page
            works as described here.
          </p>
        )}
        <p>
          If something breaks in the Android app, the app sends us a short crash report: what went
          wrong, on which screen, the app version and the Android version. It has no name, email
          address, account or device ID.
        </p>
        <p>
          When the Android app opens, it asks Expo for updates and this website whether a new version is out.
          Expo gets a random number made when the app was installed, so it can count the phones it serves, along with the
          app and Android version. The number is not linked to your account, and a fresh install makes a new one.
        </p>
        {clarity && (
          <p>
            We also use Microsoft Clarity to see how pages are used. It records how
            you move through a page (clicks, taps, scrolling and mouse movement) to
            make heatmaps and replays of visits, along with your browser, device and
            approximate location. Text you type into boxes is hidden from it, and we
            do not send your name or email address to Clarity.
          </p>
        )}
      </Section>

      <Section title="2. Why we use it">
        <List>
          <li>To create your account, sign you in and keep you signed in.</li>
          <li>To score your tests and show your progress, mistakes and revision.</li>
          <li>To review uploaded papers and add free access to your account when one is approved.</li>
          <li>To send account emails, such as sign-up confirmation and password reset.</li>
          <li>To read feedback and fix problems on the site.</li>
          <li>To keep the site secure and to meet our legal duties.</li>
        </List>
        <p>
          We use your data on the basis of your consent, which you give when you sign
          up or send us something, and for these stated purposes only. We do not send
          you marketing emails.
        </p>
      </Section>

      <Section title="3. Who handles it for us">
        <p>We use a small number of service providers, each only for the job below:</p>
        <List>
          <li><strong className="text-ink">Supabase</strong>: database, sign-in and file storage.</li>
          <li><strong className="text-ink">Cloudflare</strong>: hosting, domain and security.</li>
          <li><strong className="text-ink">Google</strong>: &ldquo;Continue with Google&rdquo; sign-in, if you choose it.</li>
          <li><strong className="text-ink">Expo</strong>: sending updates to the Android app.</li>
          <li><strong className="text-ink">GitHub</strong>: keeping the Android app&rsquo;s file you download.</li>
          <li><strong className="text-ink">Resend</strong>: sending account emails from noreply@ruledesk.in.</li>
          {ga && (
            <li><strong className="text-ink">Google Analytics</strong>: counting visits, the pages people open and how quickly they load, so we know which parts of the site are used and where it is slow.</li>
          )}
          {clarity && (
            <li><strong className="text-ink">Microsoft Clarity</strong>: heatmaps and replays of how pages are used, so we can see where people get stuck.</li>
          )}
          <li>
            <strong className="text-ink">A payment provider</strong> such as Razorpay,
            once paid plans start. It will collect your payment details directly; we
            will only receive the payment status and amount.
          </li>
        </List>
        <p>
          Some of these providers store data on servers outside India. They are bound
          by their own security and privacy terms. We do not share your data with
          anyone else, except when the law requires it, for example on a valid order
          from a court or government authority.
        </p>
      </Section>

      <Section title="4. Cookies">
        {ga ? (
          <p>
            We use the cookies needed to keep you signed in and to protect the site,
            and Google Analytics cookies (named _ga) that count visits. You can block
            cookies in your browser, or turn off Google Analytics with Google&rsquo;s
            opt-out browser add-on, but you will not be able to sign in without the
            sign-in cookies.{clarity && ' Microsoft Clarity also sets its own cookies (named _clck and _clsk) to group the pages of one visit.'}
          </p>
        ) : (
          <p>
            We use only the cookies needed to keep you signed in and to protect the site.
            You can block cookies in your browser, but you will not be able to sign in
            without them.
          </p>
        )}
      </Section>

      <Section title="5. How long we keep it">
        <List>
          <li>Account details and practice history: while your account is open.</li>
          <li>Uploaded papers: while we review them, and afterwards for our records of the paper archive.</li>
          <li>Feedback: as long as it is useful for improving the site.</li>
          <li>App crash reports: up to six months after the fault was last seen.</li>
          <li>Technical logs: for a short period set by our hosting and security providers.</li>
        </List>
        <p>
          You can delete your account yourself, in the app under Me or on the{' '}
          <Link href="/delete-account" className="text-brand underline">delete account page</Link>.
          Your account, practice history and uploads are then deleted at once. If you
          ask us to do it instead, we do it within 30 days. We keep something longer
          only if the law requires it.
        </p>
      </Section>

      <Section title="6. Your rights">
        <p>You can ask us to:</p>
        <List>
          <li>tell you what personal data we hold about you and how we use it;</li>
          <li>correct or update data that is wrong or incomplete;</li>
          <li>delete your account and your data;</li>
          <li>withdraw your consent, which means closing your account; and</li>
          <li>name someone who can use these rights for you if you die or cannot act yourself.</li>
        </List>
        <p>
          You can also take a complaint to the Data Protection Board of India once it
          is set up, though we would like the chance to fix it first.
        </p>
      </Section>

      <Section title="7. Security">
        <p>
          The site runs only over HTTPS. Each person&rsquo;s data is protected by
          access rules in our database, so other users cannot read it, and uploads sit
          in private storage. No system is perfectly secure, but if a breach affects
          your data, we will tell you and the authorities as the law requires.
        </p>
      </Section>

      <Section title="8. Children">
        <p>
          RuleDesk is meant for people aged 18 or over preparing for recruitment
          exams. We do not knowingly collect data from anyone under 18. If you believe
          a child has signed up, tell us and we will delete the account.
        </p>
      </Section>

      <Section title="9. Changes to this policy">
        <p>
          We may update this policy as the site grows, for example when paid plans
          start. We will change the date at the top, and for important changes we will
          show a notice on the site or email you.
        </p>
      </Section>

      <Section id="contact" title="10. Contact and grievances">
        <ContactLine />
        <p>
          See also our{' '}
          <Link href="/terms" className="text-brand underline">Terms of use</Link>.
        </p>
      </Section>
    </PolicyShell>
  );
}
