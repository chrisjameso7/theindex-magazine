import InfoPage from "@/components/InfoPage";
import { brand } from "@/lib/brand";
export const metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };
export default function Privacy() {
  return (
    <InfoPage title="Privacy." eyebrow="The Index">
      <p>Updated 22 December 2026</p>
      <p>{brand.fullName} is run by {brand.operator}. This page explains what information the site handles.</p>
      <h2>Website requests</h2>
      <p>Hosting and infrastructure providers process technical request data needed to serve pages, such as IP addresses, browser information, requested URLs and timestamps, for delivery, security and diagnostics.</p>
      <h2>Signing in to back entries</h2>
      <p>If you sign in to back chart entries, we store your email address, a cookie that keeps you signed in, and the entries you backed. We email you a one-time sign-in link through Resend. Fan totals are shown only as anonymous percentages.</p>
      <h2>Newsletter</h2>
      <p>If you subscribe, we store your email address with our email provider and use it only to send the newsletter. Every email has an unsubscribe link.</p>
      <h2>The Grid</h2>
      <p>Your Grid progress and streak are kept in your own browser’s storage. We record anonymous plays and guesses (with a random ID stored in your browser, not linked to your email) to show answer percentages.</p>
      <h2>Cookies, analytics and advertising</h2>
      <p>We use only essential cookies (for signing in). The site does not currently run advertising or marketing pixels. If that changes, this page and any required choices will be updated first.</p>
      <h2>Service providers</h2>
      <p>Cloudflare (hosting), Supabase (database) and Resend (email). Chart data comes from TMDB, Open Library and Wikimedia; posters and photos load from their servers.</p>
      <h2>Requests</h2>
      <p>For privacy questions or to delete your account and backs, email <a href={`mailto:${brand.privacyEmail}`}>{brand.privacyEmail}</a>.</p>
    </InfoPage>
  );
}
