import type { Locale } from "@repo/i18n/config";
import { sharedMessages } from "@repo/i18n/messages";
import { FormSkeleton } from "@repo/ui/dashboard/skeletons";
import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/auth";
import { FreshOnNavigation } from "@/components/fresh-on-navigation";
import { Notice, PageHeader } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { canChangeSensitiveClientData, canEditClients, canManagePortfolio } from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";
import { NewClientForm } from "./new-client-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).clients.new };
}

export default async function NewClientPage() {
  const locale = await getLocale();
  const dict = await getDictionary();
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        kicker={dict.menu.groups.relationship}
        title={dict.clients.new}
        description={dict.clients.newIntro}
      />
      <Suspense fallback={<FormSkeleton label={sharedMessages[locale].shell.loading} />}>
        <FreshOnNavigation>
          <NewClient locale={locale} />
        </FreshOnNavigation>
      </Suspense>
    </div>
  );
}

async function NewClient({ locale }: { locale: Locale }) {
  const [user, dict] = await Promise.all([requireUser(), getDictionary()]);
  if (!canEditClients(user)) return <Notice>{dict.common.noPermission}</Notice>;
  // Se a lista de consultores falhar, o cadastro segue sem o seletor preenchido.
  const consultants = await load(() => clientsApi.consultants());
  return (
    <NewClientForm
      locale={locale}
      t={dict.clients}
      errors={dict.errors}
      canChangeSensitive={canChangeSensitiveClientData(user)}
      consultants={"data" in consultants ? consultants.data : []}
      canManagePortfolio={canManagePortfolio(user)}
    />
  );
}
