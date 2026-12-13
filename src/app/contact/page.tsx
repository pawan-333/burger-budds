import { GlobalHeader } from "@/components/layout/GlobalHeader";
import { GlobalFooter } from "@/components/layout/GlobalFooter";
import { ContactStoreLink } from "@/components/layout/StoreAwareLinks";

export default function Contact() {
  return (
    <>
      <GlobalHeader />
      <main className="max-w-3xl mx-auto p-6 space-y-4">
        <h1 className="text-3xl font-bold">Contact Burger Budds</h1>
        <p>
          For order help, open your account and Raise a Concern. For outlet
          contact details, check below.
        </p>
        <ContactStoreLink />
        {process.env.BRAND_SUPPORT_PHONE && (
          <p>
            Brand support:{" "}
            <a href={"tel:" + process.env.BRAND_SUPPORT_PHONE}>
              {process.env.BRAND_SUPPORT_PHONE}
            </a>
          </p>
        )}
      </main>
      <GlobalFooter />
    </>
  );
}