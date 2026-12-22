import { LabBoardPage, labBoardMetadata } from "@/design-lab/lab-page";

export function generateMetadata() {
  return labBoardMetadata("builder");
}

export default function Page() {
  return <LabBoardPage board="builder" />;
}
