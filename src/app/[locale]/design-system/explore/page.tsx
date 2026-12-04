import { LabBoardPage, labBoardMetadata } from "@/design-lab/lab-page";
// The walking man's colours (features may not import styles; the route that shows him does).
import "@/styles/walk-character.css";

export function generateMetadata() {
  return labBoardMetadata("explore");
}

export default function Page() {
  return <LabBoardPage board="explore" />;
}
