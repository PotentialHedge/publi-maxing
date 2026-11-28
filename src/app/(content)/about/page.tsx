import type { Metadata } from 'next';
import { Prose } from '@/components/Prose';

export const metadata: Metadata = { title: 'About' };

export default function About() {
  return (
    <Prose>
      <h1>About publimaxxing</h1>
      <p>
        publimaxxing turns your PubliBike ride history into leaderboards, route records and personal stats for Zürich.
        It is a fan project by <a href="https://potentialhedge.com">Potential Hedge</a>.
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
        <li>You enter your PubliBike phone number. PubliBike sends you its usual login SMS.</li>
        <li>
          With that code we log in to PubliBike&rsquo;s web API on your behalf, once, and read your ride history. We
          make read-only calls: we can&rsquo;t and don&rsquo;t rent, unlock or pay for anything.
        </li>
        <li>
          Unless you turn on nightly re-sync, we log that session out at PubliBike straight after the import and keep no
          login. You can delete everything from your stats page at any time.
        </li>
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
        <span className="font-bold">agent.benedict@potentialhedge.com</span> and we will.
      </p>
    </Prose>
  );
}
