/**
 * ProjectStepType: step 1 of the builder's project flow, "What you are building".
 * Purpose: the kind of project, the property type, sale or rent, and the plot or villa kind when they apply, asked
 *   as cards and not as dropdowns (builder posting plan section 3, ADR-254). Owner: design system. It holds no state:
 *   the page keeps the values and the errors, works out which boxes apply (ADR-148) and asks before a change clears
 *   later answers (the page uses a ConfirmDialog for that).
 * Props: values, errors, onChange, disabled (as ProjectStepBaseProps), options ({ projectTypes, propertyTypes,
 *   offerTypes, plotStatuses, villaTypes }, each { value, label, hint? }[]; propertyTypes is empty until the kind of
 *   project is chosen and then the question is not shown), applies ({ offerType, plotStatus, villaType }), words
 *   (title, intro and the question of each group), className.
 * Responsive: the cards sit two across from 768 px and one under the other below that (ChoiceCards).
 * Accessibility: each group is a fieldset with a legend and native radio buttons (ChoiceCards); an error is text with
 *   an icon, tied to its group.
 * States: nothing chosen, apartment, plot (with the plot kind), villa (with the villa kind), commercial (with sale or
 *   rent), errors, saving (all off). Dependencies: ProjectStepFrame, ChoiceCards.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: builder-project-form screen (Basics section), drawn as cards like the post-property wizard.
 */
import { ChoiceCards, type ChoiceCardsProps } from "@/components/domain/choice-cards";
import {
  ProjectStepFrame,
  type ProjectStepBaseProps,
} from "@/components/domain/project-step-frame";
import { cn } from "@/lib/cn";

type ProjectStepOption = ChoiceCardsProps["options"][number];

type ProjectStepTypeProps = ProjectStepBaseProps & {
  options: {
    projectTypes: ProjectStepOption[];
    propertyTypes: ProjectStepOption[];
    offerTypes: ProjectStepOption[];
    saleTypes: ProjectStepOption[];
    plotStatuses: ProjectStepOption[];
    villaTypes: ProjectStepOption[];
  };
  applies: { offerType: boolean; saleType: boolean; plotStatus: boolean; villaType: boolean };
  words: {
    title: string;
    intro: string;
    projectType: string;
    propertyType: string;
    offerType: string;
    saleType: string;
    plotStatus: string;
    villaType: string;
  };
  className?: string;
};

function ProjectStepType({
  values,
  errors = {},
  onChange,
  disabled = false,
  options,
  applies,
  words,
  className,
}: ProjectStepTypeProps) {
  return (
    <ProjectStepFrame title={words.title} intro={words.intro} className={cn(className)}>
      <ChoiceCards
        legend={words.projectType}
        name="project-type"
        options={options.projectTypes}
        value={values.projectType || null}
        onChange={(value) => onChange("projectType", value)}
        error={errors.projectType}
        disabled={disabled}
      />
      {options.propertyTypes.length > 0 ? (
        <ChoiceCards
          legend={words.propertyType}
          name="property-type"
          options={options.propertyTypes}
          value={values.propertyType || null}
          onChange={(value) => onChange("propertyType", value)}
          error={errors.propertyType}
          disabled={disabled}
        />
      ) : null}
      {applies.plotStatus ? (
        <ChoiceCards
          legend={words.plotStatus}
          name="plot-status"
          options={options.plotStatuses}
          value={values.plotStatus || null}
          onChange={(value) => onChange("plotStatus", value)}
          error={errors.plotStatus}
          disabled={disabled}
        />
      ) : null}
      {applies.villaType ? (
        <ChoiceCards
          legend={words.villaType}
          name="villa-type"
          options={options.villaTypes}
          value={values.villaType || null}
          onChange={(value) => onChange("villaType", value)}
          error={errors.villaType}
          disabled={disabled}
        />
      ) : null}
      {applies.offerType ? (
        <ChoiceCards
          legend={words.offerType}
          name="offer-type"
          options={options.offerTypes}
          value={values.offerType || null}
          onChange={(value) => onChange("offerType", value)}
          error={errors.offerType}
          disabled={disabled}
        />
      ) : null}
      {applies.saleType ? (
        <ChoiceCards
          legend={words.saleType}
          name="sale-type"
          options={options.saleTypes}
          value={values.saleType || null}
          onChange={(value) => onChange("saleType", value)}
          error={errors.saleType}
          disabled={disabled}
        />
      ) : null}
    </ProjectStepFrame>
  );
}

export { ProjectStepType };
export type { ProjectStepOption, ProjectStepTypeProps };
