import { LabBoardPage, labBoardMetadata } from "@/design-lab/lab-page";

export function generateMetadata() {
  return labBoardMetadata("explore");
}

export default function Page() {
  return <LabBoardPage board="explore" />;
}
