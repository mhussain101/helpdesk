// Settings (#140, #153, docs/DESIGN.md "Settings", baseline §1g, §1k): the menu pane and the Workspace or Email page
// beside it, with no tickets on screen. Only for who may (permissions.ts): any other staff member gets "not found". Under 1024 px one shows at a time:
// the menu, or the page with a "Settings" back link.
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { AppFrame, Pane } from "@/components/app-frame";
import { EmailSettingsForm } from "@/components/email-settings-form";
import { Icon } from "@/components/icon";
import { OwnDomain } from "@/components/own-domain";
import { SupportAddresses } from "@/components/support-addresses";
import { linkClass, pageTitleClass } from "@/components/ui";
import { WorkspaceSettingsForm } from "@/components/workspace-settings-form";
import { getMainDb } from "@/db/client";
import { storageShown } from "@/features/files/file-rules";
import { storageUsed } from "@/features/files/storage-used";
import { frameAccount } from "@/features/app-frame/frame-account";
import { timezoneList } from "@/features/auth/timezone";
import { subdomainChangeableOn } from "@/features/settings/change-subdomain";
import { emailSettings } from "@/features/settings/email-settings";
import { ownDomain } from "@/features/settings/own-domain";
import { supportAddresses } from "@/features/settings/support-addresses";
import { workspaceSettings } from "@/features/settings/workspace-settings";
import { addressDomain } from "@/features/tenancy/site";
import { ticketTime } from "@/features/tickets/ticket-times";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import type { StaffInWorkspace } from "@/features/workspaces/workspaces";
import { createDomainService } from "@/lib/domain-service";
import { regionLabel } from "@/lib/regions";

const focusRing = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text";

const pages = {
  workspace: { label: "Workspace", href: "/settings/workspace", Content: WorkspacePage },
  email: { label: "Email", href: "/settings/email", Content: EmailPage },
};

/** page: the one beside the menu. pageOpen: it was opened from the menu, so under 1024 px it shows in the menu's place. */
export async function SettingsScreen({ page, pageOpen }: { page: keyof typeof pages; pageOpen: boolean }) {
  const inWorkspace = await requireWorkspace();
  const { label, Content } = pages[page];
  const [content, { account, details }] = await Promise.all([Content(inWorkspace), frameAccount(inWorkspace)]);

  return (
    <AppFrame current="settings" account={account} details={details}>
      <Pane kind="menu" label="Settings" itemOpen={pageOpen}>
        <div className="flex flex-col gap-2 px-4 pt-2 pb-4">
          <BackLink href="/inbox">Back to inbox</BackLink>
          <h1 className={pageTitleClass}>Settings</h1>
        </div>
        <nav aria-label="Settings" className="border-t border-line lg:border-0 lg:px-2">
          {/* Beside the page, its link is the current one; alone on the screen, the menu is rows that open a page. */}
          {Object.entries(pages).map(([key, { label, href }]) => (
            <Fragment key={key}>
              <Link
                href={href}
                aria-current={key === page ? "page" : undefined}
                className={`hidden h-11 items-center rounded-lg px-3 text-sm font-semibold text-ink lg:flex ${
                  key === page ? "bg-selected-row shadow-[inset_3px_0_0_var(--color-accent-text)]" : "hover:bg-selected-row"
                } ${focusRing}`}
              >
                {label}
              </Link>
              <Link
                href={href}
                className={`flex h-14 items-center justify-between border-b border-line px-4 text-[15px] font-semibold text-ink lg:hidden ${focusRing}`}
              >
                {label}
                <Icon path="M9 6l6 6-6 6" className="size-4.5 text-muted" />
              </Link>
            </Fragment>
          ))}
        </nav>
      </Pane>
      <Pane kind="main" label={label} itemOpen={pageOpen}>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
          <div className="flex flex-col gap-2 lg:hidden">
            <BackLink href="/settings">Settings</BackLink>
            <h1 className={pageTitleClass}>{label}</h1>
          </div>
          <h2 className="hidden text-lg leading-tight font-semibold text-ink lg:block">{label}</h2>
          {content}
        </div>
      </Pane>
    </AppFrame>
  );
}

async function WorkspacePage(inWorkspace: StaffInWorkspace) {
  const main = await getMainDb();
  const settings = await workspaceSettings(main, inWorkspace);
  if (!settings) notFound();
  return (
    <WorkspaceSettingsForm
      values={{ workspaceName: settings.name, timezone: settings.timezone }}
      subdomain={settings.subdomain}
      domain={addressDomain()}
      dataRegion={regionLabel(settings.dataRegion)}
      timezones={timezoneList()}
      email={inWorkspace.staff.email}
      subdomainChangeableOn={await subdomainChangeableOn(main, inWorkspace)}
      storage={storageShown(await storageUsed(inWorkspace.db))}
    />
  );
}

async function EmailPage(inWorkspace: StaffInWorkspace) {
  const [settings, support, own] = await Promise.all([emailSettings(inWorkspace), supportAddresses(inWorkspace), ownDomain(inWorkspace)]);
  if (!settings || !support || !own) notFound();
  const { address, replyAddress, usedToday, ...values } = settings;
  const timezone = inWorkspace.workspace.timezone || "UTC";
  const shownDomain = () => {
    if (!own.domain) return null;
    const { checkedAt, ...domain } = own.domain;
    return { ...domain, checked: checkedAt && ticketTime(checkedAt, timezone) };
  };
  return (
    <EmailSettingsForm values={values} address={address} replyAddress={replyAddress} usedToday={usedToday}>
      <SupportAddresses
        builtIn={address}
        addresses={support.map(({ testedAt, ...one }) => ({ ...one, tested: testedAt && ticketTime(testedAt, timezone) }))}
      />
      {/* Only where the mail service has own domains: not on the live site before go-live. */}
      {createDomainService() && <OwnDomain builtIn={address} replyAddress={replyAddress} domain={shownDomain()} />}
    </EmailSettingsForm>
  );
}

function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <p className="text-sm">
      <Link href={href} className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
        <Icon path="M15 6l-6 6 6 6" className="size-4.5" />
        {children}
      </Link>
    </p>
  );
}
