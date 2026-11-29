import type { Metadata } from 'next';
import { Prose } from '@/components/Prose';

export const metadata: Metadata = { title: 'About' };

export default function About() {
  return (
    <Prose>
      <h1>About publimaxxing</h1>
      <p>
        publimaxxing turns your PubliBike ride history into leaderboards, route records and personal stats, in every
        town with PubliBike bikes. It is a fan project by <a href="https://potentialhedge.com">Potential Hedge</a>.
      </p>
      <h2>Not affiliated with PubliBike</h2>
      <p>
        publimaxxing is{' '}
        <strong>
          not affiliated with, endorsed by, sponsored by or otherwise connected to PubliBike AG, Velospot or PostAuto
        </strong>
        . &ldquo;PubliBike&rdquo; and &ldquo;Velospot&rdquo; are their trademarks; we use the names only to say whose
        bikes we&rsquo;re talking about. For anything about your PubliBike account, rentals or billing, contact{' '}
        <a href="https://www.publibike.ch">PubliBike</a> directly.
      </p>
      <h2>How it works</h2>
      <ul>
        <li>
          You enter your PubliBike phone number and the code from PubliBike&rsquo;s usual login SMS. Your browser sends
          both straight to PubliBike; they never pass through our server.
        </li>
        <li>
          Your browser hands us the resulting PubliBike session once. We use it to read your ride history (read-only
          calls: we can&rsquo;t and don&rsquo;t rent, unlock or pay for anything), then log it out at PubliBike. We
          never store it. To fetch new rides, log in again, or tick &ldquo;Keep me synced&rdquo;: then your browser
          keeps the session and hands it to us at most once a day when you visit.
        </li>
        <li>You can delete everything from your stats page at any time.</li>
        <li>
          Station names and locations come from the open GBFS feed on{' '}
          <a href="https://sharedmobility.ch">sharedmobility.ch</a> (Swiss Federal Office of Energy).
        </li>
      </ul>
      <h2>Fair play</h2>
      <p>
        Route records only count rides between two different stations that take at least a minute and are slower than 40
        km/h in a straight line. Times are what PubliBike recorded: from unlock to lock. Ride safely: no record is worth
        a red light.
      </p>
      <h2>If you&rsquo;re from PubliBike</h2>
      <p>
        Hi! If you&rsquo;d like us to change something or stop, write to{' '}
        <span className="font-bold">publimaxxing@potentialhedge.com</span> and we will.
      </p>
    </Prose>
  );
}
