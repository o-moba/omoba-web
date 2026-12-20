import styles from './game-privacy.module.css';

const contact = 'wotorimovako@gmail.com';

export function GamePrivacy() {
  return <main lang="en" className={styles.notice}>
    <header>
      <a href="https://www.omoba.io/">OMOBA</a> · International edition
      <h1>Game privacy policy</h1>
      <p>Effective 20 December 2026 · Version 1</p>
      <p>Dmitrii Pavlovich Sobolev, an individual entrepreneur registered in Russia, operates the international OMOBA game and account service. Email <a href={'mailto:' + contact}>{contact}</a> about your information.</p>
      <p><a href="#requests">Request account deletion or access</a> · <a href="https://omoba.ru/privacy" lang="ru">Политика российского сервиса</a> · <a href="https://www.omoba.io/privacy">Website privacy</a></p>
    </header>
    <section>
      <h2>When you start the game</h2>
      <p>On first launch, even before offline practice, the game needs a network connection to identify your service region. The region service at account.omoba.ru in Russia receives your IP address and estimates the country using a local IP database. This request carries no player key or email. A VPN can affect the result. The game remembers the confirmed region on your device. Russian and international accounts are separate.</p>
      <p>The game also checks service availability and compatible versions. Network services receive your IP address, request times and technical details such as client version. We use connection records and address-derived identifiers to limit abuse and diagnose failures.</p>
    </section>
    <section>
      <h2>What stays on your device</h2>
      <p>Offline practice runs on your device and does not add a result to your online career. Preferences, local practice settings and the private device key are stored locally. Photos you select for your profile or a hero’s face and imported face animations are rendered locally. This feature does not send your photos to other players or use them to identify you. You can change or remove your selection in the game.</p>
    </section>
    <section>
      <h2>Accounts and online play</h2>
      <p>Available features vary by region and server. We use your public device key, player identifier, name, tag, registration and agreement records to maintain your profile and authorize devices. If you use email verification, the delivery service receives your email address. The account service uses a protected identifier derived from your email or sign-in provider account to recognize you.</p>
      <p>We process gameplay actions, hero selections, equipment, results, participation, rankings and interactions to run matches, support reconnection and detect unfair play. Players can see your public profile, match activity and results through game features such as leaderboards. Party and friendship features use your in-game connections, invitations and presence. They do not require access to your phone’s address book.</p>
      <p>Messages and reactions go to the players in the relevant channel. We may review reports, related messages and moderation history to address abuse. Avoid sharing private details in chat. If you contact support, we use your email and the information you send to resolve the issue.</p>
      <p>If you link an Ekza account, the services exchange identifiers and ownership information to check available items. If App Store purchases are enabled, Apple handles payment. We use signed transaction details, product identifiers and account associations to verify or restore benefits. We do not receive your payment card number.</p>
    </section>
    <section>
      <h2>Why we use data and who receives it</h2>
      <p>We use information to provide the services you request, protect players and systems, meet legal obligations and, where required, act on your consent. Our legitimate interests include preventing fraud, keeping the game reliable and enforcing fair play. We do not sell player data or use it for cross-app advertising tracking.</p>
      <p>Hosting and network providers process traffic and service records. Vercel hosts the international portal. Google processes email sent to our Gmail support address. Where enabled, identity, store and email delivery providers process the details needed for their services. We may disclose information when required by law or to protect people against abuse.</p>
      <p>Depending on the region and providers you use, information may be processed outside your country, including in Russia for the initial region check. Contact us for information about the providers, processing locations and transfer safeguards that apply to your account.</p>
    </section>
    <section>
      <h2>How long we keep information</h2>
      <p>We keep profile data while providing your account. The default cleanup removes unused profiles after 30 days if they have no match, linked sign-in, social connection or other dependency. Verification codes expire. Completed matches, standings and moderation decisions can outlast a session or account when needed to preserve other players’ records and prevent abuse.</p>
      <p>We retain security logs, support correspondence and transaction records for as long as needed to investigate incidents, resolve requests or meet legal duties. Backup copies may remain until rotation. Removing the game clears local app data but does not delete your server profile. You may lose access if you remove your only device key.</p>
    </section>
    <section id="requests">
      <h2>Access, correction and deletion</h2>
      <p>To request account deletion, <a href={'mailto:' + contact + '?subject=Delete%20my%20OMOBA%20account'}>email the OMOBA operator</a> with your player name, tag and service region. You can do this without signing in. We may ask you to verify account control. Never send a private key, password, recovery code or login code.</p>
      <p>We review requests, remove or de-identify eligible records and explain any information we must retain. Depending on applicable law, you may request a copy, correction, restriction, portability or erasure, object to processing, withdraw consent for future processing or complain to your local data protection authority.</p>
      <p>Children under 12 should not register. If you are a minor, review this policy with a parent or guardian. Guardians may contact us to request review or deletion of a child’s data.</p>
      <p>We publish changes on this page with a new effective date. For questions or to exercise your rights, write to <a href={'mailto:' + contact}>{contact}</a>.</p>
    </section>
  </main>;
}
