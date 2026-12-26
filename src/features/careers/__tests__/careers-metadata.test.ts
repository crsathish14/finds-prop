import { describe, expect, it } from "vitest";
import { careersListMetadata } from "../metadata";
import type { PublicJobParams } from "../page-params";

const NO_PARAMS: PublicJobParams = {
  query: "",
  department: "",
  location: "",
  mode: "",
  type: "",
  page: 1,
};

const translate = (key: string) =>
  ({
    "careers.page.metaTitle": "Catalogue title",
    "careers.page.metaDescription": "Catalogue description",
    "meta.title": "Site",
  })[key] ?? key;

describe("careersListMetadata (WEB-BL-022): the search result words", () => {
  it("uses the admin's title and description", () => {
    const metadata = careersListMetadata(translate as never, NO_PARAMS, {
      metaTitle: "Careers at findsprop",
      metaDescription: "Saved description",
    });
    expect(JSON.stringify(metadata)).toContain("Careers at findsprop");
    expect(metadata.description).toBe("Saved description");
  });

  it("falls back to the message catalogue for an empty box, so a page never has no title", () => {
    const metadata = careersListMetadata(translate as never, NO_PARAMS, {});
    expect(JSON.stringify(metadata)).toContain("Catalogue title");
    expect(metadata.description).toBe("Catalogue description");
    expect(careersListMetadata(translate as never, NO_PARAMS).description).toBe(
      "Catalogue description",
    );
  });

  it("still keeps a search out of the index", () => {
    const metadata = careersListMetadata(translate as never, { ...NO_PARAMS, query: "x" }, {});
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});
