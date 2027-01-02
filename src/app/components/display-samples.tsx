"use client";
// The parts of /components (#224) that only show something: badges and icons, messages, and layout.
import { CcChip } from "@/components/cc-chip";
import { CopyButton } from "@/components/copy-button";
import { CustomerMenu } from "@/components/customer-menu";
import { DeliveryMark } from "@/components/delivery-mark";
import { ToastCard } from "@/components/delivery-news";
import { EmptyState } from "@/components/empty-state";
import { FileChip, FileList, HeldFilesLine, LeftOutLine, MessageFiles, RequestFiles } from "@/components/file-chip";
import { FilesButton } from "@/components/files-sheet";
import {
  alertIcon,
  backIcon,
  circledTickIcon,
  clockIcon,
  crossedEnvelopeIcon,
  customersIcon,
  fileIcon,
  infoIcon,
  Icon,
  inboxIcon,
  lockIcon,
  paperclipIcon,
  settingsIcon,
} from "@/components/icon";
import { ListMenu } from "@/components/list-menu";
import { Logo } from "@/components/logo";
import { ReadOnlyValue } from "@/components/read-only-value";
import { SearchBox } from "@/components/search-box";
import { CcTag, PriorityMark, RequestStatusBadge, StatusBadge } from "@/components/ticket-marks";
import { Button, Card, Notice, PageBanner, Pill } from "@/components/ui";
import { REQUEST_STATUS_LABELS } from "@/features/portal/request-status";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/features/tickets/labels";
import { ComponentSamples, Sample, SampleSection } from "./samples";

const TOM = "tom@example.com";
const deliveries = [
  ["Sending", { state: "sending", to: TOM, delivered: [], failed: [] }],
  ["Emailed", { state: "sent", to: TOM, delivered: [], failed: [] }],
  ["Delivered", { state: "sent", to: TOM, delivered: [TOM], failed: [] }],
  ["Couldn't be delivered", { state: "bounced", to: TOM, delivered: [], failed: [TOM] }],
  ["Files as links", { state: "sent", to: TOM, delivered: [TOM], failed: [], asLinks: true }],
  ["With an upload link", { state: "sent", to: TOM, delivered: [TOM], failed: [], withUploadLink: true }],
  ["Several people", { state: "bounced", to: TOM, cc: ["sam@example.com"], delivered: [TOM], failed: ["sam@example.com"] }],
  ["Not sent", { state: "failed", to: TOM, delivered: [], failed: [] }],
  ["Not sent, limit used up", { state: "limit", to: TOM, delivered: [], failed: [] }],
  ["Not sent, too few left", { state: "limit", to: TOM, cc: ["sam@example.com"], left: 1, dayLimit: 1000, delivered: [], failed: [] }],
  ["Customer suspended", { state: "suspended", to: TOM, delivered: [], failed: [] }],
  ["Not emailed", null],
] as const;

const icons = { inboxIcon, customersIcon, settingsIcon, lockIcon, clockIcon, circledTickIcon, alertIcon, crossedEnvelopeIcon, infoIcon, paperclipIcon, fileIcon, backIcon };

export function BadgeSamples() {
  return (
    <SampleSection title="Badges and icons">
      <ComponentSamples name="StatusBadge">
        {/* Not Closed: it isn't shown until Release 7 and has no colours yet. */}
        {(["new", "open", "pending", "on_hold", "solved"] as const).map((status) => (
          <Sample key={status} caption={STATUS_LABELS[status]}>
            <div>
              <StatusBadge status={status} />
            </div>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="RequestStatusBadge">
        {(["open", "awaiting_reply", "solved"] as const).map((status) => (
          <Sample key={status} caption={REQUEST_STATUS_LABELS[status]}>
            <div>
              <RequestStatusBadge status={status} />
            </div>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="PriorityMark">
        {(["high", "urgent"] as const).map((priority) => (
          <Sample key={priority} caption={PRIORITY_LABELS[priority]}>
            <div>
              <PriorityMark priority={priority} />
            </div>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="DeliveryMark">
        {deliveries.map(([caption, delivery]) => (
          <Sample key={caption} caption={caption}>
            <div className="relative flex">
              <DeliveryMark delivery={delivery && { left: null, dayLimit: null, ...delivery, attempt: 1, asLinks: "asLinks" in delivery, withUploadLink: "withUploadLink" in delivery, cc: "cc" in delivery ? [...delivery.cc] : [], delivered: [...delivery.delivered], failed: [...delivery.failed] }} />
            </div>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="Pill">
        {(["Available", "Taken", "Suspended"] as const).map((word) => (
          <Sample key={word} caption={word}>
            <div>
              <Pill tone={word.toLowerCase() as "available" | "taken" | "suspended"}>{word}</Pill>
            </div>
          </Sample>
        ))}
        <Sample caption="Unverified">
          <div>
            <Pill tone="unverified">Not verified yet</Pill>
          </div>
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="CcChip">
        {[false, true].map((suspended) => (
          <Sample key={String(suspended)} caption={suspended ? "Suspended" : "Normal"}>
            <ul>
              <CcChip cc={{ id: "sam", name: "Sam Lee", suspended }} onRemove={() => {}} />
            </ul>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="FileChip">
        {(["Normal", "Uploading", "Long name"] as const).map((caption) => (
          <Sample key={caption} caption={caption}>
            <FileList>
              <FileChip name={caption === "Long name" ? "Invoice for the replacement lid and its delivery, December 2026.pdf" : "lid-photo.jpg"} size={2.4 * 1024 * 1024} uploading={caption === "Uploading"} onRemove={() => {}} />
            </FileList>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="MessageFiles">
        <Sample caption="Not a picture">
          <MessageFiles files={[{ id: "sample", name: "invoice.pdf", size: 300 * 1024, picture: false }]} />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="RequestFiles">
        <Sample caption="Not a picture">
          <RequestFiles files={[{ id: "sample", name: "invoice.pdf", size: 300 * 1024, picture: false }]} />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="LeftOutLine">
        <Sample caption="Under a customer's email">
          <LeftOutLine leftOut={[{ name: "order.zip", reason: "type" }]} />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="HeldFilesLine">
        <Sample caption="On a held message">
          <HeldFilesLine files={[{ name: "lid.jpg", size: 2 * 1024 * 1024 }, { name: "invoice.pdf", size: 300 * 1024 }]} />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="FilesButton">
        <Sample caption="Opens the Files sheet">
          <div>
            <FilesButton
              files={[
                { id: "sample", name: "orders.xlsx", size: 2.4 * 1024 * 1024, picture: false, from: "Tom Baker", at: { text: "26 Dec 2026, 09:14", iso: "2026-12-26T09:14:00Z" } },
                { id: "sample-2", name: "Invoice for the replacement lid and its delivery, December 2026.docx", size: 300 * 1024, picture: false, from: "Priya Shah", at: { text: "26 Dec 2026, 08:50", iso: "2026-12-26T08:50:00Z" } },
              ]}
            />
          </div>
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="CcTag">
        <Sample caption="Normal">
          <div>
            <CcTag />
          </div>
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="Icon">
        {Object.entries(icons).map(([name, path]) => (
          <Sample key={name} caption={name}>
            <div className="text-ink">
              <Icon path={path} />
            </div>
          </Sample>
        ))}
      </ComponentSamples>
      <ComponentSamples name="Logo">
        <Sample caption="Normal">
          <div className="py-4">
            <Logo />
          </div>
        </Sample>
        <Sample caption="On the sign-up panel">
          <div className="rounded-field bg-accent-deep p-4">
            <Logo onPanel />
          </div>
        </Sample>
      </ComponentSamples>
    </SampleSection>
  );
}

export function MessageSamples() {
  return (
    <SampleSection title="Messages">
      <ComponentSamples name="Notice">
        <Sample caption="Success">
          <Notice tone="success">This is a success message.</Notice>
        </Sample>
        <Sample caption="Danger">
          <Notice tone="danger">This is a danger message.</Notice>
        </Sample>
        <Sample caption="Information">
          <Notice tone="info">This is an information message.</Notice>
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="ToastCard">
        <Sample caption="Emailed">
          <ToastCard look="emailed" words={`Emailed to ${TOM}`} />
        </Sample>
        <Sample caption="Not sent">
          <ToastCard look="failed" words="Not sent" />
        </Sample>
        <Sample caption="Couldn't be delivered">
          <ToastCard look="failed" words={`Couldn't be delivered to ${TOM}`} />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="PageBanner">
        <Sample caption="Normal" wide>
          <PageBanner>This is a page banner.</PageBanner>
        </Sample>
      </ComponentSamples>
    </SampleSection>
  );
}

/** A choice goes nowhere here, so the one chosen stays the same. */
const choices = (menu: string, labels: string[]) =>
  labels.map((label, index) => ({ label, href: `#${menu}-${index}`, chosen: index === 0 }));

export function LayoutSamples() {
  return (
    <SampleSection title="Layout">
      <ComponentSamples name="ListMenu">
        <Sample caption="Opens from the left">
          <ListMenu label="Status" current="All" items={choices("status", ["All statuses", "Open", "Solved"])} />
        </Sample>
        <Sample caption="Opens from the right">
          <ListMenu label="Sort" current="Updated" items={choices("sort", ["Updated", "Created"])} align="right" />
        </Sample>
        <Sample caption="On a customer's page">
          <ListMenu label="Status" current="Solved" items={choices("request-status", ["Solved", "Open"])} size="page" />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="SearchBox">
        <Sample caption="In the app">
          <SearchBox value="" />
        </Sample>
        <Sample caption="On a customer's page">
          <SearchBox value="" by="customer" />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="CustomerMenu">
        <Sample caption="Normal">
          <CustomerMenu name="Tom Baker" initials="TB" email="tom@example.com" signOut={async () => {}} />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="Card">
        <Sample caption="Normal" wide>
          <Card>This is a card.</Card>
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="EmptyState">
        <Sample caption="With a button">
          <EmptyState
            title="No tickets yet."
            action={
              <Button look="primary" size="small">
                New ticket
              </Button>
            }
          >
            When customers get in touch, their requests appear here.
          </EmptyState>
        </Sample>
        <Sample caption="Title only">
          <EmptyState title="No deleted tickets." />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="ReadOnlyValue">
        <Sample caption="Normal">
          <ReadOnlyValue label="Subdomain">acme.chatnow.help</ReadOnlyValue>
        </Sample>
        <Sample caption="Help text">
          <ReadOnlyValue label="Subdomain" help="This is help text.">
            acme.chatnow.help
          </ReadOnlyValue>
        </Sample>
        <Sample caption="With a button">
          <ReadOnlyValue label="Subdomain" action={<CopyButton text="acme.chatnow.help" />}>
            acme.chatnow.help
          </ReadOnlyValue>
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="CopyButton">
        <Sample caption="Normal">
          <div>
            <CopyButton text="acme.chatnow.help" />
          </div>
        </Sample>
        <Sample caption="In a table">
          <div>
            <CopyButton asText text="acme.chatnow.help" label="Copy name" />
          </div>
        </Sample>
      </ComponentSamples>
    </SampleSection>
  );
}
