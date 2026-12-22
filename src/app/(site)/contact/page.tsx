import InfoPage from "@/components/InfoPage";
import { brand } from "@/lib/brand";
export const metadata = { title: "Contact", alternates: { canonical: "/contact" } };
export default function Contact() {
  return (
    <InfoPage title="Get in touch." eyebrow="The Index">
      <h2>Chart questions and corrections</h2>
      <p><a href={`mailto:${brand.contactEmail}`}>{brand.contactEmail}</a></p>
      <p>For a correction, include the chart or page link and what you think is wrong (a wrong photo, a mixed-up title, a missing entry).</p>
      <h2>Privacy requests</h2>
      <p><a href={`mailto:${brand.privacyEmail}`}>{brand.privacyEmail}</a></p>
      <h2>Publisher</h2>
      <p>Published by {brand.operator}.</p>
    </InfoPage>
  );
}
