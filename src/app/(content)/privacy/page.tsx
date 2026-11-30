import type { Metadata } from 'next';
import { Prose } from '@/components/Prose';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <Prose>
      <h1>Privacy</h1>
      <p>
        Short version: we store the minimum to build your stats, you decide what&rsquo;s public, and you can export or
        delete everything yourself at any time. This follows the Swiss Federal Act on Data Protection (revFADP).
      </p>
      <h2>What we store</h2>
      <ul>
        <li>Your PubliBike account id, to recognise you when you log in again.</li>
        <li>Your nickname and your visibility settings.</li>
        <li>
          Your rides: start and end station, start and end time, duration, vehicle type. Not vehicle numbers, invoices,
          prices or subscriptions.
        </li>
        <li>When you agreed to what (consent records), and a session cookie to keep you logged in.</li>
      </ul>
      <p>
        We don&rsquo;t store your name, email, address, payment details or PubliBike login. Your phone number and SMS
        code go from your browser straight to PubliBike, so our server never sees them. Your PubliBike login never
        leaves your device either: your browser fetches your rides from PubliBike and proves them to us with TLSNotary,
        a cryptographic proof that shows us the rides but hides the login. To check that proof our server briefly sees
        your PubliBike profile as PubliBike sends it (name, email and so on), keeps only your account id and throws the
        rest away. Your browser keeps the login and proves new rides at most once a day when you visit. Anyone with
        access to that browser could use the login, so log out on shared devices. Logging out, deleting your account or
        switching sync off logs it out at PubliBike. We use no ad trackers.
      </p>
      <h2>Analytics</h2>
      <p>
        We count page views with Umami, which we host ourselves on the same server. It sets no cookies and does not
        recognise you from one visit to the next. It records the page (without anything personal in the address), the
        referring site, your browser, device type and country. It also counts a few steps (a login code sent, a login or
        sync that worked or failed and why, a Wrapped video made, shared or downloaded) so we see where things break. It
        never sees who you are or anything about your rides.
      </p>
      <h2>What is public</h2>
      <p>Nothing, unless you switch on &ldquo;Show me on the leaderboards&rdquo;. If you do:</p>
      <ul>
        <li>Your nickname and totals (time, number of rides, distance) on the leaderboards and your profile page.</li>
        <li>
          If you also leave &ldquo;Show me on the map&rdquo; on: your best time per route, with the month but never the
          day or time, and roughly how often you rode it (&ldquo;10+&rdquo;), shown only on routes at least three riders
          share. Busy stations and popular routes on the map also only count once three riders use them.
        </li>
      </ul>
      <p>
        Your individual rides, your weekday/hour pattern and your most-used stations are shown only to you, because they
        could reveal where you live or work.
      </p>
      <h2>Your rights</h2>
      <ul>
        <li>Export: download all your data as JSON from your stats page.</li>
        <li>Delete: one button on your stats page deletes your account and rides for good.</li>
        <li>Withdraw consent: switch off visibility at any time.</li>
      </ul>
      <h2>Where it lives</h2>
      <p>
        On a server operated by Potential Hedge, behind Cloudflare. Contact:{' '}
        <span className="font-bold">publimaxxing@potentialhedge.com</span>.
      </p>
    </Prose>
  );
}
