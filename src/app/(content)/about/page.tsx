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
          Your PubliBike login never leaves your device. Your browser reads your ride history from PubliBike itself
          (read-only calls: nothing can rent, unlock or pay for anything) and proves it to us with a cryptographic proof
          (<a href="https://tlsnotary.org">TLSNotary</a>): our server relays the encrypted connection, then checks that
          the rides really came from PubliBike, while the login stays hidden from it.
        </li>
        <li>
          With &ldquo;Keep me synced&rdquo; (on unless you switch it off) your browser keeps the login and does this
          again when you visit, at most once a day. Switching it off, logging out or deleting your account logs it out
          at PubliBike.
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
