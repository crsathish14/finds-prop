import { BuilderNotFound } from "@/features/builder-page";

/** "Builder not found": a wrong address, or an id that is no active builder. */
export default function NotFound() {
  return (
    <main id="main" className="flex-1">
      <BuilderNotFound />
    </main>
  );
}
