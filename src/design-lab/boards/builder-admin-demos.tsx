"use client";

import { useState, type ReactNode } from "react";
import { PriceTrendsEditor, type PriceTrendRow } from "@/components/domain/price-trends-editor";
import type { ProjectFieldValues } from "@/components/domain/project-fields";
import { ProjectEditingBanner } from "@/components/domain/project-editing-banner";
import { ProjectStepAdmin } from "@/components/domain/project-step-admin";
import {
  ReraFollowUpAlerts,
  type ReraFollowUpRow,
} from "@/components/domain/rera-follow-up-alerts";
import { Select } from "@/components/ui/select";
import { Specimen, Stage } from "../frame";
import { EMPTY, FILLED } from "./admin-project-form-demos";
import { BuilderWizard, useBuilderWords, useProjectValues, useStepOptions } from "./builder-parts";
import { useTranslations } from "next-intl";

const NOTHING = () => undefined;

function Framed({ children }: { children: ReactNode }) {
  return (
    <Stage tone="canvas" className="w-full overflow-x-auto p-0">
      {children}
    </Stage>
  );
}

function Plain({ children }: { children: ReactNode }) {
  return <Stage className="w-full max-w-3xl overflow-x-auto p-5 md:p-8">{children}</Stage>;
}

const TRENDS: PriceTrendRow[] = [
  { id: "t1", month: "2026-10", price: "8350" },
  { id: "t2", month: "2026-09", price: "8230" },
];

function AdminStep({
  initial,
  slugLocked = false,
  errors,
  disabled,
}: {
  initial: ProjectFieldValues;
  slugLocked?: boolean;
  errors?: Partial<Record<keyof ProjectFieldValues, string>>;
  disabled?: boolean;
}) {
  const words = useBuilderWords();
  const { values, onChange } = useProjectValues(initial);
  const options = useStepOptions(values);
  const [rows, setRows] = useState(TRENDS);
  return (
    <ProjectStepAdmin
      values={values}
      onChange={onChange}
      builders={options.builders}
      slugLocked={slugLocked}
      words={words.admin}
      enquiryForm={
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 md:p-6">
          <h3 className="text-title font-bold text-ink">{words.admin.enquiryTitle}</h3>
          <p className="text-small text-muted">{words.admin.enquiryText}</p>
          <Select
            aria-label={words.admin.enquiryTitle}
            defaultValue=""
            disabled={disabled ?? false}
          >
            <option value="">{words.admin.enquiryStandard}</option>
          </Select>
        </div>
      }
      priceTrends={
        <PriceTrendsEditor
          rows={rows}
          max={120}
          disabled={disabled ?? false}
          words={words.admin.trends}
          onAdd={() => setRows((now) => [...now, { id: `n${now.length}`, month: "", price: "" }])}
          onRemove={(id) => setRows((now) => now.filter((row) => row.id !== id))}
          onChange={(id, field, value) =>
            setRows((now) => now.map((row) => (row.id === id ? { ...row, [field]: value } : row)))
          }
        />
      }
      {...(errors ? { errors } : {})}
      {...(disabled ? { disabled } : {})}
    />
  );
}

function Banner({ builder }: { builder: string }) {
  const words = useBuilderWords();
  return (
    <ProjectEditingBanner title={words.admin.bannerTitle(builder)}>
      {words.admin.bannerText}
    </ProjectEditingBanner>
  );
}

export function ProjectStepAdminDemo() {
  const words = useBuilderWords();
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="The Admin step of a project that is being edited: only an admin sees it, with the banner above"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="admin" admin edit banner={<Banner builder="Kadal Homes" />}>
            <AdminStep initial={FILLED} />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="A new project made for a builder: the builder is chosen here, and it goes to Pending like a builder's"
        className="w-full"
      >
        <Plain>
          <AdminStep initial={{ ...EMPTY, builderId: "", slug: "" }} />
        </Plain>
      </Specimen>
      <Specimen label="An approved project: the page address is locked" className="w-full">
        <Plain>
          <AdminStep initial={FILLED} slugLocked />
        </Plain>
      </Specimen>
      <Specimen label="The builder is missing" className="w-full">
        <Plain>
          <AdminStep
            initial={{ ...FILLED, builderId: "" }}
            errors={{ builderId: words.admin.builder }}
          />
        </Plain>
      </Specimen>
      <Specimen label="Saving: every box is off" className="w-full">
        <Plain>
          <AdminStep initial={FILLED} disabled />
        </Plain>
      </Specimen>
    </div>
  );
}

export function ProjectEditingBannerDemo() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Specimen label="At the top of the flow" className="w-full">
        <Stage tone="canvas" className="w-full overflow-x-auto">
          <Banner builder="Kadal Homes" />
        </Stage>
      </Specimen>
      <Specimen label="A very long builder name wraps" className="w-full">
        <Stage tone="canvas" className="w-full overflow-x-auto">
          <Banner builder="Sri Venkateswara Constructions and Developers Private Limited, Chennai and Coimbatore" />
        </Stage>
      </Specimen>
      <Specimen label="Only the sentence" className="w-full">
        <Stage tone="canvas" className="w-full overflow-x-auto">
          <ProjectEditingBanner title="Kadal Homes" />
        </Stage>
      </Specimen>
    </div>
  );
}

type Sample = {
  id: string;
  name: string;
  builder: string;
  number?: string;
  added?: string;
  applied?: string;
};

const TO_CHECK: Sample[] = [
  {
    id: "c1",
    name: "Kadal Vista",
    builder: "Kadal Homes",
    number: "TNRERA/29/BLG/0321/2026",
    added: "20 Dec 2026",
  },
  {
    id: "c2",
    name: "Thendral Gardens, Phase Two, with a clubhouse and a very long project name",
    builder: "Thendral Estates and Developers Private Limited",
    number: "TN/35/Layout/2645/2024",
    added: "18 Dec 2026",
  },
];

const WAITING: Sample[] = [
  { id: "w1", name: "Nila Heights", builder: "Nila Habitats", applied: "14 Nov 2026" },
  { id: "w2", name: "Marina Trade Centre", builder: "Kadal Homes" },
];

function Alerts({
  toCheck,
  waiting,
  busy = null,
}: {
  toCheck: Sample[];
  waiting: Sample[];
  busy?: string | null;
}) {
  const translate = useTranslations("admin.projects.rera");
  const rowOf = (sample: Sample): ReraFollowUpRow => ({
    id: sample.id,
    name: sample.name,
    href: `#${sample.id}`,
    builder: translate("builder", { name: sample.builder }),
    ...(sample.number ? { number: translate("number", { number: sample.number }) } : {}),
    ...(sample.added
      ? { date: translate("addedOn", { date: sample.added }) }
      : sample.applied
        ? { date: translate("appliedOn", { date: sample.applied }) }
        : {}),
  });
  return (
    <ReraFollowUpAlerts
      toCheck={toCheck.map(rowOf)}
      waiting={waiting.map(rowOf)}
      busy={busy}
      onAnswer={NOTHING}
      words={{
        checkTitle: translate("checkTitle"),
        checkText: translate("checkText"),
        waitingTitle: translate("waitingTitle"),
        waitingText: translate("waitingText"),
        checked: translate("checked"),
        sendBack: translate("sendBack"),
      }}
    />
  );
}

export function ReraFollowUpAlertsDemo() {
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <Specimen label="Both lists, as they sit above the admin's Projects table" className="w-full">
        <Stage tone="canvas" className="w-full overflow-x-auto">
          <Alerts toCheck={TO_CHECK} waiting={WAITING} />
        </Stage>
      </Specimen>
      <Specimen
        label="Only the numbers to check: Mark as checked is being sent, the other button waits"
        className="w-full"
      >
        <Stage tone="canvas" className="w-full overflow-x-auto">
          <Alerts toCheck={TO_CHECK} waiting={[]} busy="c1:checked" />
        </Stage>
      </Specimen>
      <Specimen label="Only the projects waiting for a number" className="w-full">
        <Stage tone="canvas" className="w-full overflow-x-auto">
          <Alerts toCheck={[]} waiting={WAITING} />
        </Stage>
      </Specimen>
    </div>
  );
}
